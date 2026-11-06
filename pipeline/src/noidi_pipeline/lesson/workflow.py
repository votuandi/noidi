"""Vòng sinh/sửa và các artifact để người duyệt đọc."""

import json
import os
import tempfile
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

from .brief import Brief
from .checks import CheckReport, check_script
from .providers import LLM_KEYS, GenerationError, ScriptGenerator
from .prompts import PROMPT_VERSION, build_prompt, build_revision_prompt


@dataclass
class GenerationResult:
    script: dict
    report: CheckReport
    revisions: int
    usage: dict
    revision_errors: list[str]


def generate_script(brief: Brief, generator: ScriptGenerator, *, max_revisions: int = 2,
                    now: Callable[[], datetime] = lambda: datetime.now(timezone.utc)) -> GenerationResult:
    usage = {"input_tokens": 0, "output_tokens": 0}
    revision_errors = []
    best_script = None
    best_report = None
    revisions = 0
    created_at = now().astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    for i in range(min(2, max(0, max_revisions)) + 1):
        if i == 0:
            system, user = build_prompt(brief)
        else:
            revisions = i
            previous = {key: best_script[key] for key in LLM_KEYS if key in best_script}
            system, user = build_revision_prompt(brief, previous, best_report.issues)
        try:
            data, tokens = generator.complete(system, user)
        except GenerationError as error:
            if i == 0:
                raise
            revision_errors.append(str(error))
            break
        for key in usage:
            usage[key] += tokens.get(key, 0)
        script = {"id": brief.slug, "cefr": brief.cefr, "form": brief.form,
                  "speakers": [{k: v for k, v in asdict(s).items() if v is not None} for s in brief.speakers],
                  **{key: data[key] for key in LLM_KEYS if key in data},
                  "generator": {"model": generator.model, "promptVersion": PROMPT_VERSION,
                                "createdAt": created_at, "revisions": i}, "status": "draft"}
        report = check_script(script, brief)
        if best_report is None or report.score <= best_report.score:
            best_script, best_report = script, report
        if not report.issues:
            break
    return GenerationResult(best_script, best_report, revisions, usage, revision_errors)


def write_text_atomic(path: Path, text: str) -> None:
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", newline="\n", dir=path.parent,
                                         prefix=f".{path.name}.", suffix=".tmp", delete=False) as stream:
            temporary = Path(stream.name)
            stream.write(text)
        os.replace(temporary, path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def write_json_atomic(path: Path, data: dict) -> None:
    write_text_atomic(path, json.dumps(data, ensure_ascii=False, indent=2) + "\n")


def _items(value) -> list:
    return value if isinstance(value, list) else []


def render_markdown(script: dict, brief: Brief, report: CheckReport, state: str) -> str:
    output = [f"# Kịch bản · {brief.slug} · {brief.title}", "",
              f"Trình độ {brief.cefr} · {'hội thoại' if brief.form == 'dialogue' else 'độc thoại'} · Trạng thái: {state}",
              "", "## Lời thoại", ""]
    names = {s.id: s.name for s in brief.speakers}
    focus = {}
    for point in _items(script.get("focus")):
        if isinstance(point, dict):
            for line_id in _items(point.get("lineIds")):
                if isinstance(line_id, str):
                    focus.setdefault(line_id, []).append(str(point.get("point", "")))
    for line in _items(script.get("lines")):
        if not isinstance(line, dict):
            continue
        line_id, speaker = str(line.get("id", "?")), str(line.get("speaker", "?"))
        suffix = f" _(trọng tâm: {', '.join(focus[line_id])})_" if line_id in focus else ""
        output.extend([f"**{line_id} · {speaker} ({names.get(speaker, '?')}):** {line.get('text', '')}{suffix}", ""])
    output.extend(["## Từ vựng mục tiêu", ""])
    for item in _items(script.get("vocab")):
        if isinstance(item, dict):
            output.append(f"- {item.get('term', '?')} — {item.get('lineId', '?')}")
    output.extend(["", "## Ý chính", ""])
    output.extend(f"{i}. {point}" for i, point in enumerate(_items(script.get("keyPoints")), 1))
    output.extend(["", "## Báo cáo kiểm tra", "", "| Số liệu | Giá trị |", "| --- | --- |"])
    labels = {"word_count": "Số từ", "target_wpm": "Tốc độ (từ/phút)", "estimated_duration_ms": "Thời lượng dự kiến (ms)",
              "longest_sentence_words": "Câu dài nhất (từ)", "rare_ratio": "Tỷ lệ từ hiếm", "rare_words": "Từ hiếm",
              "contractions": "Viết tắt/giảm âm", "fillers": "Từ đệm", "clarifications": "Câu hỏi lại"}
    for key, value in report.metrics.items():
        output.append(f"| {labels.get(key, key)} | {value} |")
    output.append("")
    if report.issues:
        output.extend(f"- {'Lỗi' if issue.level == 'error' else 'Cảnh báo'} [{issue.code}]: {issue.message}" for issue in report.issues)
    else:
        output.append("Đạt kiểm tra.")
    return "\n".join(output) + "\n"
