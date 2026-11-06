"""Chỉ cho phép sửa lời thoại, từ vựng và ý chính."""

from copy import deepcopy

from .approval import content_hash


def apply_edits(script: dict, data: object) -> dict:
    if not isinstance(data, dict):
        raise ValueError("Dữ liệu sửa kịch bản chưa hợp lệ.")
    lines = data.get("lines")
    original = script.get("lines", [])
    if (not isinstance(lines, list) or len(lines) != len(original)
            or any(not isinstance(line, dict) or (line.get("id"), line.get("speaker")) != (old["id"], old["speaker"])
                   for line, old in zip(lines, original))):
        raise ValueError("Không được thêm, xóa hay đổi người nói của câu; hãy sinh lại kịch bản.")

    def text(value, limit, message):
        if not isinstance(value, str) or not 1 <= len(value.strip()) <= limit:
            raise ValueError(message)
        return value.strip()

    result = deepcopy(script)
    for line, edit in zip(result["lines"], lines):
        line["text"] = text(edit.get("text"), 400, "Mỗi câu dài 1–400 ký tự.")
    vocab = data.get("vocab")
    if not isinstance(vocab, list) or not 6 <= len(vocab) <= 10:
        raise ValueError("Từ vựng có 6–10 mục.")
    ids = {line["id"] for line in lines}
    result["vocab"] = []
    for item in vocab:
        if not isinstance(item, dict) or not isinstance(item.get("lineId"), str) or item["lineId"] not in ids:
            raise ValueError("Từ vựng phải trỏ đến câu có trong kịch bản.")
        result["vocab"].append({"term": text(item.get("term"), 60, "Từ vựng dài 1–60 ký tự."), "lineId": item["lineId"]})
    points = data.get("keyPoints")
    if not isinstance(points, list) or not 3 <= len(points) <= 5:
        raise ValueError("Có 3–5 ý chính.")
    result["keyPoints"] = [text(p, 200, "Mỗi ý chính dài 1–200 ký tự.") for p in points]
    if content_hash(result) != content_hash(script):
        result["status"] = "draft"
        result.pop("approval", None)
    return result
