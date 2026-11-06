"""Lệnh tạo brief, sinh, kiểm tra và duyệt kịch bản."""

import json
import re
import sys
from dataclasses import asdict
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated

import typer

from ..env import ensure_utf8_output, load_env_local
from ..paths import REPO_ROOT, resolve_content_root
from .approval import approval_state, approve as approve_script
from .brief import DATA_DIR, BriefError, load_brief, load_json_schema, load_yaml_data
from .checks import CheckReport, check_script
from .generator import generator_from_env
from .providers import GenerationError, ScriptGenerator, resolve_provider, options_payload, default_effort
from .briefs import validate_brief_input, write_brief
from .edits import apply_edits
from .runs import RunLocked, ensure_unlocked, script_run
from .workflow import generate_script, render_markdown, write_json_atomic, write_text_atomic

app = typer.Typer(help="Sinh và duyệt kịch bản bài học.", no_args_is_help=True)
ENV_LOCAL_PATH = REPO_ROOT / ".env.local"
RootOption = Annotated[Path | None, typer.Option(help="Thư mục chứa các bài học.")]


@app.callback()
def main() -> None:
    ensure_utf8_output()
    load_env_local(ENV_LOCAL_PATH)


def make_generator(provider: str | None = None, model: str | None = None, effort: str | None = None) -> ScriptGenerator:
    load_env_local(ENV_LOCAL_PATH)
    return generator_from_env(provider, model, effort)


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


def _emit(payload: dict, code: int = 0):
    typer.echo(json.dumps(payload, ensure_ascii=False))
    raise typer.Exit(code)


def _report_json(report):
    return {"errors": len(report.errors), "warnings": len(report.warnings),
            "metrics": report.metrics, "issues": [asdict(i) for i in report.issues]}


def _json_input():
    try:
        return json.loads(sys.stdin.buffer.read().decode("utf-8"))
    except (ValueError, UnicodeError):
        _emit({"ok": False, "error": "Dữ liệu gửi lên không phải JSON hợp lệ."}, 2)


def _json_folder(slug, root, *, must_exist=True):
    try:
        return _lesson_dir(slug, root, must_exist=must_exist)
    except typer.Exit:
        _emit({"ok": False, "error": "Slug hoặc thư mục bài không hợp lệ."}, 2)


def _json_data(folder):
    try:
        brief = load_brief(folder)
        data = json.loads((folder / "script.json").read_text(encoding="utf-8"))
        return brief, data
    except (BriefError, OSError, UnicodeError, ValueError):
        _emit({"ok": False, "error": "Không đọc được brief hoặc kịch bản; kiểm tra file trong terminal."}, 2)


def _unlocked(folder, json_mode=False):
    try:
        ensure_unlocked(folder)
    except RunLocked as error:
        if json_mode:
            _emit({"ok": False, "error": str(error)}, 2)
        _fail(str(error))


@app.command()
def options(json_mode: Annotated[bool, typer.Option("--json")] = False):
    payload = options_payload(load_yaml_data("focus.yaml"))
    if json_mode:
        _emit(payload)
    for provider in payload["providers"]:
        typer.echo(f"{provider['name']}: {'có khóa' if provider['hasKey'] else 'thiếu khóa'} · {provider['defaultModel']}")


@app.command(name="brief")
def brief_command(slug: str, input_path: Annotated[str, typer.Option("--input")] = "-",
                  update: bool = False, root: RootOption = None):
    data = _json_input()
    content_root = resolve_content_root(root)
    brief, errors = validate_brief_input(data, slug=slug, content_root=content_root, update=update)
    if errors:
        _emit({"ok": False, "error": "Brief chưa hợp lệ.", "fieldErrors": errors}, 2)
    folder = content_root / slug
    if update:
        _unlocked(folder, True)
    try:
        write_brief(folder, brief)
    except OSError:
        _emit({"ok": False, "error": "Không ghi được brief; kiểm tra quyền ghi."}, 2)
    _emit({"ok": True, "slug": slug})


@app.command()
def save(slug: str, input_path: Annotated[str, typer.Option("--input")] = "-", root: RootOption = None):
    folder = _json_folder(slug, root)
    _unlocked(folder, True)
    brief, old = _json_data(folder)
    try:
        data = apply_edits(old, _json_input())
    except ValueError as error:
        _emit({"ok": False, "error": str(error)}, 2)
    report = check_script(data, brief)
    try:
        write_json_atomic(folder / "script.json", data)
        _markdown(folder, data, brief, report)
    except OSError:
        _emit({"ok": False, "error": "Không ghi được kịch bản; kiểm tra quyền ghi."}, 2)
    _emit({"ok": True, "state": approval_state(data), "report": _report_json(report)})


