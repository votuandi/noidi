"""Sửa chữ và timestamp, giữ nguyên audio và biên câu."""
import re
from copy import deepcopy
from .approval import content_hash
from .audio import is_recorded

# Chữ/số Unicode như phía web (\p{L}\p{N}); WORD của audio.py chỉ nhận ASCII.
WORD = re.compile(r"[^\W_]")

SHAPE = "Dữ liệu sửa không hợp lệ."


def align_words(text, words):
    low, cursor = text.replace("’", "'").lower(), 0
    for word in words:
        needle = word["t"].replace("’", "'").lower()
        while needle and not needle[0].isalnum():
            needle = needle[1:]
        while needle and not needle[-1].isalnum():
            needle = needle[:-1]
        start = low.find(needle, cursor) if needle else cursor
        if start < 0 or WORD.search(low[cursor:start]):
            return False
        cursor = start + len(needle)
    return not WORD.search(low[cursor:])


def apply_transcript_edits(transcript: dict, data: object) -> dict:
    if not isinstance(data, dict) or not isinstance(data.get("createdAt"), str) or not isinstance(data.get("segments"), list) or not 1 <= len(data["segments"]) <= 200:
        raise ValueError(SHAPE)
    if data["createdAt"] != transcript.get("createdAt"):
        raise ValueError("Audio đã được tạo lại. Tải lại trang rồi sửa lại.")
    recorded = is_recorded(transcript)
    result = deepcopy(transcript)
    seen = set()
    for edit in data["segments"]:
        if not isinstance(edit, dict) or not isinstance(edit.get("id"), str) or not re.fullmatch(r"s[1-9][0-9]*", edit["id"]) or edit["id"] in seen:
            raise ValueError(SHAPE)
        seen.add(edit["id"])
        index = next((i for i, line in enumerate(result["lines"]) if line["id"] == edit["id"]), None)
        if index is None:
            raise ValueError(SHAPE)
        line = result["lines"][index]
        text, words = edit.get("text"), edit.get("words")
        if not isinstance(text, str) or not isinstance(words, list) or not words:
            raise ValueError(SHAPE)
        if recorded:
            if len(words) > 100:
                raise ValueError(SHAPE)
            if "speaker" in edit and edit["speaker"] is not None:
                if not isinstance(edit["speaker"], str) or not re.fullmatch(r"[A-Z]", edit["speaker"]):
                    raise ValueError(SHAPE)
                line["speaker"] = edit["speaker"]
        elif len(words) != len(line["words"]):
            raise ValueError(SHAPE)
        for word in words:
            if not isinstance(word, dict) or not isinstance(word.get("t"), str) or any(type(word.get(k)) is not int or abs(word[k]) > 9007199254740991 for k in ("s", "e")):
                raise ValueError(SHAPE)
        if not 1 <= len(text.strip()) <= 400 or any(not 1 <= len(w["t"].strip()) or len(w["t"]) > 60 for w in words):
            raise ValueError(f"Câu {index + 1}: chữ của câu dài 1–400 ký tự; mỗi từ dài 1–60 ký tự.")
        if not align_words(text, words):
            raise ValueError(f"Câu {index + 1}: chữ của câu phải chứa đủ các từ theo thứ tự, không thêm từ mới.")
        for i, word in enumerate(words):
            t, s, e = word["t"], word["s"], word["e"]
            if s < 0 or e < 0 or s >= e:
                raise ValueError(f"Từ “{t}”: đầu phải trước cuối.")
            if i and words[i - 1]["e"] > s:
                raise ValueError(f"Từ “{t}” chồng lên từ trước.")
            if s < line["startMs"] or e > line["endMs"]:
                raise ValueError(f"Từ “{t}” nằm ngoài thời gian của câu.")
        line["text"] = text
        if recorded:
            old_words = line["words"]
            new_words = []
            for i, word in enumerate(words):
                entry = {k: word[k] for k in ("t", "s", "e")}
                if (
                    i < len(old_words)
                    and old_words[i].get("t") == word["t"]
                    and old_words[i].get("s") == word["s"]
                    and old_words[i].get("e") == word["e"]
                    and isinstance(old_words[i].get("c"), (int, float))
                ):
                    entry["c"] = old_words[i]["c"]
                new_words.append(entry)
            line["words"] = new_words
        else:
            line["words"] = [{**old, **{k: word[k] for k in ("t", "s", "e")}} for old, word in zip(line["words"], words)]
    result["characters"] = sum(len(line["text"]) for line in result["lines"])
    result["wordCount"] = sum(len(line["words"]) for line in result["lines"])
    if recorded:
        threshold = result.get("lowConfidenceThreshold", 0.7)
        result["lowConfidenceCount"] = sum(
            1
            for line in result["lines"]
            for w in line["words"]
            if isinstance(w.get("c"), (int, float)) and w["c"] < threshold
        )
    if content_hash(result) != content_hash(transcript):
        result["status"] = "draft"
        result.pop("approval", None)
    return result
