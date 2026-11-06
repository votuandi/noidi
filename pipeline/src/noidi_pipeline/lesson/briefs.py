"""Kiểm tra dữ liệu form và ghi brief bằng cùng schema của CLI."""

import re

import yaml
from jsonschema import Draft7Validator

from .brief import load_json_schema, load_yaml_data
from .workflow import write_text_atomic

SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")


def validate_brief_input(data: object, *, slug: str, content_root, update: bool) -> tuple[dict, dict[str, str]]:
    errors = {}
    data = data if isinstance(data, dict) else {}

    def text(key):
        value = data.get(key, "")
        return value.strip() if isinstance(value, str) else ""

    if not SLUG.fullmatch(slug) or len(slug) > 80:
        errors["slug"] = "Slug chỉ gồm chữ thường, số và dấu gạch nối, tối đa 80 ký tự."
    elif slug == "new":
        errors["slug"] = "Slug “new” dành cho trang tạo bài; chọn slug khác."
    elif not update and (content_root / slug / "brief.yaml").exists():
        errors["slug"] = "Đã có bài với slug này."
    elif update and not (content_root / slug / "brief.yaml").is_file():
        errors["slug"] = "Chưa có brief để sửa."
    brief = {key: text(key) for key in ("topic", "title", "situation", "cefr")}
    for key, valid, message in (
        ("title", 1 <= len(brief["title"]) <= 120, "Nhập tiêu đề (tối đa 120 ký tự)."),
        ("topic", bool(SLUG.fullmatch(brief["topic"])) and len(brief["topic"]) <= 80, "Chủ đề dạng slug: chữ thường, số và dấu gạch nối."),
        ("situation", 10 <= len(brief["situation"]) <= 1000, "Tình huống dài 10–1000 ký tự."),
        ("cefr", brief["cefr"] in ("A2", "B1", "B2"), "Chọn A2, B1 hoặc B2."),
        ("form", text("form") in ("dialogue", "monologue"), "Chọn hội thoại hoặc độc thoại."),
    ):
        if not valid:
            errors[key] = message
    speakers = data.get("speakers", [])
    if not isinstance(speakers, list):
        speakers = []
    form = text("form")
    if form == "monologue" and len(speakers) != 1:
        errors["speakers"] = "Độc thoại có đúng 1 người nói."
    if form == "dialogue" and len(speakers) not in (2, 3):
        errors["speakers"] = "Hội thoại có 2 hoặc 3 người nói."
    brief["speakers"] = []
    for i, raw in enumerate(speakers[:3]):
        raw = raw if isinstance(raw, dict) else {}
        speaker = {key: raw.get(key, "").strip() if isinstance(raw.get(key, ""), str) else ""
                   for key in ("name", "accent", "role")}
        for key, valid, message in (
            ("name", 1 <= len(speaker["name"]) <= 40, "Nhập tên người nói (tối đa 40 ký tự)."),
            ("accent", bool(re.fullmatch(r"en-[A-Z]{2}", speaker["accent"])), "Chọn giọng."),
            ("role", len(speaker["role"]) <= 60, "Vai trò tối đa 60 ký tự."),
        ):
            if not valid:
                errors[f"speakers.{i}.{key}"] = message
        brief["speakers"].append({"id": "ABC"[i], **{k: v for k, v in speaker.items() if v}})
    focus = data.get("focus")
    catalog = load_yaml_data("focus.yaml")
    if (not isinstance(focus, list) or not 1 <= len(focus) <= 2
            or any(not isinstance(x, str) or x not in catalog for x in focus)
            or len(set(focus)) != len(focus)):
        errors["focus"] = "Chọn 1 hoặc 2 trọng tâm trong danh mục."
    brief["focus"] = focus
    wpm = data.get("wpm")
    if wpm is not None:
        if type(wpm) is not int or not 90 <= wpm <= 200:
            errors["wpm"] = "Tốc độ từ 90 đến 200 từ/phút."
        else:
            brief["wpm"] = wpm
    if len(text("notes")) > 1000:
        errors["notes"] = "Ghi chú tối đa 1000 ký tự."
    if text("notes"):
        brief["notes"] = text("notes")
    if not errors and not Draft7Validator(load_json_schema("brief.schema.json")).is_valid(brief):
        errors["brief"] = "Brief chưa hợp lệ."
    return brief, errors


def write_brief(folder, brief):
    folder.mkdir(parents=True, exist_ok=True)
    ordered = {k: brief[k] for k in ("topic", "title", "situation", "cefr", "speakers", "focus", "wpm", "notes") if k in brief}
    write_text_atomic(folder / "brief.yaml",
        "# Tạo từ trang quản trị. Không ghi tên công ty, dự án, thông tin nội bộ thật.\n"
        + yaml.safe_dump(ordered, allow_unicode=True, sort_keys=False))
