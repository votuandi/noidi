"""Ghép các template prompt có phiên bản."""

import json
from dataclasses import asdict
from pathlib import Path
from string import Template
from typing import TYPE_CHECKING

from .brief import Brief, load_yaml_data

if TYPE_CHECKING:
    from .checks import Issue

PROMPT_VERSION = 1
PROMPTS_DIR = Path(__file__).parent / "prompts"


def _template(name: str, **values) -> str:
    return Template((PROMPTS_DIR / f"{name}.md").read_text(encoding="utf-8")).substitute(values).strip()


def build_prompt(brief: Brief) -> tuple[str, str]:
    level = load_yaml_data("thresholds.yaml")["levels"][brief.cefr]
    wpm = brief.wpm or round(sum(level["wpm"]) / 2)
    maximum = level["max_sentence_words"]
    common = _template("common", focus_descriptions="\n".join(
        f"- {point}: {load_yaml_data('focus.yaml')[point]}" for point in brief.focus),
        target_words_min=round(level["duration_s"][0] * wpm / 60),
        target_words_max=round(level["duration_s"][1] * wpm / 60), target_wpm=wpm,
        max_sentence_rule=f"Use at most {maximum} words per sentence." if maximum else "Sentence length is unrestricted; keep it natural.")
    system = "\n\n".join((common, _template(brief.cefr.lower()), _template(brief.form)))
    user = json.dumps({"title": brief.title, "topic": brief.topic, "situation": brief.situation,
                       "speakers": [asdict(s) for s in brief.speakers], "focus": brief.focus,
                       "notes": brief.notes}, ensure_ascii=False, indent=2)
    return system, user


def build_revision_prompt(brief: Brief, previous: dict, issues: list["Issue"]) -> tuple[str, str]:
    system, user = build_prompt(brief)
    return system, _template("revise", brief=user, previous=json.dumps(previous, ensure_ascii=False, indent=2),
                             issues="\n".join(f"- [{issue.code}] {issue.message}" for issue in issues))
