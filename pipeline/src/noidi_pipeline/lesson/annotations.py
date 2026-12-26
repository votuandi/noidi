"""Local annotation data, manual edits and approval gates."""

import hashlib
import json
import re
from copy import deepcopy

import typer

from .approval import approval_state, approve
from .audio import audio_gate_or_exit, read_transcript
from .phonetics import annotate_words, lookup, normalize
from .workflow import write_json_atomic


class AnnotationError(Exception):
    pass


def transcript_hash(transcript: dict) -> str:
    lines = [{"id": line["id"], "text": line["text"],
              "words": [{k: word[k] for k in ("t", "s", "e")} for word in line["words"]]}
             for line in transcript["lines"]]
    return hashlib.sha256(json.dumps(lines, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def locate_vocab(term, segment_words):
    needles = [normalize(t) for t in re.split(r"[\s-]+", term) if normalize(t)]
    pieces = [(normalize(t), i) for i, word in enumerate(segment_words)
              for t in word["t"].split("-") if normalize(t)]
    for i in range(len(pieces) - len(needles) + 1):
        if needles and [t for t, _ in pieces[i:i + len(needles)]] == needles:
            return pieces[i][1], pieces[i + len(needles) - 1][1]
    return None


def vocab_fields(item, transcript_line):
    result = dict(item)
    words = transcript_line["words"]
    span = locate_vocab(item["term"], words)
    result.update(startMs=words[span[0]]["s"] if span else None,
                  endMs=words[span[1]]["e"] if span else None)
    if "ipa" not in result:
        result["ipa"] = " ".join(lookup(t)[0] or words[i].get("ipa", "")
                                 for i in range(span[0], span[1] + 1) for t in words[i]["t"].split("-")) if span else ""
    return result


def base_annotations(transcript, script):
    segments, unknown = [], []
    for line in transcript["lines"]:
        words = annotate_words(line["text"], [w["t"] for w in line["words"]])
        segments.append(dict(id=line["id"], vi="", viManual=False, words=words))
        for word in words:
            if word["ipaSource"] == "missing" and normalize(word["t"]) not in unknown:
                unknown.append(normalize(word["t"]))
    lines = {line["id"]: dict(line, words=[dict(tw, ipa=aw["ipa"]) for tw, aw in zip(line["words"], segment["words"])])
             for line, segment in zip(transcript["lines"], segments)}
    vocab_source = script.get("vocab", []) if isinstance(script, dict) else []
    vocab = [vocab_fields(dict(term=v["term"], segmentId=v["lineId"], vi=""), lines[v["lineId"]])
             for v in vocab_source if v.get("lineId") in lines]
    return dict(transcriptSha256=transcript_hash(transcript), segments=segments, vocab=vocab, vocabManual=False, status="draft"), unknown


def merge(new, old, overwrite_manual):
    if not old or overwrite_manual:
        return new
    result = deepcopy(new)
    previous = {s["id"]: s for s in old["segments"]}
    for segment in result["segments"]:
        prior = previous.get(segment["id"])
        if not prior:
            continue
        if prior["viManual"]:
            segment.update(vi=prior["vi"], viManual=True)
        for word, before in zip(segment["words"], prior["words"]):
            if word["t"] != before["t"]:
                continue
            word["manual"] = list(before["manual"])
            for key in before["manual"]:
                word[key] = before[key]
            if "ipa" in before["manual"]:
                word["ipaSource"] = "manual" if word["ipa"] else "missing"
    if old["vocabManual"]:
        result["vocab"] = deepcopy(old["vocab"])
        result["vocabManual"] = True
    return result


def _read(folder):
    try:
        return json.loads((folder / "annotations.json").read_text(encoding="utf-8"))
    except (OSError, ValueError, UnicodeError):
        raise AnnotationError("Không đọc được annotations.json.") from None


def annotation_state(folder, transcript):
    if not (folder / "annotations.json").exists():
        return "missing"
    try:
        ann = _read(folder)
        for key in ("transcriptSha256", "generator", "segments", "vocab", "vocabManual", "status"):
            ann[key]
        if (not isinstance(ann["transcriptSha256"], str) or not isinstance(ann["segments"], list)
                or not isinstance(ann["generator"], dict) or type(ann["vocabManual"]) is not bool
                or ann["status"] not in {"draft", "approved"}):
            return "invalid"
        generator = ann["generator"]
        if (not all(isinstance(generator[k], str) for k in ("provider", "model", "effort", "createdAt"))
                or any(type(generator[k]) is not int or generator[k] < 0 for k in ("inputTokens", "outputTokens"))):
            return "invalid"
        for segment in ann["segments"]:
            if (not isinstance(segment, dict) or not isinstance(segment["id"], str)
                    or not isinstance(segment["words"], list)
                    or not isinstance(segment["vi"], str) or type(segment["viManual"]) is not bool):
                return "invalid"
            for word in segment["words"]:
                if (not isinstance(word, dict) or not all(isinstance(word[k], str) for k in ("t", "ipa", "ipaSource"))
                        or word["ipaSource"] not in {"cmudict", "compound", "llm", "manual", "missing"}
                        or bool(word["ipa"]) == (word["ipaSource"] == "missing")
                        or any(type(word[k]) is not bool for k in ("weak", "linkNext"))
                        or not isinstance(word["manual"], list)
                        or any(k not in {"ipa", "weak", "linkNext"} for k in word["manual"])):
                    return "invalid"
        if not isinstance(ann["vocab"], list):
            return "invalid"
        for item in ann["vocab"]:
            times = (item["startMs"], item["endMs"])
            if (not isinstance(item, dict) or not all(isinstance(item[k], str) for k in ("term", "ipa", "vi", "segmentId"))
                    or not (times == (None, None) or all(type(t) is int and t >= 0 for t in times))):
                return "invalid"
        if ann["transcriptSha256"] != transcript_hash(transcript):
            return "stale"
        if len(ann["segments"]) != len(transcript["lines"]) or any(
                segment["id"] != line["id"] or len(segment["words"]) != len(line["words"])
                for segment, line in zip(ann["segments"], transcript["lines"])):
            return "invalid"
        return approval_state(ann)
    except (AnnotationError, KeyError, TypeError, ValueError):
        return "invalid"


def annotation_issues(ann):
    issues = []
    def add(code, message, **where):
        issues.append(dict(code=code, message=message, **where))
    for segment in ann["segments"]:
        if not segment["vi"].strip():
            add("vi-missing", f"Câu {segment['id']}: thiếu bản dịch.", segmentId=segment["id"])
        for i, word in enumerate(segment["words"]):
            if word["ipaSource"] in {"missing", "llm"}:
                add("ipa-missing" if word["ipaSource"] == "missing" else "ipa-guess",
                    f"Câu {segment['id']}: kiểm tra IPA của {word['t']}.", segmentId=segment["id"], wordIndex=i)
    if not 6 <= len(ann["vocab"]) <= 10:
        add("vocab-count", "Cần 6–10 mục từ vựng.")
    for item in ann["vocab"]:
        if any(not item[k].strip() for k in ("term", "vi", "ipa")):
            add("vocab-empty", "Từ vựng thiếu từ, IPA hoặc nghĩa.", segmentId=item["segmentId"])
        if item["startMs"] is None:
            add("vocab-not-found", f"Không tìm thấy “{item['term']}” trong câu {item['segmentId']}.", segmentId=item["segmentId"])
    return issues


def _text(value, limit):
    if not isinstance(value, str) or re.search(r"[\x00-\x1f\x7f]", value) or len(value.strip()) > limit:
        raise AnnotationError("Dữ liệu chú thích không hợp lệ: chuỗi quá dài hoặc có ký tự điều khiển.")
    return value.strip()


def apply_annotation_edits(ann, transcript, edits):
    result = deepcopy(ann)
    try:
        segments = edits["segments"]
        if not isinstance(segments, list) or len(segments) != len(transcript["lines"]):
            raise ValueError()
        for target, line, edit in zip(result["segments"], transcript["lines"], segments):
            if edit["id"] != line["id"] or len(edit["words"]) != len(line["words"]):
                raise ValueError()
            vi = _text(edit["vi"], 500)
            if vi != target["vi"]:
                target.update(vi=vi, viManual=True)
            for word, change in zip(target["words"], edit["words"]):
                ipa = _text(change["ipa"], 80)
                if any(type(change[k]) is not bool for k in ("weak", "linkNext", "confirmed")):
                    raise ValueError()
                if ipa != word["ipa"] or (change["confirmed"] and word["ipaSource"] == "llm"):
                    word.update(ipa=ipa, ipaSource="manual" if ipa else "missing")
                    if "ipa" not in word["manual"]:
                        word["manual"].append("ipa")
                for key in ("weak", "linkNext"):
                    if change[key] != word[key]:
                        word[key] = change[key]
                        if key not in word["manual"]:
                            word["manual"].append(key)
        if not isinstance(edits["vocab"], list) or len(edits["vocab"]) > 10:
            raise ValueError()
        lines = {l["id"]: l for l in transcript["lines"]}
        vocab = []
        for item in edits["vocab"]:
            clean = {k: _text(item[k], limit) for k, limit in (("term", 60), ("ipa", 80), ("vi", 120), ("segmentId", 80))}
            if clean["segmentId"] not in lines:
                raise ValueError()
            vocab.append(vocab_fields(clean, lines[clean["segmentId"]]))
        fields = lambda items: [{k: v[k] for k in ("term", "ipa", "vi", "segmentId")} for v in items]
        if fields(vocab) != fields(ann["vocab"]):
            result["vocabManual"] = True
        result["vocab"] = vocab
    except (KeyError, TypeError, ValueError, AttributeError):
        raise AnnotationError("Dữ liệu chú thích không hợp lệ.") from None
    result.pop("approval", None)
    result["status"] = "draft"
    return result


def approve_annotations(folder, transcript, by, now):
    state = annotation_state(folder, transcript)
    if state not in {"draft", "modified", "approved"}:
        raise AnnotationError("Chú thích chưa sẵn sàng; tạo lại chú thích trước khi duyệt.")
    if not by.strip():
        raise AnnotationError("Tên người duyệt không được để trống.")
    ann = _read(folder)
    if state == "approved":
        return ann
    issues = annotation_issues(ann)
    if issues:
        raise AnnotationError(f"Còn {len(issues)} vấn đề; sửa trước khi duyệt.")
    result = approve(ann, by, None, now)
    write_json_atomic(folder / "annotations.json", result)
    return result


def require_approved_annotations(folder):
    transcript = read_transcript(folder)
    if transcript is None or annotation_state(folder, transcript) != "approved":
        raise AnnotationError("Chú thích chưa được duyệt — chạy lesson annotate-approve")
    return _read(folder)


def annotate_gate_or_exit(folder):
    audio_gate_or_exit(folder)
    try:
        return require_approved_annotations(folder)
    except AnnotationError as error:
        typer.echo(str(error), err=True)
        raise typer.Exit(3) from error
