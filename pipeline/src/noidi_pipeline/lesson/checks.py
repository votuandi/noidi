"""Kiểm tra cấu trúc, tham chiếu và chất lượng kịch bản."""

import re
from dataclasses import asdict, dataclass
from typing import Literal

from jsonschema import Draft7Validator, FormatChecker
from wordfreq import zipf_frequency

from .brief import Brief, load_json_schema, load_yaml_data

WORD = re.compile(r"[A-Za-z0-9]+(?:'[A-Za-z]+)*")
SENTENCE = re.compile(r"(?<=[.!?])\s+")
REDUCTIONS = {"gonna", "wanna", "gotta", "kinda", "sorta", "lemme", "gimme"}
CONTRACTIONS = {"it's", "that's", "what's", "there's", "here's", "let's", "he's", "she's", "who's", "where's"}
FILLERS = ("um", "uh", "erm", "hmm", "you know", "i mean", "kind of", "sort of", "basically", "actually")
CLARIFICATIONS = ("sorry", "pardon", "say that again", "repeat", "you mean", "did you say", "come again", "could you clarify", "just to confirm", "so you're saying", "you said")


@dataclass(frozen=True)
class Token:
    text: str
    lower: str
    sentence_start: bool


@dataclass(frozen=True)
class Issue:
    level: Literal["error", "warning"]
    code: str
    message: str
    path: str


@dataclass
class CheckReport:
    issues: list[Issue]
    metrics: dict

    @property
    def errors(self) -> list[Issue]:
        return [i for i in self.issues if i.level == "error"]

    @property
    def warnings(self) -> list[Issue]:
        return [i for i in self.issues if i.level == "warning"]

    @property
    def score(self) -> tuple[int, int]:
        return len(self.errors), len(self.warnings)


def tokenize(text: str) -> list[Token]:
    result = []
    for sentence in SENTENCE.split(text.replace("’", "'")):
        for i, match in enumerate(WORD.finditer(sentence)):
            word = match.group()
            result.append(Token(word, word.lower(), i == 0))
    return result


def _contains(text: str, term: str) -> bool:
    return bool(re.search(r"(?<![A-Za-z0-9'])" + re.escape(term.replace("’", "'")) + r"(?![A-Za-z0-9'])",
                          text.replace("’", "'"), re.IGNORECASE))


