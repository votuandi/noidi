import json
from copy import deepcopy
from dataclasses import replace
from pathlib import Path

import pytest

from noidi_pipeline.lesson.brief import load_brief
from noidi_pipeline.lesson.checks import check_script, tokenize

FIXTURES = Path(__file__).parent / "fixtures/lesson"


def fixture(tmp_path, level="b1", form="dialogue"):
    folder = tmp_path / f"{level}-{form}"
    folder.mkdir(exist_ok=True)
    (folder / "brief.yaml").write_text((FIXTURES / f"brief-{level}-{form}.yaml").read_text(encoding="utf-8"), encoding="utf-8")
    return load_brief(folder), json.loads((FIXTURES / f"script-{level}-{form}.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("level,form", [("b1", "dialogue"), ("a2", "monologue")])
def test_clean(tmp_path, level, form):
    brief, script = fixture(tmp_path, level, form)
    report = check_script(script, brief)
    assert report.issues == []
    assert set(report.metrics) == {"word_count", "target_wpm", "estimated_duration_ms", "longest_sentence_words", "rare_ratio", "rare_words", "contractions", "fillers", "clarifications"}


@pytest.mark.parametrize("code", ["schema", "id-mismatch", "cefr-mismatch", "speakers-mismatch", "form-mismatch", "line-id-order", "ref-speaker", "ref-line", "vocab-not-in-line", "focus-mismatch", "focus-lines-count", "wpm", "duration", "sentence-length", "rare-words", "speaker-silent", "natural-contractions", "natural-fillers", "natural-clarifications"])
def test_issues(tmp_path, code):
    brief, script = fixture(tmp_path)
    script = deepcopy(script)
    if code == "schema": del script["lines"]
    elif code == "id-mismatch": script["id"] = "other-lesson"
    elif code == "cefr-mismatch": script["cefr"] = "B2"
    elif code == "speakers-mismatch": script["speakers"][0]["name"] = "Other"
    elif code == "form-mismatch": script["form"] = "monologue"
    elif code == "line-id-order": script["lines"][-1]["id"] = "s20"
    elif code == "ref-speaker": script["lines"][0]["speaker"] = "C"
    elif code == "ref-line": script["vocab"][0]["lineId"] = "s99"
    elif code == "vocab-not-in-line": script["vocab"][0]["term"] = "absent"
    elif code == "focus-mismatch": script["focus"][0]["point"] = "final-ed"
    elif code == "focus-lines-count":
        for item in script["focus"]: item["lineIds"] = ["s1"]
    elif code == "wpm": brief = replace(brief, wpm=180)
    elif code == "duration":
        for line in script["lines"]: line["text"] = "A short update."
    elif code == "sentence-length": script["lines"][0]["text"] += " " + " ".join(["work"] * 19) + "."
    elif code == "rare-words": script["lines"][0]["text"] += " " + " ".join(["zyzzyva"] * 25) + "."
    elif code == "speaker-silent":
        for line in script["lines"]: line["speaker"] = "A"
    elif code == "natural-contractions":
        for line in script["lines"]:
            for old, new in (("I'm", "I am"), ("gonna", "going to"), ("That's", "That is"), ("I'll", "I will"), ("let's", "let us")):
                line["text"] = line["text"].replace(old, new)
    elif code == "natural-fillers":
        for line in script["lines"]:
            for term in ("Um, ", "You know, ", "I mean, "): line["text"] = line["text"].replace(term, "")
    elif code == "natural-clarifications": script["lines"][2]["text"] = script["lines"][2]["text"].replace("?", ".")
    report = check_script(script, brief)
    assert code in {i.code for i in report.issues}
    if code == "schema": assert {i.code for i in report.issues} == {"schema"}


@pytest.mark.parametrize("text,words", [("I'm", ["I'm"]), ("I’m", ["I'm"]), ("follow-up", ["follow", "up"]), ("Q3 3", ["Q3", "3"])])
def test_tokenize(text, words):
    assert [t.text for t in tokenize(text)] == words
    assert tokenize(text)[0].sentence_start
    assert [t.sentence_start for t in tokenize("One two. Three!")] == [True, False, True]


def test_word_metrics(tmp_path):
    brief, script = fixture(tmp_path)
    script["lines"][0]["text"] += " I'm gonna ask Priya about QA for Q3 3 and follow-up."
    script["vocab"][0] = {"term": "zyzzyva", "lineId": "s1"}
    script["lines"][0]["text"] += " zyzzyva."
    metrics = check_script(script, brief).metrics
    assert not set(["gonna", "priya", "qa", "q3", "3", "zyzzyva"]) & set(metrics["rare_words"])
    assert metrics["contractions"] >= 2


def test_level_exceptions(tmp_path):
    brief, script = fixture(tmp_path, "a2", "monologue")
    script["lines"][0]["text"] = " ".join(["work"] * 13) + "."
    codes = {i.code for i in check_script(script, brief).issues}
    assert "sentence-length" in codes
    assert not any(c.startswith("natural-") for c in codes)
    brief = replace(brief, cefr="B2")
    script["cefr"] = "B2"
    script["lines"][0]["text"] = " ".join(["work"] * 30) + "."
    assert "sentence-length" not in {i.code for i in check_script(script, brief).issues}
    brief = replace(brief, cefr="B1")
    script["cefr"] = "B1"
    assert "natural-clarifications" not in {i.code for i in check_script(script, brief).issues}


def test_vocab_boundaries_and_focus_ref(tmp_path):
    brief, script = fixture(tmp_path)
    script["vocab"][0] = {"term": "I’M", "lineId": "s1"}
    assert "vocab-not-in-line" not in {i.code for i in check_script(script, brief).issues}
    script["vocab"][0]["term"] = "read"
    assert "vocab-not-in-line" in {i.code for i in check_script(script, brief).issues}
    script["focus"][0]["lineIds"].append("s99")
    assert "ref-line" in {i.code for i in check_script(script, brief).issues}
