from pathlib import Path

import pytest
import yaml

from noidi_pipeline.lesson.brief import BriefError, load_brief

FIXTURES = Path(__file__).parent / "fixtures/lesson"


def test_forms(tmp_path):
    tmp_path = tmp_path / "valid"
    tmp_path.mkdir()
    for name, form in (("brief-b1-dialogue.yaml", "dialogue"), ("brief-a2-monologue.yaml", "monologue")):
        (tmp_path / "brief.yaml").write_text((FIXTURES / name).read_text(encoding="utf-8"), encoding="utf-8")
        assert load_brief(tmp_path).form == form


@pytest.mark.parametrize("case", ["missing", "yaml", "schema", "duplicate", "focus", "slug"])
def test_invalid(case, tmp_path):
    lesson_dir = tmp_path / ("Bad_slug" if case == "slug" else "valid")
    lesson_dir.mkdir()
    data = yaml.safe_load((FIXTURES / "brief-b1-dialogue.yaml").read_text(encoding="utf-8"))
    if case == "schema":
        data["situation"] = "x"
        data["cefr"] = "C2"
    if case == "duplicate":
        data["speakers"][1]["id"] = "A"
    if case == "focus":
        data["focus"] = ["unknown"]
    if case != "missing":
        (lesson_dir / "brief.yaml").write_text("[:" if case == "yaml" else yaml.safe_dump(data), encoding="utf-8")
    with pytest.raises(BriefError) as exc:
        load_brief(lesson_dir)
    assert exc.value.errors
    if case == "schema":
        assert len(exc.value.errors) == 2
    if case == "focus":
        assert "final-s" in str(exc.value)
