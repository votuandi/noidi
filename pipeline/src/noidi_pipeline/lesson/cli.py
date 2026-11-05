"""Lệnh tạo brief, sinh, kiểm tra và duyệt kịch bản."""

import json
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated

import typer

from ..env import ensure_utf8_output, load_env_local
from ..paths import REPO_ROOT, resolve_content_root
from .approval import approval_state, approve as approve_script
from .brief import DATA_DIR, BriefError, load_brief, load_json_schema
from .checks import CheckReport, check_script
from .generator import GenerationError, ScriptGenerator, generator_from_env
from .workflow import generate_script, render_markdown, write_json_atomic, write_text_atomic

app = typer.Typer(help="Sinh và duyệt kịch bản bài học.", no_args_is_help=True)
ENV_LOCAL_PATH = REPO_ROOT / ".env.local"
RootOption = Annotated[Path | None, typer.Option(help="Thư mục chứa các bài học.")]


@app.callback()
def main() -> None:
    ensure_utf8_output()
    load_env_local(ENV_LOCAL_PATH)


def make_generator(provider: str | None = None, model: str | None = None) -> ScriptGenerator:
    load_env_local(ENV_LOCAL_PATH)
    return generator_from_env(provider, model)


def _fail(message: str, code: int = 2) -> None:
    typer.echo(message, err=True)
    raise typer.Exit(code)


def _lesson_dir(slug: str, root: Path | None, *, must_exist: bool = True) -> Path:
    schema = load_json_schema("brief.schema.json")["properties"]["topic"]
    if len(slug) > 80 or re.fullmatch(schema["pattern"], slug) is None:
        _fail("Slug không hợp lệ: dùng chữ thường, số và dấu gạch nối, tối đa 80 ký tự.")
    content_root = resolve_content_root(root)
    lesson_dir = content_root / slug
    if must_exist and (not content_root.is_dir() or not lesson_dir.is_dir()):
        _fail("Thư mục bài hoặc thư mục gốc không tồn tại — chạy lesson new trước.")
    return lesson_dir


def _brief(folder: Path):
    try:
        return load_brief(folder)
    except BriefError as error:
        for message in error.errors:
            typer.echo(message, err=True)
        raise typer.Exit(2) from error


def _read_script(folder: Path):
    try:
        return json.loads((folder / "script.json").read_text(encoding="utf-8"))
    except (OSError, UnicodeError, ValueError):
        _fail("Không đọc được script.json: thiếu file, JSON hỏng hoặc không thể đọc file.")


def _state_text(script) -> str:
    state = approval_state(script) if isinstance(script, dict) else "draft"
    if state == "modified":
        return "đã sửa sau khi duyệt — chạy lại lesson approve"
    if state == "approved":
        return f"đã duyệt bởi {script['approval'].get('by', '?')}"
    return "nháp"


def _report(report: CheckReport) -> None:
    typer.echo(f"Kiểm tra: {len(report.errors)} lỗi · {len(report.warnings)} cảnh báo")
    for issue in report.issues:
        typer.echo(f"{'Lỗi' if issue.level == 'error' else 'Cảnh báo'} [{issue.code}]: {issue.message}", err=issue.level == "error")
    if report.metrics:
        typer.echo(f"Số từ: {report.metrics['word_count']} · Thời lượng dự kiến: {report.metrics['estimated_duration_ms'] / 1000:.1f} giây")


def _markdown(folder: Path, script, brief, report: CheckReport) -> None:
    write_text_atomic(folder / "script.md", render_markdown(script if isinstance(script, dict) else {}, brief, report, _state_text(script)))


@app.command()
def new(slug: str, root: RootOption = None) -> None:
    """Tạo brief mẫu cho bài học mới."""
    folder = _lesson_dir(slug, root, must_exist=False)
    if (folder / "brief.yaml").exists():
        _fail("Đã có brief.yaml; không ghi đè brief hiện có.")
    try:
        folder.mkdir(parents=True, exist_ok=True)
        write_text_atomic(folder / "brief.yaml", (DATA_DIR / "brief.template.yaml").read_text(encoding="utf-8"))
    except OSError:
        _fail("Không tạo được brief.yaml; kiểm tra đường dẫn và quyền ghi.")
    typer.echo(str(folder / "brief.yaml"))
    typer.echo(f"Điền brief.yaml rồi chạy: lesson script {slug}")


