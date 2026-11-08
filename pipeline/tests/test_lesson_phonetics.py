import pytest

from noidi_pipeline.lesson.phonetics import annotate_words, lookup, normalize, word_spans


@pytest.mark.parametrize("word,ipa", [("yesterday", "ˈjestərˌdeɪ"), ("mandatory", "ˈmændəˌtɔri"),
                                      ("take", "ˈteɪk"), ("a", "ə"), ("sign-up", "ˈsaɪnˌʌp")])
def test_pronunciation(word, ipa):
    assert lookup(word)[0] == ipa


def test_lookup_sources():
    assert lookup("sign-up")[1] == "compound"
    assert lookup("Priya's") == ("", "missing")
    assert lookup("9") == ("", "missing")
    assert lookup("I'm")[1] == "cmudict"
    assert normalize("(I’m!)") == "i'm"


@pytest.mark.parametrize("text,linked", [("talk about", True), ("talk, about", False)])
def test_linking(text, linked):
    assert annotate_words(text, ["talk", "about"])[0]["linkNext"] is linked


def test_weak_forms():
    assert annotate_words("to work", ["to", "work"])[0]["ipa"] == "tə"
    assert annotate_words("to an", ["to", "an"])[0]["ipa"] == "tu"
    assert not annotate_words("for?", ["for"])[0]["weak"]
    assert not annotate_words("for, me", ["for", "me"])[0]["weak"]
    assert not annotate_words("have it", ["have", "it"])[0]["weak"]
    with pytest.raises(ValueError):
        word_spans("hello", ["missing"])
