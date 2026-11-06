import json
from datetime import datetime, timezone

import pytest
from typer.testing import CliRunner

from lesson_fakes import FakeGenerator
from test_lesson_checks import fixture
from test_lesson_workflow import payload
from noidi_pipeline.cli import app as parent_app
from noidi_pipeline.lesson import cli
from noidi_pipeline.lesson.approval import approve
from noidi_pipeline.lesson.generator import GenerationError
from noidi_pipeline.lesson.workflow import write_json_atomic

runner = CliRunner()


@pytest.fixture(autouse=True)
def no_real_env_or_api(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-only")
    monkeypatch.setenv("OPENAI_API_KEY", "test-only")
    monkeypatch.setattr(cli, "load_env_local", lambda path: None)
    def forbidden(*_args):
        pytest.fail("Test không được tạo client Claude thật")
    monkeypatch.setattr(cli, "make_generator", forbidden)


def invoke(command, root, *args):
    return runner.invoke(cli.app, [command, "b1-dialogue", "--root", str(root), *args])


def test_new(tmp_path):
    root = tmp_path / "new-root"
    result = invoke("new", root)
    assert result.exit_code == 0, result.output
    assert (root / "b1-dialogue/brief.yaml").is_file()
    assert "Điền brief.yaml rồi chạy: lesson script b1-dialogue" in result.stdout
    original = (root / "b1-dialogue/brief.yaml").read_bytes()
    result = invoke("new", root)
    assert result.exit_code == 2
    assert result.stderr
    assert (root / "b1-dialogue/brief.yaml").read_bytes() == original
    for slug in ("Bad_slug", "../escape", "a" * 81):
        assert runner.invoke(cli.app, ["new", slug, "--root", str(root)]).exit_code == 2


def test_script_and_force(tmp_path, monkeypatch):
    _, script = fixture(tmp_path)
    monkeypatch.setattr(cli, "make_generator", lambda *_args: FakeGenerator([payload(script)]))
    result = invoke("script", tmp_path)
    assert result.exit_code == 0, result.output
    assert "Thời gian:" in result.stdout
    assert "Token: vào 10 · ra 20" in result.stdout
    target = tmp_path / "b1-dialogue/script.json"
    assert target.is_file()
    assert target.with_suffix(".md").is_file()
    original = target.read_bytes()
    result = invoke("script", tmp_path)
    assert result.exit_code == 2
    assert "nháp" in result.stderr
    assert target.read_bytes() == original
    assert invoke("approve", tmp_path, "--by", "Reviewer").exit_code == 0
    original = target.read_bytes()
    result = invoke("script", tmp_path)
    assert result.exit_code == 2
    assert "đã duyệt" in result.stderr
    assert target.read_bytes() == original
    assert invoke("script", tmp_path, "--force").exit_code == 0
    assert json.loads(target.read_text(encoding="utf-8"))["status"] == "draft"


def test_generation_error(tmp_path, monkeypatch):
    _, script = fixture(tmp_path)
    monkeypatch.setattr(cli, "make_generator", lambda *_args: FakeGenerator([GenerationError("Model từ chối")]))
    result = invoke("script", tmp_path)
    assert result.exit_code == 2
    assert "Model từ chối" in result.stderr
    assert not (tmp_path / "b1-dialogue/script.json").exists()
    target = tmp_path / "b1-dialogue/script.json"
    write_json_atomic(target, script)
    original = target.read_bytes()
    assert invoke("script", tmp_path, "--force").exit_code == 2
    assert target.read_bytes() == original


@pytest.mark.parametrize("command", ["script", "check", "approve"])
def test_missing_root(tmp_path, command):
    root = tmp_path / "does-not-exist"
    args = ("--by", "Reviewer") if command == "approve" else ()
    result = invoke(command, root, *args)
    assert result.exit_code == 2
    assert result.stderr
    assert not root.exists()


def test_check_modified(tmp_path):
    _, script = fixture(tmp_path)
    script = approve(script, "Reviewer", None, datetime.now(timezone.utc))
    target = tmp_path / "b1-dialogue/script.json"
    write_json_atomic(target, script)
    assert "đã duyệt bởi Reviewer" in invoke("check", tmp_path).stdout
    script["lines"][0]["text"] += " Thanks."
    write_json_atomic(target, script)
    original = target.read_bytes()
    result = invoke("check", tmp_path)
    assert result.exit_code == 0, result.output
    assert "đã sửa sau khi duyệt" in result.stdout
    assert "đã sửa sau khi duyệt" in target.with_suffix(".md").read_text(encoding="utf-8")
    assert target.read_bytes() == original


def test_warnings_and_errors(tmp_path):
    _, script = fixture(tmp_path)
    script["lines"][0]["text"] += " " + " ".join(["work"] * 20) + "."
    target = tmp_path / "b1-dialogue/script.json"
    write_json_atomic(target, script)
    original = target.read_bytes()
    for args in ((), ("--accept-warnings", ""), ("--accept-warnings", "  ")):
        result = invoke("approve", tmp_path, "--by", "Reviewer", *args)
        assert result.exit_code == 1
        assert 'duyệt bằng --accept-warnings "<lý do>"' in result.stderr
        assert target.read_bytes() == original
    result = invoke("approve", tmp_path, "--by", "Reviewer", "--accept-warnings", "Câu dài có chủ ý")
    assert result.exit_code == 0, result.output
    assert json.loads(target.read_text(encoding="utf-8"))["approval"]["acceptedWarnings"] == "Câu dài có chủ ý"
    script["focus"][0]["point"] = "final-ed"
    write_json_atomic(target, script)
    assert invoke("approve", tmp_path, "--by", "Reviewer", "--accept-warnings", "Chấp nhận").exit_code == 1
    assert invoke("approve", tmp_path, "--by", " ").exit_code == 2


@pytest.mark.parametrize("case", ["missing-brief", "bad-brief", "missing-script", "bad-json"])
def test_bad_inputs(tmp_path, case):
    fixture(tmp_path)
    folder = tmp_path / "b1-dialogue"
    if case == "missing-brief": (folder / "brief.yaml").unlink()
    if case == "bad-brief": (folder / "brief.yaml").write_text("[:", encoding="utf-8")
    if case == "bad-json": (folder / "script.json").write_text("{", encoding="utf-8")
    result = invoke("check", tmp_path)
    assert result.exit_code == 2
    assert result.stderr


def test_script_errors_and_warnings(tmp_path, monkeypatch):
    _, script = fixture(tmp_path)
    bad = payload(script)
    bad["focus"][0]["point"] = "final-ed"
    monkeypatch.setattr(cli, "make_generator", lambda *_args: FakeGenerator([bad, bad, bad]))
    result = invoke("script", tmp_path)
    assert result.exit_code == 1
    assert "[focus-mismatch]" in result.stderr
    assert (tmp_path / "b1-dialogue/script.md").exists()
    warning = payload(script)
    warning["lines"][0]["text"] += " " + " ".join(["work"] * 20) + "."
    monkeypatch.setattr(cli, "make_generator", lambda *_args: FakeGenerator([warning, warning, warning]))
    assert invoke("script", tmp_path, "--force").exit_code == 0


def test_missing_key_and_env_loading(tmp_path, monkeypatch):
    fixture(tmp_path)
    calls = []
    monkeypatch.setattr(cli, "load_env_local", lambda path: calls.append(path))
    monkeypatch.setattr(cli, "make_generator", cli.__dict__["generator_from_env"])
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    result = invoke("script", tmp_path)
    assert result.exit_code == 2
    assert "Thiếu ANTHROPIC_API_KEY" in result.stderr
    assert not (tmp_path / "b1-dialogue/script.json").exists()
    assert calls == [cli.ENV_LOCAL_PATH]
    assert cli.ENV_LOCAL_PATH != cli.REPO_ROOT / ".env.local"  # conftest chặn file thật


def test_help():
    result = runner.invoke(parent_app, ["lesson", "--help"])
    assert result.exit_code == 0
    for command in ("new", "script", "check", "approve"):
        assert command in result.stdout


def test_cli_prints_vietnamese_on_cp1252_pipe():
    """npm run trên Windows pipe stdout bằng cp1252; CLI phải ép UTF-8 thay vì sập."""
    import io
    import sys

    from noidi_pipeline.env import ensure_utf8_output

    original = sys.stdout
    buffer = io.BytesIO()
    wrapper = io.TextIOWrapper(buffer, encoding="cp1252")
    sys.stdout = wrapper
    try:
        ensure_utf8_output()
        print("Đã tạo brief.yaml")
        wrapper.flush()
        written = buffer.getvalue()
    finally:
        sys.stdout = original
    assert "Đã tạo".encode("utf-8") in written


def test_script_passes_provider_and_model_flags(tmp_path, monkeypatch):
    _, script = fixture(tmp_path)
    seen = []

    def fake(provider, model, effort):
        seen.append((provider, model, effort))
        return FakeGenerator([payload(script)])

    monkeypatch.setattr(cli, "make_generator", fake)
    result = invoke("script", tmp_path, "--provider", "openai", "--model", "gpt-5.5")
    assert result.exit_code == 0, result.output
    assert seen == [("openai", "gpt-5.5", None)]


def test_cli_import_is_light():
    import subprocess
    import sys
    result = subprocess.run([sys.executable, "-c", "import sys, noidi_pipeline.lesson.cli; print('anthropic' in sys.modules or 'openai' in sys.modules or 'google.genai' in sys.modules)"], capture_output=True, text=True, check=True)
    assert result.stdout.strip() == "False"


def test_json_options(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "AIza-SECRET")
    result = runner.invoke(cli.app, ["options", "--json"])
    assert result.exit_code == 0
    assert "SECRET" not in result.stdout
    data = json.loads(result.stdout)
    assert next(p for p in data["providers"] if p["name"] == "gemini")["hasKey"]


def test_json_save_check_and_lock(tmp_path):
    from noidi_pipeline.lesson.runs import script_run
    _, script = fixture(tmp_path)
    script = approve(script, "Reviewer", None, datetime.now(timezone.utc))
    target = tmp_path / "b1-dialogue/script.json"
    write_json_atomic(target, script)
    result = invoke("check", tmp_path, "--json", "--no-write")
    assert json.loads(result.stdout)["state"] == "approved"
    assert not target.with_suffix(".md").exists()
    edits = {k: script[k] for k in ("lines", "vocab", "keyPoints")}
    result = runner.invoke(cli.app, ["save", "b1-dialogue", "--root", str(tmp_path), "--input", "-"], input=json.dumps(edits))
    assert json.loads(result.stdout)["state"] == "approved"
    edits["lines"][0]["text"] += " Thanks."
    result = runner.invoke(cli.app, ["save", "b1-dialogue", "--root", str(tmp_path)], input=json.dumps(edits))
    assert json.loads(result.stdout)["state"] == "draft"
    original = target.read_bytes()
    edits["lines"].append(edits["lines"][0])
    result = runner.invoke(cli.app, ["save", "b1-dialogue", "--root", str(tmp_path)], input=json.dumps(edits))
    assert not json.loads(result.stdout)["ok"] and target.read_bytes() == original
    with script_run(target.parent, provider="anthropic", model="fake", effort="medium", force=False):
        result = runner.invoke(cli.app, ["save", "b1-dialogue", "--root", str(tmp_path)], input=json.dumps(edits))
        assert "Bài đang chạy" in json.loads(result.stdout)["error"]


def test_json_brief_and_warning_approval(tmp_path):
    from test_lesson_briefs import valid_input
    result = runner.invoke(cli.app, ["brief", "fresh", "--root", str(tmp_path)], input=json.dumps(valid_input()))
    assert result.exit_code == 0 and json.loads(result.stdout)["slug"] == "fresh"
    result = runner.invoke(cli.app, ["brief", "missing", "--update", "--root", str(tmp_path)], input=json.dumps(valid_input()))
    assert result.exit_code == 2
    _, script = fixture(tmp_path)
    script["lines"][0]["text"] += " " + " ".join(["work"] * 20) + "."
    write_json_atomic(tmp_path / "b1-dialogue/script.json", script)
    result = invoke("approve", tmp_path, "--by", "Reviewer", "--json")
    assert result.exit_code == 1 and "nhập lý do" in json.loads(result.stdout)["error"]


def test_run_history_and_web_failure(tmp_path, monkeypatch):
    from noidi_pipeline.lesson.runs import read_lock, script_run
    _, script = fixture(tmp_path)
    monkeypatch.setattr(cli, "make_generator", lambda *_: FakeGenerator([payload(script)]))
    assert invoke("script", tmp_path).exit_code == 0
    folder = tmp_path / "b1-dialogue"
    rows = [json.loads(s) for s in (folder / ".pipeline/runs.jsonl").read_text(encoding="utf-8").splitlines()]
    assert rows[-1]["result"] == "ok" and rows[-1]["inputTokens"] == 10
    assert rows[-1]["errors"] == 0 and rows[-1]["warnings"] == 0
    # Tạo khóa web trước khi CLI nhận lượt (không chạy context cha cùng lúc).
    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    lock = dict(runId="test-web", kind="script", source="web", provider="anthropic", model="fake", effort="medium", force=True, startedAt=now, heartbeatAt=now)
    write_json_atomic(folder / ".pipeline/lock.json", lock)
    original = (folder / "script.json").read_bytes()
    monkeypatch.setattr(cli, "make_generator", lambda *_: FakeGenerator([GenerationError("Hết hạn mức Gemini …")]))
    result = invoke("script", tmp_path, "--force", "--run-id", "test-web")
    assert result.exit_code == 2 and read_lock(folder) is None
    assert (folder / "script.json").read_bytes() == original
    rows = [json.loads(s) for s in (folder / ".pipeline/runs.jsonl").read_text(encoding="utf-8").splitlines()]
    assert rows[-1]["result"] == "failed" and rows[-1]["retryable"]
