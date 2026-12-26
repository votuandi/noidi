"""Lệnh tạo brief, sinh, kiểm tra và duyệt kịch bản."""

import json
import re
import sys
from dataclasses import asdict
import time
import hashlib
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated

import typer

from ..env import ensure_utf8_output, load_env_local
from ..paths import REPO_ROOT, resolve_content_root
from .approval import approval_state, approve as approve_script, gate_or_exit, require_approved_script, ScriptNotApproved
from .audio import AudioError, approve_audio, is_recorded, read_transcript
from .audio_workflow import generate_audio
from .ffmpeg import write_wav
from .tts import TtsError, make_tts, pick_voices, resolve_tts_provider, voices_payload
from .brief import DATA_DIR, BriefError, load_brief, load_json_schema, load_yaml_data
from .checks import CheckReport, check_script
from .generator import generator_from_env
from .providers import GenerationError, ScriptGenerator, resolve_provider, options_payload, default_effort
from .briefs import validate_brief_input, write_brief
from .edits import apply_edits
from .runs import RunLocked, ensure_unlocked, script_run, pipeline_run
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


@app.command()
def voices(json_mode: Annotated[bool, typer.Option("--json")] = False, root: RootOption = None):
    """Liệt kê giọng và nhà cung cấp TTS."""
    payload = voices_payload()
    if json_mode:
        _emit(payload)
    for item in payload["providers"]:
        typer.echo(f"{item['name']}: {item['label']} · {'có khóa' if item['hasKey'] else 'thiếu khóa'}")


@app.command()
def audio(slug: str, root: RootOption = None, provider: Annotated[str | None, typer.Option()] = None,
          voice: Annotated[list[str] | None, typer.Option("--voice")] = None,
          pause_ms: Annotated[int | None, typer.Option()] = None, rate: int = 0, force: bool = False,
          run_id: Annotated[str | None, typer.Option()] = None):
    """Tạo audio và timestamp từ kịch bản đã duyệt."""
    folder = _lesson_dir(slug, root)
    script = gate_or_exit(folder)
    requested = {}
    for value in voice or []:
        if re.fullmatch(r"[A-C]=[^=]+", value) is None:
            _fail("--voice phải có dạng A=<giọng>.")
        speaker_id, selected = value.split("=", 1)
        requested[speaker_id] = selected
    name = provider or voices_payload()["defaultProvider"]
    chosen, resolve_error = requested, None
    try:
        name = resolve_tts_provider(provider)
        try:
            previous = read_transcript(folder)
        except AudioError:
            previous = None
        chosen = pick_voices(script["speakers"], requested, previous.get("voices") if previous else None)
    except TtsError as error:
        resolve_error = error
    pause = pause_ms if pause_ms is not None else load_yaml_data("thresholds.yaml")["turn_pause_ms"]
    try:
        with pipeline_run(folder, kind="audio", fields=dict(provider=name, voices=chosen, ratePct=rate,
                          turnPauseMs=pause, force=force), run_id=run_id, source="web" if run_id else "cli") as run:
            try:
                if resolve_error:
                    raise resolve_error
                if (folder / "audio/transcript.json").exists() and not force:
                    raise AudioError("Đã có audio; dùng --force để tạo lại.")
                transcript = generate_audio(folder, script, make_tts(name), provider=name, voices=chosen,
                    rate_pct=rate, turn_pause_ms=pause, run_id=run.lock["runId"], now=lambda: datetime.now(timezone.utc))
            except (TtsError, AudioError) as error:
                run.fail(str(error), error.retryable if isinstance(error, TtsError) else False)
                _fail(str(error))
            except OSError:
                message = "Không ghi được audio; kiểm tra quyền ghi và dung lượng ổ đĩa."
                run.fail(message, False)
                _fail(message)
            run.succeed_audio(transcript)
            typer.echo(f"Thời lượng: {transcript['durationMs'] / 1000:.1f} giây")
            typer.echo(f"Tốc độ: {transcript['wpm']} từ/phút · LUFS: {transcript['lufs']:.1f}")
            for warning in transcript["warnings"]:
                typer.echo(f"Cảnh báo [{warning['code']}]: {warning['message']}")
    except RunLocked as error:
        _fail(str(error))


