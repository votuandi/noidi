from dataclasses import replace

import pytest

from noidi_pipeline.lesson.brief import Brief, Speaker, load_yaml_data
from noidi_pipeline.lesson.prompts import build_prompt


@pytest.mark.parametrize("level", ["A2", "B1", "B2"])
@pytest.mark.parametrize("count", [1, 2])
def test_combinations(level, count):
    brief = Brief("sample", "daily-update", "Cập nhật", "A fictional daily update.", level,
                  tuple(Speaker(x, x, "en-US") for x in "AB"[:count]), ("final-s",))
    system, user = build_prompt(brief)
    assert f"# Level: {level}" in system
    assert system.count("# Level:") == 1
    assert f"# Form: {brief.form}" in system
    assert load_yaml_data("focus.yaml")["final-s"] in system
    assert "$" not in system + user
    if level == "B1":
        assert "140–280" in system
        assert "135–270" in build_prompt(replace(brief, wpm=135))[0]