def check_script(script: dict, brief: Brief) -> CheckReport:
    issues = []

    def add(level, code, message, path=""):
        issues.append(Issue(level, code, message, path))

    validator = Draft7Validator(load_json_schema("script.schema.json"), format_checker=FormatChecker())
    for error in validator.iter_errors(script):
        add("error", "schema", f"Dữ liệu sai schema: {error.message}", "/".join(map(str, error.absolute_path)))
    if issues:
        return CheckReport(issues, {})

    expected_speakers = [{k: v for k, v in asdict(s).items() if v is not None} for s in brief.speakers]
    if script["speakers"] != expected_speakers:
        add("error", "speakers-mismatch", "Người nói khác brief.", "speakers")
    if script["id"] != brief.slug:
        add("error", "id-mismatch", "id kịch bản khác tên thư mục bài.", "id")
    if script["cefr"] != brief.cefr:
        add("error", "cefr-mismatch", "Trình độ kịch bản khác brief.", "cefr")
    if script["form"] != brief.form:
        add("error", "form-mismatch", "Dạng kịch bản khác brief.", "form")
    lines = script["lines"]
    ids = [line["id"] for line in lines]
    if ids != [f"s{i}" for i in range(1, len(lines) + 1)]:
        add("error", "line-id-order", "Mã câu phải liên tiếp từ s1 đến sN.", "lines")
    speakers = {s.id for s in brief.speakers}
    by_id = {line["id"]: line["text"] for line in lines}
    for line in lines:
        if line["speaker"] not in speakers:
            add("error", "ref-speaker", f"{line['id']}: người nói không có trong brief.", line["id"])
    for item in script["vocab"]:
        if item["lineId"] not in by_id:
            add("error", "ref-line", f"Từ vựng trỏ câu không có: {item['lineId']}.", "vocab")
        elif not _contains(by_id[item["lineId"]], item["term"]):
            add("error", "vocab-not-in-line", f"{item['term']} không xuất hiện trong {item['lineId']}.", "vocab")
    focus_ids = set()
    for item in script["focus"]:
        focus_ids.update(item["lineIds"])
        for line_id in item["lineIds"]:
            if line_id not in by_id:
                add("error", "ref-line", f"Trọng tâm trỏ câu không có: {line_id}.", "focus")
    if {item["point"] for item in script["focus"]} != set(brief.focus):
        add("error", "focus-mismatch", "Trọng tâm phát âm khác brief.", "focus")
    if not 5 <= len(focus_ids) <= 8:
        add("error", "focus-lines-count", f"Trọng tâm cần 5–8 câu khác nhau, hiện có {len(focus_ids)}.", "focus")

    thresholds = load_yaml_data("thresholds.yaml")
    level = thresholds["levels"][brief.cefr]
    target_wpm = brief.wpm or round(sum(level["wpm"]) / 2)
    if not level["wpm"][0] <= target_wpm <= level["wpm"][1]:
        add("warning", "wpm", f"Tốc độ {target_wpm} từ/phút ngoài khoảng {level['wpm']}.")
    all_tokens = [token for line in lines for token in tokenize(line["text"])]
    sentences = [(line["id"], sentence) for line in lines for sentence in SENTENCE.split(line["text"].replace("’", "'"))]
    lengths = [len(tokenize(sentence)) for _, sentence in sentences]
    if level["max_sentence_words"]:
        for (line_id, _), length in zip(sentences, lengths):
            if length > level["max_sentence_words"]:
                add("warning", "sentence-length", f"{line_id}: câu có {length} từ, vượt {level['max_sentence_words']}.", line_id)
    changes = sum(a["speaker"] != b["speaker"] for a, b in zip(lines, lines[1:]))
    duration = round(len(all_tokens) / target_wpm * 60000) + thresholds["turn_pause_ms"] * changes
    if not level["duration_s"][0] * 1000 <= duration <= level["duration_s"][1] * 1000:
        add("warning", "duration", f"Thời lượng dự kiến {duration / 1000:.1f} giây ngoài khoảng {level['duration_s']}.")

    names = {t.lower for s in brief.speakers for t in tokenize(s.name)}
    names.update(t.lower for t in all_tokens if t.text[0].isupper() and not t.sentence_start and t.lower != "i" and not t.lower.startswith("i'"))
    vocab = {t.lower for item in script["vocab"] for t in tokenize(item["term"])}
    rare = [t.lower for t in all_tokens if not any(c.isdigit() for c in t.text)
            and t.lower not in names | vocab and zipf_frequency(t.lower, "en") < thresholds["rare_zipf"]]
    rare_ratio = len(rare) / len(all_tokens) if all_tokens else 0
    rare_words = list(dict.fromkeys(rare))[:15]
    if rare_ratio > level["rare_ratio"]:
        add("warning", "rare-words", f"Tỷ lệ từ hiếm {rare_ratio:.1%} vượt {level['rare_ratio']:.0%}: {', '.join(rare_words)}.")
    contractions = sum(bool(re.search(r"(?:n't|'m|'re|'ve|'ll|'d)$", t.lower)) or t.lower in CONTRACTIONS | REDUCTIONS for t in all_tokens)
    fillers = sum(len(re.findall(r"(?<![A-Za-z0-9'])" + re.escape(term) + r"(?![A-Za-z0-9'])", line["text"].lower().replace("’", "'"))) for line in lines for term in FILLERS)
    fillers += sum(bool(re.match(r"\s*(well|so|okay|right),", sentence, re.IGNORECASE)) for _, sentence in sentences)
    clarifications = sum(sentence.rstrip().endswith("?") and any(_contains(sentence, term) for term in CLARIFICATIONS) for _, sentence in sentences)
    natural = level["natural"]
    if natural:
        for key, count in (("contractions", contractions), ("fillers", fillers), ("clarifications", clarifications)):
            if key == "clarifications" and brief.form == "monologue":
                continue
            if count < natural[key]:
                add("warning", f"natural-{key}", f"Số {key}: {count}, cần ít nhất {natural[key]}.")
    active = {line["speaker"] for line in lines}
    for speaker in brief.speakers:
        if speaker.id not in active:
            add("warning", "speaker-silent", f"Người nói {speaker.id} không có lượt.", "speakers")
    return CheckReport(issues, {
        "word_count": len(all_tokens), "target_wpm": target_wpm, "estimated_duration_ms": duration,
        "longest_sentence_words": max(lengths, default=0), "rare_ratio": rare_ratio,
        "rare_words": rare_words, "contractions": contractions, "fillers": fillers, "clarifications": clarifications,
    })