@app.command(name="import")
def import_audio(
    audio: Annotated[Path | None, typer.Argument(help="File audio WAV thu thật (tùy chọn nếu có --video).")] = None,
    video: Annotated[Path | None, typer.Option("--video", help="File video người nói (MP4/MOV/WebM/MKV).")] = None,
    script: Annotated[Path | None, typer.Option("--script", help="File script.json đã duyệt (tùy chọn).")] = None,
    slug: Annotated[str | None, typer.Option("--slug", help="Slug thư mục bài học.")] = None,
    consent: Annotated[Path | None, typer.Option("--consent", help="File đồng ý của người nói (PDF/ảnh).")] = None,
    speaker: Annotated[str | None, typer.Option("--speaker", help="Tên người nói.")] = None,
    provider: Annotated[str | None, typer.Option("--provider", help="Bộ căn thời gian: whisperx hoặc fake.")] = None,
    cefr: Annotated[str, typer.Option("--cefr", help="Mức CEFR: A2, B1 hoặc B2.")] = "B1",
    force: Annotated[bool, typer.Option(help="Ghi đè audio hiện có.")] = False,
    run_id: Annotated[str | None, typer.Option()] = None,
    root: RootOption = None,
) -> None:
    """Nhập bài từ audio thu thật và/hoặc video người nói (khử ồn, chuẩn hóa và căn thời gian từng từ)."""
    from .asr import make_aligner, resolve_asr_provider
    from .consent import ConsentError, save_consent
    from .import_workflow import LOW_CONFIDENCE_THRESHOLD, import_recorded_audio

    if audio is None and video is None:
        _fail("Cần truyền ít nhất file audio WAV hoặc --video.")
    if audio is not None and not audio.is_file():
        _fail(f"Không tìm thấy file audio: {audio}")
    if video is not None and not video.is_file():
        _fail(f"Không tìm thấy file video: {video}")
    resolved_slug = slug
    if not resolved_slug:
        source_for_slug = audio if audio is not None else video
        assert source_for_slug is not None
        raw_slug = re.sub(r"[^a-z0-9]+", "-", source_for_slug.stem.lower()).strip("-")
        resolved_slug = (raw_slug or "recorded-lesson")[:80].strip("-") or "recorded-lesson"
    folder = _lesson_dir(resolved_slug, root, must_exist=False)

    script_data = None
    if script is not None:
        try:
            script_data = json.loads(script.read_text(encoding="utf-8"))
            if not isinstance(script_data, dict) or not isinstance(script_data.get("lines"), list):
                raise ValueError()
        except (OSError, UnicodeError, ValueError):
            _fail(f"Không đọc được kịch bản hợp lệ từ {script}.")
        folder.mkdir(parents=True, exist_ok=True)
        target_script = folder / "script.json"
        if script.resolve() != target_script.resolve():
            write_json_atomic(target_script, script_data)
        if isinstance(script_data.get("cefr"), str):
            cefr = script_data["cefr"]

    if not (folder / "brief.yaml").exists():
        focus_catalog = list(load_yaml_data("focus.yaml").keys())
        speaker_label = (speaker or "Người nói").strip()[:40] or "Người nói"
        title = (script_data.get("title") if isinstance(script_data, dict) and isinstance(script_data.get("title"), str)
                 else resolved_slug.replace("-", " ").title())[:120]
        minimal_brief = {
            "topic": "workplace",
            "title": title,
            "situation": "Bài luyện nghe nhập từ bản thu âm giọng thật.",
            "cefr": cefr if cefr in ("A2", "B1", "B2") else "B1",
            "speakers": [{"id": "A", "name": speaker_label, "accent": "en-US", "role": "Speaker"}],
            "focus": [focus_catalog[0]],
        }
        write_brief(folder, minimal_brief)

    if consent is not None:
        try:
            save_consent(folder, consent, speaker or "Người nói", datetime.now(timezone.utc))
        except ConsentError as error:
            _fail(str(error))

    resolve_error = None
    try:
        name = resolve_asr_provider(provider)
    except AudioError as error:
        resolve_error = error
        name = (provider or "whisperx").strip().lower()

    try:
        with pipeline_run(
            folder,
            kind="import",
            fields=dict(provider=name, hasScript=script_data is not None, hasVideo=video is not None, force=force),
            run_id=run_id,
            source="web" if run_id else "cli",
        ) as run:
            try:
                if resolve_error is not None:
                    raise resolve_error
                if (folder / "audio/transcript.json").exists() and not force:
                    raise AudioError("Đã có audio; dùng --force để nhập lại.")
                aligner = make_aligner(name)
                transcript = import_recorded_audio(
                    folder,
                    audio,
                    aligner,
                    provider=name,
                    cefr=cefr,
                    script=script_data,
                    run_id=run.lock["runId"],
                    now=lambda: datetime.now(timezone.utc),
                    video_path=video,
                )
            except AudioError as error:
                run.fail(str(error), False)
                _fail(str(error))
            except OSError:
                message = "Không ghi được audio; kiểm tra quyền ghi và dung lượng ổ đĩa."
                run.fail(message, False)
                _fail(message)
            run.succeed_import(transcript)
            typer.echo(f"Đã nhập bài: {resolved_slug}")
            typer.echo(f"Câu: {len(transcript['lines'])} · Từ: {transcript['wordCount']} · Thời lượng: {transcript['durationMs'] / 1000:.1f} giây")
            typer.echo(f"Tốc độ: {transcript['wpm']} từ/phút · LUFS: {transcript['lufs']:.1f}")
            if isinstance(transcript.get("video"), dict):
                v = transcript["video"]
                typer.echo(f"Video: {v['codec'].upper()} · {v['width']}x{v['height']} · Độ lệch A/V: {v['avOffsetMs']} ms")
            low_words = [
                f"{line['id']}:{w['t']} ({round(w['c'] * 100)}%)"
                for line in transcript["lines"]
                for w in line["words"]
                if isinstance(w.get("c"), (int, float)) and w["c"] < LOW_CONFIDENCE_THRESHOLD
            ]
            typer.echo(f"Từ độ tin cậy thấp (< {int(LOW_CONFIDENCE_THRESHOLD * 100)}%): {len(low_words)}")
            if low_words:
                typer.echo("  " + ", ".join(low_words[:20]))
            for warning in transcript["warnings"]:
                typer.echo(f"Cảnh báo [{warning['code']}]: {warning['message']}")
    except RunLocked as error:
        _fail(str(error))


