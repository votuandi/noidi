import json
from copy import deepcopy
from datetime import datetime, timezone

import pytest

from noidi_pipeline.lesson.annotations import (AnnotationError, annotation_issues, annotation_state,
    apply_annotation_edits, approve_annotations, base_annotations, locate_vocab, merge, transcript_hash, vocab_fields)


def fixture():
    transcript = {"lines": [{"id": "s1", "speaker": "A", "text": "The sign-up form is ready.",
        "words": [{"t": t, "s": i * 100, "e": i * 100 + 90}
                  for i, t in enumerate(["The", "sign-up", "form", "is", "ready"])]}]}
    ann, _ = base_annotations(transcript, {"vocab": [{"term": "sign-up form", "lineId": "s1"}]})
    ann["generator"] = dict(provider="fake", model="fake", effort="medium", createdAt="now", inputTokens=0, outputTokens=0)
    return transcript, ann


def edits(ann):
    return {"segments": [{"id": s["id"], "vi": s["vi"], "words": [dict(ipa=w["ipa"], weak=w["weak"],
        linkNext=w["linkNext"], confirmed=False) for w in s["words"]]} for s in ann["segments"]],
        "vocab": [{k: v[k] for k in ("term", "ipa", "vi", "segmentId")} for v in ann["vocab"]]}


def test_hash_and_vocab():
    transcript, ann = fixture()
    assert transcript_hash(transcript) == transcript_hash(dict(transcript, status="approved"))
    assert locate_vocab("sign-up form", transcript["lines"][0]["words"]) == (1, 2)
    assert ann["vocab"][0]["startMs"] == 100
    assert ann["vocab"][0]["endMs"] == 290
    absent = vocab_fields(dict(term="absent", vi="vắng", segmentId="s1"), transcript["lines"][0])
    assert absent["startMs"] is None
    ann["vocab"] = [absent]
    assert "vocab-not-found" in {i["code"] for i in annotation_issues(ann)}


def test_merge_manual():
    _, ann = fixture()
    old = deepcopy(ann)
    old["segments"][0].update(vi="Bản dịch tay", viManual=True)
    old["segments"][0]["words"][0].update(ipa="custom", ipaSource="manual", manual=["ipa"])
    assert merge(ann, old, False)["segments"][0]["vi"] == "Bản dịch tay"
    assert merge(ann, old, True)["segments"][0]["vi"] == ""
    ann["segments"][0]["words"][0]["t"] = "Changed"
    assert merge(ann, old, False)["segments"][0]["words"][0]["ipa"] != "custom"


@pytest.mark.parametrize("bad", ["count", "ipa", "control", "vocab", "id"])
def test_bad_edits(bad):
    transcript, ann = fixture()
    change = edits(ann)
    if bad == "count":
        change["segments"] = []
    elif bad == "ipa":
        change["segments"][0]["words"][0]["ipa"] = "x" * 81
    elif bad == "control":
        change["segments"][0]["vi"] = "bad\x07"
    elif bad == "vocab":
        change["vocab"] *= 11
    else:
        change["vocab"][0]["segmentId"] = "s999"
    with pytest.raises(AnnotationError):
        apply_annotation_edits(ann, transcript, change)


def test_edits_and_approval(tmp_path):
    transcript, ann = fixture()
    change = edits(ann)
    change["segments"][0]["vi"] = "  Bản dịch  "
    updated = apply_annotation_edits(ann, transcript, change)
    assert updated["segments"][0]["viManual"]
    assert updated["segments"][0]["vi"] == "Bản dịch"
    path = tmp_path / "annotations.json"
    path.write_text(json.dumps(updated))
    assert annotation_state(tmp_path, transcript) == "draft"
    with pytest.raises(AnnotationError):
        approve_annotations(tmp_path, transcript, "reviewer", datetime.now(timezone.utc))
    changed = deepcopy(transcript)
    changed["lines"][0]["text"] += "!"
    assert annotation_state(tmp_path, changed) == "stale"


def test_generation_and_fake(monkeypatch):
    from noidi_pipeline.lesson.annotate_workflow import generate_annotations
    from noidi_pipeline.lesson.generator import FakeLLMGenerator
    from noidi_pipeline.lesson.providers import GenerationError, options_payload, resolve_provider
    from lesson_fakes import FakeGenerator
    transcript, _ = fixture()
    script = dict(cefr="B1", vocab=[dict(term="sign-up form", lineId="s1")])
    monkeypatch.delenv("NOIDI_LLM_FAKE", raising=False)
    assert "fake" not in [p["name"] for p in options_payload({})["providers"]]
    with pytest.raises(GenerationError):
        resolve_provider("fake")
    monkeypatch.setenv("NOIDI_LLM_FAKE", "1")
    assert next(p for p in options_payload({})["providers"] if p["name"] == "fake")["hasKey"]
    assert resolve_provider("fake")[0] == "fake"
    kwargs = dict(previous=None, overwrite_manual=False, meta=dict(provider="fake", model="fake", effort="medium"), now=datetime.now(timezone.utc))
    ann, _ = generate_annotations(transcript, script, FakeLLMGenerator(), **kwargs)
    assert ann["segments"][0]["vi"] == "Bản dịch s1"
    with pytest.raises(GenerationError, match="bản dịch câu"):
        generate_annotations(transcript, script, FakeGenerator([dict(translations=[], vocab=[], ipa=[])]), **kwargs)
    with pytest.raises(GenerationError, match="nghĩa từ vựng"):
        generate_annotations(transcript, script, FakeGenerator([dict(translations=[dict(id="s1", vi="Dịch")], vocab=[], ipa=[])]), **kwargs)


def test_web_hash_fixture():
    assert transcript_hash({"lines": [{"id": "s1", "text": "Hi", "words": [{"t": "Hi", "s": 0, "e": 90}]}]}) == "f2370731b291920a3ddccb7fb1424119c0857a69ec419cda38f1fd6a738ff705"


@pytest.mark.parametrize("change", ["word", "line", "remove-line"])
def test_changed_transcript_structure_is_stale(tmp_path, change):
    transcript, ann = fixture()
    changed = deepcopy(transcript)
    if change == "word":
        changed["lines"][0]["text"] += " Today."
        changed["lines"][0]["words"].append(dict(t="Today", s=500, e=590))
    elif change == "line":
        changed["lines"].append(dict(changed["lines"][0], id="s2"))
    else:
        changed["lines"] = []
    path = tmp_path / "annotations.json"
    path.write_text(json.dumps(ann))
    assert annotation_state(tmp_path, changed) == "stale"
    ann["transcriptSha256"] = transcript_hash(changed)
    path.write_text(json.dumps(ann))
    assert annotation_state(tmp_path, changed) == "invalid"


@pytest.mark.parametrize("field,value", [("ipa", 42), ("manual", ["unknown"]), ("weak", "yes")])
def test_malformed_annotation_stays_invalid_after_transcript_changes(tmp_path, field, value):
    transcript, ann = fixture()
    transcript["lines"] = []
    ann["segments"][0]["words"][0][field] = value
    (tmp_path / "annotations.json").write_text(json.dumps(ann))
    assert annotation_state(tmp_path, transcript) == "invalid"
