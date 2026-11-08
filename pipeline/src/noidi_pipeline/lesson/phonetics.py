"""Deterministic American IPA and connected-speech annotations."""

import re
from functools import lru_cache
from pathlib import Path
from typing import Literal

import cmudict
import yaml

_DATA = Path(__file__).parent / "data"
_TABLE = yaml.safe_load((_DATA / "arpabet_ipa.yaml").read_text(encoding="utf-8"))
_WEAK = yaml.safe_load((_DATA / "weak_forms.yaml").read_text(encoding="utf-8"))
_ONSETS = {tuple(onset.split()) for onset in _TABLE["onsets"]}
_ONSETS.update((c,) for c in _TABLE["consonants"] if c != "NG")
_VOWELS = frozenset("aeiouæɑɒɔəɛɜɝɚɪʊʌ")
_PUNCTUATION = re.compile(r'[,.;:!?…—–"()]')


def normalize(token: str) -> str:
    token = token.lower().replace("’", "'")
    while token and not token[0].isalnum():
        token = token[1:]
    while token and not token[-1].isalnum():
        token = token[:-1]
    return token


@lru_cache(maxsize=1)
def _dictionary():
    return cmudict.dict()


def arpabet_to_ipa(phones: list[str]) -> str:
    marks = {}
    previous_vowel = -1
    for i, phone in enumerate(phones):
        if not phone[-1:].isdigit():
            continue
        if phone[-1] in "12":
            if previous_vowel < 0:
                onset = 0
            else:
                onset = i
                for start in range(previous_vowel + 1, i):
                    if tuple(phones[start:i]) in _ONSETS:
                        onset = start
                        break
            marks[onset] = "ˈ" if phone[-1] == "1" else "ˌ"
        previous_vowel = i
    result = []
    for i, phone in enumerate(phones):
        base = phone.rstrip("012")
        sound = _TABLE["vowels"].get(phone, _TABLE["vowels"].get(base))
        if sound is None:
            sound = _TABLE["consonants"][base]
        result.append(marks.get(i, "") + sound)
    return "".join(result)


def lookup(token: str) -> tuple[str, Literal["cmudict", "compound", "missing"]]:
    word = normalize(token)
    phones = _dictionary().get(word)
    if phones:
        return arpabet_to_ipa(phones[0]), "cmudict"
    if "-" in word:
        parts = [lookup(part)[0] for part in word.split("-")]
        if all(parts):
            return parts[0] + "".join(p.replace("ˈ", "ˌ") for p in parts[1:]), "compound"
    if word.endswith("'s"):
        ipa, _ = lookup(word[:-2])
        if ipa:
            suffix = "ɪz" if ipa.endswith(tuple("szʃʒ")) else "s" if ipa.endswith(tuple("ptkfθ")) else "z"
            return ipa + suffix, "compound"
    return "", "missing"


def word_spans(text: str, words: list[str]) -> list[tuple[int, int]]:
    low, cursor, result = text.lower().replace("’", "'"), 0, []
    for word in words:
        needle = normalize(word)
        start = low.find(needle, cursor) if needle else -1
        if start < 0:
            raise ValueError(f"Không khớp từ “{word}” với câu.")
        cursor = start + len(needle)
        result.append((start, cursor))
    return result


def starts_with_vowel(ipa: str) -> bool:
    ipa = ipa.replace("ˈ", "").replace("ˌ", "")
    return bool(ipa) and ipa[0] in _VOWELS


def ends_with_consonant(ipa: str) -> bool:
    ipa = ipa.replace("ˈ", "").replace("ˌ", "").replace("ː", "")
    return bool(ipa) and ipa[-1] not in _VOWELS


def links(text, spans, i, ipa_i, ipa_next) -> bool:
    return (i + 1 < len(spans) and bool(text[spans[i][1]:spans[i + 1][0]])
            and text[spans[i][1]:spans[i + 1][0]].isspace()
            and ends_with_consonant(ipa_i) and starts_with_vowel(ipa_next))


def connected_words(text: str, words: list[dict]) -> list[dict]:
    """Apply weak forms and linking after dictionary or LLM pronunciation lookup."""
    spans = word_spans(text, [w["t"] for w in words])
    for i in range(len(words) - 1, -1, -1):
        word = words[i]
        word["weak"] = False
        word["linkNext"] = False
        if i + 1 == len(words):
            continue
        following = words[i + 1]["ipa"]
        weak = _WEAK.get(normalize(word["t"]))
        if word["ipa"] and weak and not _PUNCTUATION.search(text[spans[i][1]:spans[i + 1][0]]):
            word["weak"] = True
            word["ipa"] = weak.get("beforeVowel", weak["weak"]) if starts_with_vowel(following) else weak["weak"]
        word["linkNext"] = links(text, spans, i, word["ipa"], following)
    return words


def annotate_words(text: str, tokens: list[str]) -> list[dict]:
    words = []
    for token in tokens:
        ipa, source = lookup(token)
        words.append(dict(t=token, ipa=ipa, ipaSource=source, weak=False, linkNext=False, manual=[]))
    return connected_words(text, words)