@app.command(name="consent-check")
def consent_check(
    slug: str,
    root: RootOption = None,
    json_mode: Annotated[bool, typer.Option("--json")] = False,
) -> None:
    """Kiểm tra file đồng ý của người nói trong thư mục consent/."""
    from .consent import check_consent

    folder = _json_folder(slug, root) if json_mode else _lesson_dir(slug, root)
    ok, record, error = check_consent(folder)
    if json_mode:
        _emit({"ok": ok, "consent": record, "error": error}, 0 if ok else 1)
    if ok and record:
        typer.echo(f"ĐẠT  {slug}: {record['fileName']} · Người nói: {record['speakerName']}")
    else:
        _fail(error or "Thiếu hoặc sai file đồng ý.", 1)


@app.command(name="voice-preview")
def voice_preview(slug: str, speaker: Annotated[str, typer.Option()], voice: Annotated[str, typer.Option()],
                  root: RootOption = None, rate: int = 0, provider: Annotated[str | None, typer.Option()] = None,
                  json_mode: Annotated[bool, typer.Option("--json")] = False):
    """Tạo hoặc dùng lại một câu nghe thử."""
    folder = _json_folder(slug, root) if json_mode else _lesson_dir(slug, root)
    try:
        script = require_approved_script(folder)
        name = resolve_tts_provider(provider)
        pick_voices(script["speakers"], {speaker: voice})
        if rate not in load_yaml_data("thresholds.yaml")["tts_rates"]:
            raise AudioError("Tốc độ đọc phải là một trong -20…20, bước 5.")
        line = next((line for line in script["lines"] if line["speaker"] == speaker), None)
        if line is None:
            raise AudioError(f"Không có người nói {speaker} trong kịch bản.")
        digest = hashlib.sha256(f"{name}|{voice}|{rate}|{line['text']}".encode("utf-8")).hexdigest()[:16]
        path = folder / ".pipeline/previews" / f"{digest}.wav"
        if not path.is_file():
            clip = make_tts(name).synthesize(line["text"], voice, rate)
            path.parent.mkdir(parents=True, exist_ok=True)
            write_wav(path, clip.pcm, clip.sample_rate)
    except (ScriptNotApproved, TtsError, AudioError) as error:
        if json_mode:
            _emit({"ok": False, "error": str(error)}, 2)
        _fail(str(error), 3 if isinstance(error, ScriptNotApproved) else 2)
    except OSError:
        message = "Không ghi được audio nghe thử; kiểm tra quyền ghi."
        if json_mode:
            _emit({"ok": False, "error": message}, 2)
        _fail(message)
    if json_mode:
        _emit({"ok": True, "file": f"preview-{digest}.wav"})
    typer.echo(str(path))