@app.command()
def script(
    slug: str, root: RootOption = None,
    force: Annotated[bool, typer.Option(help="Ghi đè kịch bản hiện có.")] = False,
    provider: Annotated[str | None, typer.Option()] = None,
    model: Annotated[str | None, typer.Option()] = None,
    effort: Annotated[str | None, typer.Option()] = None,
    run_id: Annotated[str | None, typer.Option()] = None,
) -> None:
    """Sinh kịch bản và tự sửa tối đa hai lần."""
    folder = _lesson_dir(slug, root)
    resolve_error = None
    try:
        name, selected_model, selected_effort = resolve_provider(provider, model, effort)
    except GenerationError as error:
        resolve_error = str(error)
        name, selected_model, selected_effort = provider or "anthropic", model or "", effort or default_effort()
    started = time.monotonic()
    try:
        with script_run(folder, run_id=run_id, source="web" if run_id else "cli", provider=name,
                        model=selected_model, effort=selected_effort, force=force) as run:
            if resolve_error:
                run.fail(resolve_error, False)
                _fail(resolve_error)
            try:
                brief = load_brief(folder)
            except BriefError as error:
                run.fail("Brief chưa hợp lệ: " + error.errors[0], False)
                for message in error.errors:
                    typer.echo(message, err=True)
                raise typer.Exit(2)
            if (folder / "script.json").exists() and not force:
                existing = _read_script(folder)
                state = "đã duyệt" if isinstance(existing, dict) and existing.get("status") == "approved" else "nháp"
                message = f"Đã có kịch bản {state}; dùng --force để sinh lại."
                run.fail(message, False)
                _fail(message)
            try:
                result = generate_script(brief, make_generator(provider, model, effort))
            except GenerationError as error:
                run.fail(str(error), True)
                _fail(str(error))
            try:
                write_json_atomic(folder / "script.json", result.script)
                _markdown(folder, result.script, brief, result.report)
            except OSError:
                message = "Không ghi được kịch bản; kiểm tra quyền ghi và dung lượng ổ đĩa."
                run.fail(message, False)
                _fail(message)
            run.succeed(result.report, result.usage)
            _report(result.report)
            for error in result.revision_errors:
                typer.echo(f"Lỗi khi tự sửa: {error}", err=True)
            typer.echo(f"Token: vào {result.usage['input_tokens']} · ra {result.usage['output_tokens']}")
            typer.echo(f"Thời gian: {time.monotonic() - started:.1f} giây")
            raise typer.Exit(1 if result.report.errors else 0)
    except RunLocked as error:
        _fail(str(error))


@app.command()
def check(slug: str, root: RootOption = None,
          json_mode: Annotated[bool, typer.Option("--json")] = False, no_write: bool = False) -> None:
    """Kiểm tra lại kịch bản và cập nhật bản đọc cho người duyệt."""
    folder = _json_folder(slug, root) if json_mode else _lesson_dir(slug, root)
    if not no_write:
        _unlocked(folder, json_mode)
    brief, data = _json_data(folder) if json_mode else (_brief(folder), _read_script(folder))
    report = check_script(data, brief)
    if not no_write:
        try:
            _markdown(folder, data, brief, report)
        except OSError:
            if json_mode:
                _emit({"ok": False, "error": "Không ghi được script.md; kiểm tra quyền ghi."}, 2)
            _fail("Không ghi được script.md; kiểm tra quyền ghi.")
    if json_mode:
        _emit({"ok": True, "state": approval_state(data) if isinstance(data, dict) else "draft", "report": _report_json(report)}, 1 if report.errors else 0)
    _report(report)
    typer.echo(f"Trạng thái: {_state_text(data)}")
    raise typer.Exit(1 if report.errors else 0)


@app.command(name="approve")
def approve(slug: str, by: Annotated[str, typer.Option(help="Tên người duyệt.")], root: RootOption = None,
            accept_warnings: Annotated[str | None, typer.Option(help="Lý do chấp nhận cảnh báo.")] = None,
            json_mode: Annotated[bool, typer.Option("--json")] = False) -> None:
    """Duyệt kịch bản sau khi kiểm tra lỗi và cảnh báo."""
    folder = _json_folder(slug, root) if json_mode else _lesson_dir(slug, root)
    _unlocked(folder, json_mode)
    if not by.strip():
        if json_mode:
            _emit({"ok": False, "error": "Tên người duyệt không được để trống."}, 2)
        _fail("Tên người duyệt không được để trống.")
    brief, data = _json_data(folder) if json_mode else (_brief(folder), _read_script(folder))
    report = check_script(data, brief)
    if not json_mode:
        _report(report)
    if report.errors:
        if json_mode:
            _emit({"ok": False, "error": "Kịch bản còn lỗi; sửa lỗi trước khi duyệt.", "report": _report_json(report)}, 1)
        _fail("Kịch bản còn lỗi; sửa lỗi trước khi duyệt.", 1)
    if report.warnings and not (accept_warnings and accept_warnings.strip()):
        if json_mode:
            _emit({"ok": False, "error": f"Còn {len(report.warnings)} cảnh báo; nhập lý do chấp nhận cảnh báo.", "report": _report_json(report)}, 1)
        _fail(f'Còn {len(report.warnings)} cảnh báo; duyệt bằng --accept-warnings "<lý do>"', 1)
    approved = approve_script(data, by, accept_warnings, datetime.now(timezone.utc))
    try:
        write_json_atomic(folder / "script.json", approved)
        _markdown(folder, approved, brief, report)
    except OSError:
        if json_mode:
            _emit({"ok": False, "error": "Không ghi được kịch bản đã duyệt; kiểm tra quyền ghi."}, 2)
        _fail("Không ghi được kịch bản đã duyệt; kiểm tra quyền ghi.")
    if json_mode:
        _emit({"ok": True, "state": "approved", "report": _report_json(report)})
    typer.echo(f"Trạng thái: {_state_text(approved)}")
