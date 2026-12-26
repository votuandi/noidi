"""One structured LLM call on top of deterministic phonetic annotations."""

import json
from pathlib import Path

from jsonschema import Draft7Validator

from .annotations import base_annotations, merge, vocab_fields
from .brief import load_json_schema
from .phonetics import connected_words, normalize
from .providers import GenerationError
from .runs import iso


def generate_annotations(transcript, script, generator, *, previous, overwrite_manual, meta, now):
    ann, unknown = base_annotations(transcript, script)
    lines = {l["id"]: l for l in transcript["lines"]}
    requested_vocab = [] if previous and previous["vocabManual"] and not overwrite_manual else ann["vocab"]
    cefr = script["cefr"] if isinstance(script, dict) and "cefr" in script else transcript.get("cefr", "B1")
    payload = dict(cefr=cefr, segments=[{k: l[k] for k in ("id", "speaker", "text")} for l in transcript["lines"]],
                   vocab=[dict(term=v["term"], segmentId=v["segmentId"], sentence=lines[v["segmentId"]]["text"]) for v in requested_vocab],
                   unknownWords=unknown)
    schema = load_json_schema("annotate.schema.json")
    data, usage = generator.complete((Path(__file__).parent / "prompts/annotate.md").read_text(encoding="utf-8"),
                                     json.dumps(payload, ensure_ascii=False), schema)
    if not isinstance(data, dict) or not isinstance(data.get("translations"), list):
        raise GenerationError("LLM trả thiếu hoặc thừa bản dịch câu.")
    ids = [v.get("id") for v in data["translations"] if isinstance(v, dict)]
    if len(ids) != len(lines) or len(set(ids)) != len(ids) or set(ids) != set(lines):
        raise GenerationError("LLM trả thiếu hoặc thừa bản dịch câu.")
    if not Draft7Validator(schema).is_valid(data):
        raise GenerationError("LLM trả chú thích không đúng schema.")
    terms = [normalize(v["term"]) for v in data["vocab"]]
    wanted = [normalize(v["term"]) for v in requested_vocab]
    if len(terms) != len(wanted) or len(set(terms)) != len(terms) or set(terms) != set(wanted):
        raise GenerationError("LLM trả thiếu hoặc thừa nghĩa từ vựng.")
    translations = {v["id"]: v["vi"].strip() for v in data["translations"]}
    pronunciations = {normalize(v["word"]): v["ipa"].strip() for v in data["ipa"] if normalize(v["word"]) in unknown}
    meanings = {normalize(v["term"]): v["vi"].strip() for v in data["vocab"]}
    for segment in ann["segments"]:
        segment["vi"] = translations[segment["id"]]
        for word in segment["words"]:
            ipa = pronunciations.get(normalize(word["t"]))
            if ipa:
                word.update(ipa=ipa, ipaSource="llm")
        connected_words(lines[segment["id"]]["text"], segment["words"])
    for item in ann["vocab"]:
        item["vi"] = meanings.get(normalize(item["term"]), "")
    ann = merge(ann, previous, overwrite_manual)
    for segment in ann["segments"]:
        # Tính lại nối âm/dạng yếu theo IPA sau khi khôi phục sửa tay, giữ nguyên trường đã sửa tay.
        kept = [{key: word[key] for key in word["manual"]} for word in segment["words"]]
        connected_words(lines[segment["id"]]["text"], segment["words"])
        for word, values in zip(segment["words"], kept):
            word.update(values)
    annotated_lines = {s["id"]: dict(lines[s["id"]], words=[dict(tw, ipa=aw["ipa"]) for tw, aw in zip(lines[s["id"]]["words"], s["words"])])
                       for s in ann["segments"]}
    for i, item in enumerate(ann["vocab"]):
        line = annotated_lines.get(item["segmentId"])
        if line:
            value = dict(item)
            if not ann["vocabManual"]:
                value.pop("ipa", None)
            ann["vocab"][i] = vocab_fields(value, line)
        else:
            ann["vocab"][i] = dict(item, startMs=None, endMs=None)
    stamp = now() if callable(now) else now
    ann["generator"] = dict(provider=meta["provider"], model=meta["model"], effort=meta["effort"], createdAt=iso(stamp),
                            inputTokens=usage["input_tokens"], outputTokens=usage["output_tokens"])
    return ann, usage