def _read_script_optional(folder: Path, transcript: dict | None) -> dict | None:
    path = folder / "script.json"
    if not path.exists() and is_recorded(transcript) and transcript.get("scriptSha256") is None:
        return None
    return _read_script(folder)


def _lesson_context(folder: Path, transcript: dict | None):
    brief = _brief(folder)
    script = _read_script_optional(folder, transcript)
    if isinstance(script, dict):
        return brief, script, script["cefr"], script.get("speakers", [])
    cefr = transcript.get("cefr", brief.cefr) if isinstance(transcript, dict) else brief.cefr
    speakers = [{"id": s.id, "name": s.name, "accent": s.accent} for s in brief.speakers]
    return brief, None, cefr, speakers


@app.command(name="audio-approve")
def audio_approve(slug: str, by: Annotated[str, typer.Option()], root: RootOption = None,
                  accept_warnings: Annotated[str | None, typer.Option()] = None,
                  json_mode: Annotated[bool, typer.Option("--json")] = False):
    """Duyệt audio và các cảnh báo sau khi nghe."""
    folder = _json_folder(slug, root) if json_mode else _lesson_dir(slug, root)
    _unlocked(folder, json_mode)
    try:
        transcript = read_transcript(folder)
        if is_recorded(transcript) and transcript.get("scriptSha256") is None:
            script = None
        else:
            script = json.loads((folder / "script.json").read_text(encoding="utf-8"))
            if not isinstance(script, dict):
                raise AudioError("Không đọc được script.json.")
        approve_audio(folder, script, by, accept_warnings, datetime.now(timezone.utc))
    except (AudioError, OSError, ValueError) as error:
        message = str(error) if isinstance(error, AudioError) else "Không đọc hoặc ghi được file audio/kịch bản."
        if json_mode:
            _emit({"ok": False, "error": message}, 2)
        _fail(message)
    if json_mode:
        _emit({"ok": True, "state": "approved"})
    typer.echo("Audio đã duyệt.")


@app.command(name="transcript-save")
def transcript_save(slug: str, input_path: Annotated[str, typer.Option("--input")] = "-",
                    root: RootOption = None, json_mode: Annotated[bool, typer.Option("--json")] = False):
    """Lưu bản sửa phụ đề, yêu cầu duyệt lại audio khi nội dung đổi."""
    from .transcript_edit import apply_transcript_edits
    folder = _json_folder(slug, root)
    _unlocked(folder, True)
    try:
        transcript = read_transcript(folder)
        if transcript is None:
            raise ValueError("Bài chưa có audio.")
        data = _json_input() if input_path == "-" else json.loads(Path(input_path).read_text(encoding="utf-8"))
        updated = apply_transcript_edits(transcript, data)
        write_json_atomic(folder / "audio/transcript.json", updated)
    except (ValueError, AudioError) as error:
        _emit({"ok": False, "error": str(error)}, 2)
    except OSError:
        _emit({"ok": False, "error": "Không ghi được audio; kiểm tra quyền ghi."}, 2)
    _emit({"ok": True})


