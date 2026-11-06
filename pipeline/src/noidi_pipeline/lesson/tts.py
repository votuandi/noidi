"""Hợp đồng TTS, danh mục giọng và cấu hình nhà cung cấp."""

import os
from dataclasses import dataclass
from typing import Protocol

from .brief import load_yaml_data


@dataclass(frozen=True)
class Boundary:
    text: str
    start: int
    end: int


@dataclass(frozen=True)
class Clip:
    pcm: bytes
    sample_rate: int
    words: list[Boundary]


class TtsError(Exception):
    def __init__(self, message: str, retryable: bool):
        super().__init__(message)
        self.retryable = retryable


class TtsProvider(Protocol):
    name: str

    def synthesize(self, text: str, voice: str, rate_pct: int) -> Clip: ...


@dataclass(frozen=True)
class TtsInfo:
    label: str
    key_envs: tuple[str, ...]


TTS_PROVIDERS = {
    "azure": TtsInfo("Azure Speech", ("AZURE_SPEECH_KEY", "AZURE_SPEECH_REGION")),
    "fake": TtsInfo("Giả lập (test)", ()),
}


def fake_enabled() -> bool:
    return os.environ.get("NOIDI_TTS_FAKE") == "1"


def available_providers() -> list[str]:
    return ["azure", "fake"] if fake_enabled() else ["azure"]


def has_key(name: str) -> bool:
    return all(os.environ.get(key, "").strip() for key in TTS_PROVIDERS[name].key_envs)


def resolve_tts_provider(name: str | None) -> str:
    name = (name or os.environ.get("NOIDI_TTS_PROVIDER") or "azure").lower()
    if name not in available_providers():
        raise TtsError(f"Nhà cung cấp TTS không hợp lệ: {name}.", False)
    if not has_key(name):
        raise TtsError("Thiếu AZURE_SPEECH_KEY hoặc AZURE_SPEECH_REGION. Thêm vào .env.local ở gốc repo.", False)
    return name


def make_tts(name: str) -> TtsProvider:
    name = resolve_tts_provider(name)
    if name == "fake":
        from .tts_fake import FakeTts
        return FakeTts()
    from .tts_azure import AzureTts
    return AzureTts(os.environ["AZURE_SPEECH_KEY"], os.environ["AZURE_SPEECH_REGION"])


def voice_catalog() -> dict[str, list[dict]]:
    return load_yaml_data("voices.yaml")["azure"]


def voices_payload() -> dict:
    names = available_providers()
    default = os.environ.get("NOIDI_TTS_PROVIDER", "azure").lower()
    thresholds = load_yaml_data("thresholds.yaml")
    return {
        "ok": True,
        "defaultProvider": default if default in names else "azure",
        "providers": [{"name": n, "label": TTS_PROVIDERS[n].label, "hasKey": has_key(n)} for n in names],
        "voices": voice_catalog(),
        "defaults": {"turnPauseMs": thresholds["turn_pause_ms"], "ratePct": 0,
                     "pauseRange": thresholds["turn_pause_range_ms"], "rates": thresholds["tts_rates"]},
    }


def pick_voices(speakers: list[dict], requested: dict[str, str], previous: dict[str, str] | None = None) -> dict[str, str]:
    for speaker_id in requested:
        if not any(s["id"] == speaker_id for s in speakers):
            raise TtsError(f"Không có người nói {speaker_id} trong kịch bản.", False)
    catalog = voice_catalog()
    chosen: dict[str, str] = {}
    for speaker in speakers:
        accent, speaker_id = speaker["accent"], speaker["id"]
        options = catalog.get(accent, [])
        if not options:
            raise TtsError(f"Chưa có giọng cho vùng {accent}.", False)
        voice = requested.get(speaker_id) or (previous or {}).get(speaker_id)
        if not voice:
            voice = next((v["id"] for v in options if v["id"] not in chosen.values()), options[0]["id"])
        if voice not in [v["id"] for v in options]:
            raise TtsError(f"Giọng {voice} không thuộc vùng {accent} của {speaker['name']}.", False)
        chosen[speaker_id] = voice
    return chosen