@app.command()
def script(
    slug: str,
    root: RootOption = None,
    force: Annotated[bool, typer.Option(help="Ghi đè kịch bản hiện có.")] = False,
    provider: Annotated[str | None, typer.Option(help="Nhà cung cấp LLM (anthropic, openai, gemini); mặc định theo NOIDI_LLM_PROVIDER.")] = None,
    model: Annotated[str | None, typer.Option(help="Model; mặc định theo NOIDI_LLM_MODEL hoặc model mặc định của nhà cung cấp.")] = None,
) -> None:
    """Sinh kịch bản và tự sửa tối đa hai lần."""
    folder = _lesson_dir(slug, root)
    brief = _brief(folder)
    if (folder / "script.json").exists() and not force:
        existing = _read_script(folder)
        state = "đã duyệt" if isinstance(existing, dict) and existing.get("status") == "approved" else "nháp"
        _fail(f"Đã có kịch bản {state}; dùng --force để sinh lại.")
    started = time.monotonic()
    try:
        result = generate_script(brief, make_generator(provider, model))
    except GenerationError as error:
        _fail(str(error))
    try:
        write_json_atomic(folder / "script.json", result.script)
        _markdown(folder, result.script, brief, result.report)
    except OSError:
        _fail("Không ghi được kịch bản; kiểm tra quyền ghi và dung lượng ổ đĩa.")
    _report(result.report)
    for error in result.revision_errors:
        typer.echo(f"Lỗi khi tự sửa: {error}", err=True)
    typer.echo(f"Token: vào {result.usage['input_tokens']} · ra {result.usage['output_tokens']}")
    typer.echo(f"Thời gian: {time.monotonic() - started:.1f} giây")
    raise typer.Exit(1 if result.report.errors else 0)


@app.command()
def check(slug: str, root: RootOption = None) -> None:
    """Kiểm tra lại kịch bản và cập nhật bản đọc cho người duyệt."""
    folder = _lesson_dir(slug, root)
    brief = _brief(folder)
    data = _read_script(folder)
    report = check_script(data, brief)
    try:
        _markdown(folder, data, brief, report)
    except OSError:
        _fail("Không ghi được script.md; kiểm tra quyền ghi.")
    _report(report)
    typer.echo(f"Trạng thái: {_state_text(data)}")
    raise typer.Exit(1 if report.errors else 0)


@app.command(name="approve")
def approve(slug: str, by: Annotated[str, typer.Option(help="Tên người duyệt.")], root: RootOption = None,
            accept_warnings: Annotated[str | None, typer.Option(help="Lý do chấp nhận cảnh báo.")] = None) -> None:
    """Duyệt kịch bản sau khi kiểm tra lỗi và cảnh báo."""
    folder = _lesson_dir(slug, root)
    if not by.strip():
        _fail("Tên người duyệt không được để trống.")
    brief = _brief(folder)
    data = _read_script(folder)
    report = check_script(data, brief)
    _report(report)
    if report.errors:
        _fail("Kịch bản còn lỗi; sửa lỗi trước khi duyệt.", 1)
    if report.warnings and not (accept_warnings and accept_warnings.strip()):
        _fail(f'Còn {len(report.warnings)} cảnh báo; duyệt bằng --accept-warnings "<lý do>"', 1)
    approved = approve_script(data, by, accept_warnings, datetime.now(timezone.utc))
    try:
        write_json_atomic(folder / "script.json", approved)
        _markdown(folder, approved, brief, report)
    except OSError:
        _fail("Không ghi được kịch bản đã duyệt; kiểm tra quyền ghi.")
    typer.echo(f"Trạng thái: {_state_text(approved)}")