@app.command()
def annotate(slug: str, root: RootOption = None,
             provider: Annotated[str | None, typer.Option()] = None,
             model: Annotated[str | None, typer.Option()] = None,
             effort: Annotated[str | None, typer.Option()] = None,
             overwrite_manual: bool = False,
             run_id: Annotated[str | None, typer.Option()] = None):
    """Tạo chú thích từ audio đã duyệt, giữ các chỗ sửa tay."""
    from .audio import audio_gate_or_exit
    from .annotations import annotation_state, annotation_issues
    from .annotate_workflow import generate_annotations
    folder = _lesson_dir(slug, root)
    transcript = audio_gate_or_exit(folder)
    resolve_error = None
    try:
        name, selected_model, selected_effort = resolve_provider(provider, model, effort)
    except GenerationError as error:
        resolve_error = str(error)
        name, selected_model, selected_effort = provider or "anthropic", model or "", effort or default_effort()
    try:
        with pipeline_run(folder, kind="annotate", fields=dict(provider=name, model=selected_model,
                          effort=selected_effort, overwriteManual=overwrite_manual),
                          run_id=run_id, source="web" if run_id else "cli") as run:
            if resolve_error:
                run.fail(resolve_error, False)
                _fail(resolve_error)
            previous = None
            if annotation_state(folder, transcript) not in {"missing", "invalid"}:
                previous = json.loads((folder / "annotations.json").read_text(encoding="utf-8"))
            try:
                ann, usage = generate_annotations(transcript, _read_script_optional(folder, transcript),
                    make_generator(provider, model, effort), previous=previous, overwrite_manual=overwrite_manual,
                    meta=dict(provider=name, model=selected_model, effort=selected_effort),
                    now=datetime.now(timezone.utc))
                write_json_atomic(folder / "annotations.json", ann)
            except GenerationError as error:
                run.fail(str(error), True)
                _fail(str(error))
            except OSError:
                message = "Không ghi được chú thích; kiểm tra quyền ghi."
                run.fail(message, False)
                _fail(message)
            review = sum(i["code"] in {"ipa-guess", "ipa-missing"} for i in annotation_issues(ann))
            run.succeed_annotate(review, usage)
            typer.echo(f"Câu: {len(ann['segments'])} · Cần sửa tay: {review}")
            typer.echo(f"Token: vào {usage['input_tokens']} · ra {usage['output_tokens']}")
    except RunLocked as error:
        _fail(str(error))


def _annotation_data(folder):
    from .annotations import AnnotationError, annotation_state
    transcript = read_transcript(folder)
    if transcript is None or annotation_state(folder, transcript) in {"missing", "invalid"}:
        raise AnnotationError("Không đọc được chú thích hoặc transcript.")
    return transcript, json.loads((folder / "annotations.json").read_text(encoding="utf-8"))


@app.command(name="annotate-save")
def annotate_save(slug: str, input_path: Annotated[str, typer.Option("--input")] = "-",
                  root: RootOption = None, json_mode: Annotated[bool, typer.Option("--json")] = False):
    from .annotations import AnnotationError, annotation_state, apply_annotation_edits
    folder = _json_folder(slug, root)
    _unlocked(folder, True)
    try:
        transcript, ann = _annotation_data(folder)
        if annotation_state(folder, transcript) == "stale":
            raise AnnotationError("Audio đã đổi; tạo lại chú thích trước khi sửa.")
        data = _json_input() if input_path == "-" else json.loads(Path(input_path).read_text(encoding="utf-8"))
        updated = apply_annotation_edits(ann, transcript, data)
        write_json_atomic(folder / "annotations.json", updated)
    except (AnnotationError, AudioError, OSError, ValueError) as error:
        _emit({"ok": False, "error": str(error)}, 2)
    _emit({"ok": True, "state": "draft"})


@app.command(name="annotate-approve")
def annotate_approve(slug: str, by: Annotated[str, typer.Option()], root: RootOption = None,
                     json_mode: Annotated[bool, typer.Option("--json")] = False):
    from .audio import audio_state
    from .annotations import AnnotationError, annotation_issues, approve_annotations
    folder = _json_folder(slug, root)
    _unlocked(folder, True)
    try:
        transcript = read_transcript(folder)
        if is_recorded(transcript) and transcript.get("scriptSha256") is None:
            if audio_state(folder, None) != "approved":
                raise AnnotationError("Audio chưa được duyệt — chạy lesson audio-approve")
        else:
            script = require_approved_script(folder)
            if audio_state(folder, script) != "approved":
                raise AnnotationError("Audio chưa được duyệt — chạy lesson audio-approve")
        transcript, ann = _annotation_data(folder)
        issues = annotation_issues(ann)
        if issues:
            _emit({"ok": False, "error": f"Còn {len(issues)} vấn đề; sửa trước khi duyệt.", "issues": issues}, 1)
        approve_annotations(folder, transcript, by, datetime.now(timezone.utc))
    except (AnnotationError, AudioError, ScriptNotApproved, OSError, ValueError) as error:
        _emit({"ok": False, "error": str(error)}, 2)
    _emit({"ok": True, "state": "approved"})


