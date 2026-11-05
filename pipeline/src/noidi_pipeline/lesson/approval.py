"""Duyệt nội dung và chặn các bước sau khi chưa duyệt."""

import hashlib
import json
from copy import deepcopy
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

import typer
from jsonschema import Draft7Validator, FormatChecker

from .brief import load_json_schema


def content_hash(script: dict) -> str:
    content = {key: value for key, value in script.items() if key not in ("status", "approval")}
    return hashlib.sha256(json.dumps(content, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()


def approval_state(script: dict) -> Literal["draft", "approved", "modified"]:
    if script.get("status") != "approved":
        return "draft"
    approval = script.get("approval")
    if isinstance(approval, dict) and approval.get("sha256") == content_hash(script):
        return "approved"
    return "modified"


def approve(script: dict, by: str, accepted_warnings: str | None, now: datetime) -> dict:
    if not by.strip():
        raise ValueError("Tên người duyệt không được để trống.")
    result = deepcopy(script)
    result["status"] = "approved"
    result["approval"] = {"by": by.strip(), "at": now.astimezone(timezone.utc).isoformat().replace("+00:00", "Z"),
                          "sha256": content_hash(script)}
    if accepted_warnings and accepted_warnings.strip():
        result["approval"]["acceptedWarnings"] = accepted_warnings.strip()
    return result


class ScriptNotApproved(Exception):
    """Kịch bản chưa đủ điều kiện cho bước tiếp theo."""


def require_approved_script(lesson_dir: Path) -> dict:
    """Mọi lệnh sau bước kịch bản (E01-US02 trở đi) phải gọi gate_or_exit đầu tiên."""
    path = lesson_dir / "script.json"
    if not path.is_file():
        raise ScriptNotApproved("Chưa có script.json — chạy lesson script trước")
    try:
        script = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeError, ValueError):
        raise ScriptNotApproved("Không đọc được script.json — JSON hỏng hoặc không thể đọc file.") from None
    if not Draft7Validator(load_json_schema("script.schema.json"), format_checker=FormatChecker()).is_valid(script):
        raise ScriptNotApproved("script.json sai schema — kiểm tra lại kịch bản trước khi duyệt.")
    state = approval_state(script)
    if state == "draft":
        raise ScriptNotApproved("Kịch bản chưa được duyệt — chạy lesson approve")
    if state == "modified":
        raise ScriptNotApproved("Kịch bản đã sửa sau khi duyệt — chạy lại lesson approve")
    return script


def gate_or_exit(lesson_dir: Path) -> dict:
    try:
        return require_approved_script(lesson_dir)
    except ScriptNotApproved as error:
        typer.echo(str(error), err=True)
        raise typer.Exit(3) from error