@app.command()
def tests(slug: str, root: RootOption = None,
          part: Annotated[str | None, typer.Option()] = None,
          provider: Annotated[str | None, typer.Option()] = None,
          model: Annotated[str | None, typer.Option()] = None,
          effort: Annotated[str | None, typer.Option()] = None,
          overwrite_manual: bool = False,
          run_id: Annotated[str | None, typer.Option()] = None):
    """Sinh bài test, giữ phần sửa tay trừ khi yêu cầu ghi đè."""
    from .annotations import annotate_gate_or_exit
    from .tests_workflow import PARTS, generate_tests, tests_state
    from .tests_rules import check_tests
    folder = _lesson_dir(slug, root)
    ann = annotate_gate_or_exit(folder)
    transcript = read_transcript(folder)
    if part is not None and part not in PARTS:
        _fail('Phần bài test không hợp lệ.')
    resolve_error = None
    try:
        name, selected_model, selected_effort = resolve_provider(provider, model, effort)
    except GenerationError as error:
        resolve_error = str(error)
        name, selected_model, selected_effort = provider or 'anthropic', model or '', effort or default_effort()
    try:
        with pipeline_run(folder, kind='tests', fields=dict(provider=name,model=selected_model,effort=selected_effort,part=part,overwriteManual=overwrite_manual),run_id=run_id,source='web' if run_id else 'cli') as run:
            if resolve_error:
                run.fail(resolve_error,False);_fail(resolve_error)
            previous=None
            if tests_state(folder,transcript) not in ('missing','invalid'):
                previous=json.loads((folder/'tests.json').read_text(encoding='utf-8'))
            if part and previous is None:
                message='Sinh toàn bộ bài test trước khi sinh lại một phần.'
                run.fail(message,False);_fail(message)
            try:
                brief, script, cefr, speakers = _lesson_context(folder, transcript)
                script_ctx = script if script is not None else dict(cefr=cefr, keyPoints=[], speakers=speakers)
                focus = list(brief.focus)
                result, usage = generate_tests(transcript, ann, script_ctx, focus, make_generator(provider, model, effort), part=part, previous=previous, overwrite_manual=overwrite_manual, meta=dict(provider=name, model=selected_model, effort=selected_effort), now=datetime.now(timezone.utc))
                write_json_atomic(folder/'tests.json', result)
            except (GenerationError, OSError) as error:
                message = str(error) if isinstance(error, GenerationError) else 'Không ghi được bài test; kiểm tra quyền ghi.'
                run.fail(message, isinstance(error, GenerationError)); _fail(message)
            issues = check_tests(result, transcript, ann, cefr, focus, speakers=[s['name'] for s in speakers])
            errors=sum(i['severity']=='error' for i in issues)
            warnings=sum(i['severity']=='warning' for i in issues)
            run.succeed_tests(errors,warnings,result['firstPass'] if previous is None else None,usage)
            typer.echo(f'Lỗi: {errors} · Cảnh báo: {warnings}')
    except RunLocked as error:
        _fail(str(error))


@app.command(name='tests-check')
def tests_check(slug: str,root: RootOption = None,json_mode: Annotated[bool,typer.Option('--json')] = False):
    from .tests_workflow import tests_state
    from .tests_rules import check_tests
    folder=_json_folder(slug,root)
    try:
        transcript=read_transcript(folder)
        state=tests_state(folder,transcript) if transcript else ('invalid' if (folder/'tests.json').exists() else 'missing')
        data=json.loads((folder/'tests.json').read_text(encoding='utf-8')) if state in ('ok','stale') else None
        issues=[]
        if data and transcript:
            ann=json.loads((folder/'annotations.json').read_text(encoding='utf-8'))
            brief, _script, cefr, speakers = _lesson_context(folder, transcript)
            issues=check_tests(data,transcript,ann,cefr,list(brief.focus),speakers=[s['name'] for s in speakers])
    except (AudioError,OSError,ValueError,KeyError,TypeError):
        state,data,issues='invalid',None,[]
    _emit(dict(ok=True,state=state,tests=data,issues=issues))


@app.command(name='tests-save')
def tests_save(slug: str,root: RootOption = None,input_path: Annotated[str,typer.Option('--input')] = '-',json_mode: Annotated[bool,typer.Option('--json')] = False):
    from .tests_workflow import tests_state,apply_tests_edits
    from .tests_rules import check_tests
    folder=_json_folder(slug,root);_unlocked(folder,True)
    try:
        transcript=read_transcript(folder)
        if transcript is None or tests_state(folder,transcript)!='ok':raise ValueError('Bài test chưa hợp lệ cho audio hiện tại. Sinh lại bài test.')
        previous=json.loads((folder/'tests.json').read_text(encoding='utf-8'))
        edits=_json_input() if input_path=='-' else json.loads(Path(input_path).read_text(encoding='utf-8'))
        updated=apply_tests_edits(previous,transcript,edits)
        ann=json.loads((folder/'annotations.json').read_text(encoding='utf-8'))
        brief, _script, cefr, speakers = _lesson_context(folder, transcript)
        issues=check_tests(updated,transcript,ann,cefr,list(brief.focus),speakers=[s['name'] for s in speakers])
        write_json_atomic(folder/'tests.json',updated)
    except (AudioError,OSError,ValueError,KeyError,TypeError) as error:
        _emit(dict(ok=False,error=str(error)),2)
    _emit(dict(ok=True,issues=issues))


@app.command(name='tests-report')
def tests_report(root: RootOption = None,json_mode: Annotated[bool,typer.Option('--json')] = False):
    outcomes=[]
    for path in sorted(resolve_content_root(root).glob('*/.pipeline/runs.jsonl')):
        for line in path.read_text(encoding='utf-8').splitlines():
            try:
                entry=json.loads(line)
                if entry.get('kind')=='tests' and type(entry.get('firstPass')) is bool:
                    outcomes.append(entry['firstPass']);break
            except (ValueError,AttributeError):continue
    n=len(outcomes);k=sum(outcomes)
    _emit(dict(ok=True,lessons=n,firstPass=k,rate=k/n if n else None))


def _package_lesson(folder):
    from .annotations import annotate_gate_or_exit
    from .package import PackageError, build_lesson
    from .tests_workflow import tests_state
    from .tests_rules import check_tests
    annotations=annotate_gate_or_exit(folder)
    transcript=read_transcript(folder)
    if transcript is None or tests_state(folder,transcript)!='ok':
        raise PackageError('Chưa có bài test hợp lệ cho audio hiện tại.')
    tests=json.loads((folder/'tests.json').read_text(encoding='utf-8'))
    brief, script, cefr, speakers = _lesson_context(folder, transcript)
    issues=check_tests(tests,transcript,annotations,cefr,list(brief.focus),speakers=[s['name'] for s in speakers])
    return build_lesson(folder,brief,script,transcript,annotations,tests,issues)


@app.command(name='package')
def package_command(slug: str,root: RootOption = None,json_mode: Annotated[bool,typer.Option('--json')] = False,no_write: bool = False):
    from .package import PackageError
    folder=_json_folder(slug,root) if json_mode else _lesson_dir(slug,root)
    _unlocked(folder,json_mode)
    try:
        lesson=_package_lesson(folder)
        if not no_write:
            (folder/'.pipeline/package').mkdir(parents=True,exist_ok=True)
            write_json_atomic(folder/'.pipeline/package/lesson.json',lesson)
    except (PackageError,OSError,ValueError,AudioError) as error:
        issues=error.issues if isinstance(error,PackageError) else [str(error)]
        if json_mode:_emit(dict(ok=False,error=str(error),issues=[dict(message=i) for i in issues]),1)
        _fail(str(error),1)
    except typer.Exit as error:
        if json_mode:_emit(dict(ok=False,error='Chú thích hoặc audio chưa được duyệt.',issues=[dict(message='Duyệt audio và chú thích trước khi đóng gói.')]),1)
        raise error
    if json_mode:_emit(dict(ok=True,lesson=lesson))
    typer.echo(f'ĐẠT  {slug}: {len(lesson["segments"])} câu, gói đạt JSON Schema.')


@app.command()
def publish(slug: str,root: RootOption = None,draft: bool = False):
    import shutil
    import subprocess
    from .package import PackageError
    if not draft:_fail('Chỉ hỗ trợ --draft; xuất bản trong trang quản trị.')
    node=shutil.which('node')
    if not node:_fail('Không chạy được node: kiểm tra Node.js đã cài và có trong PATH.')
    folder=_lesson_dir(slug,root);_unlocked(folder)
    try:
        lesson=_package_lesson(folder)
        target=folder/'.pipeline/package/lesson.json'
        target.parent.mkdir(parents=True,exist_ok=True)
        write_json_atomic(target,lesson)
        result=subprocess.run([node,'--env-file-if-exists=.env.local','db/scripts/lesson-publish.mjs',str(target),str(folder/'audio/audio.m4a')],cwd=REPO_ROOT,check=False)
    except (PackageError,OSError,ValueError,AudioError) as error:
        _fail(str(error),1)
    raise typer.Exit(result.returncode)
