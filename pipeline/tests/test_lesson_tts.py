import pytest
from datetime import timedelta
from types import SimpleNamespace as NS

from noidi_pipeline.lesson.tts_fake import FakeTts
from noidi_pipeline.lesson.tts_azure import AzureTts

from noidi_pipeline.lesson.tts import (
    TtsError, available_providers, pick_voices, resolve_tts_provider, voice_catalog, voices_payload,
)


def test_catalog():
    catalog = voice_catalog()
    assert set(catalog) == {"en-US", "en-GB", "en-AU", "en-IN", "en-SG"}
    for accent, voices in catalog.items():
        assert len(voices) >= 2
        assert {v["gender"] for v in voices} == {"female", "male"}
        assert all(v["id"].startswith(accent + "-") for v in voices)


@pytest.mark.parametrize("value", ["", "true", "0", "1"])
def test_fake_switch(monkeypatch, value):
    monkeypatch.setenv("NOIDI_TTS_FAKE", value)
    assert ("fake" in available_providers()) == (value == "1")
    if value != "1":
        with pytest.raises(TtsError, match="không hợp lệ"):
            resolve_tts_provider("fake")


def test_missing_keys(monkeypatch):
    monkeypatch.delenv("AZURE_SPEECH_KEY", raising=False)
    monkeypatch.delenv("AZURE_SPEECH_REGION", raising=False)
    with pytest.raises(TtsError, match="Thiếu AZURE_SPEECH_KEY hoặc AZURE_SPEECH_REGION") as error:
        resolve_tts_provider("azure")
    assert not error.value.retryable
    assert not voices_payload()["providers"][0]["hasKey"]


SPEAKERS = [{"id": "A", "name": "Ava", "accent": "en-US"}, {"id": "B", "name": "Andrew", "accent": "en-US"}]


def test_pick_voices():
    assert pick_voices(SPEAKERS, {}) == {"A": "en-US-AvaNeural", "B": "en-US-AndrewNeural"}
    assert pick_voices(SPEAKERS, {"A": "en-US-GuyNeural"}, {"A": "en-US-JennyNeural"})["A"] == "en-US-GuyNeural"
    assert pick_voices(SPEAKERS, {}, {"A": "en-US-JennyNeural"})["A"] == "en-US-JennyNeural"
    with pytest.raises(TtsError, match="Không có người nói C"):
        pick_voices(SPEAKERS, {"C": "en-US-AvaNeural"})
    with pytest.raises(TtsError, match="không thuộc vùng en-US"):
        pick_voices(SPEAKERS, {"A": "en-IN-NeerjaNeural"})
    with pytest.raises(TtsError, match="Chưa có giọng"):
        pick_voices([dict(SPEAKERS[0], accent="en-NZ")], {})


def test_fake_boundaries():
    fake = FakeTts()
    clip = fake.synthesize("I'm ready, aren’t you?", "en-US-AvaNeural", 0)
    fast = fake.synthesize("I'm ready, aren’t you?", "en-US-AvaNeural", 20)
    assert [w.text for w in clip.words] == ["I'm", "ready", "aren't", "you"]
    assert clip.words[0].start == 120 * 24
    assert all(a.end < b.start for a, b in zip(clip.words, clip.words[1:]))
    assert len(clip.pcm) // 2 == clip.words[-1].end + 200 * 24
    assert fast.words[0].end - fast.words[0].start < clip.words[0].end - clip.words[0].start
    with pytest.raises(TtsError, match="Lỗi giả lập") as error:
        FakeTts(fail_on=1).synthesize("test", "voice", 0)
    assert error.value.retryable


def azure_sdk(error_code=None):
    state = NS(ssml=[], configs=[], audio_config="unset", callback=None)
    codes = NS(**{key: i for i, key in enumerate(("AuthenticationFailure", "Forbidden", "BadRequest", "TooManyRequests",
                                                 "ServiceUnavailable", "ServiceTimeout", "ConnectionFailure", "ServiceError"))})

    class Config:
        def __init__(self, **kwargs):
            state.configs.append(kwargs)

        def set_speech_synthesis_output_format(self, value):
            state.format = value

    class Synth:
        def __init__(self, speech_config, audio_config):
            state.audio_config = audio_config
            self.synthesis_word_boundary = NS(connect=lambda cb: setattr(state, "callback", cb))

        def speak_ssml_async(self, ssml):
            state.ssml.append(ssml)
            state.callback(NS(boundary_type=0, text="A&amp;B", audio_offset=1_000_000, duration=timedelta(milliseconds=150)))
            state.callback(NS(boundary_type=1, text=".", audio_offset=2_000_000, duration=timedelta()))
            result = NS(reason="ok", audio_data=b"\0\0" * 24000) if error_code is None else NS(
                reason="canceled", cancellation_details=NS(error_code=getattr(codes, error_code), error_details="secret " + "x" * 300))
            return NS(get=lambda: result)

    sdk = NS(SpeechConfig=Config, SpeechSynthesizer=Synth, CancellationErrorCode=codes,
             SpeechSynthesisOutputFormat=NS(Raw24Khz16BitMonoPcm="pcm"),
             SpeechSynthesisBoundaryType=NS(Word=0, Punctuation=1), ResultReason=NS(SynthesizingAudioCompleted="ok", Canceled="canceled"))
    return sdk, state


def test_azure_ssml_and_boundary():
    sdk, state = azure_sdk()
    azure = AzureTts("secret", "region", sdk=sdk)
    clip = azure.synthesize("A&B <test>", "en-US-AvaNeural", 0)
    assert state.audio_config is None
    assert state.format == "pcm"
    assert "A&amp;B &lt;test&gt;" in state.ssml[0]
    assert "prosody" not in state.ssml[0]
    assert [(w.text, w.start, w.end) for w in clip.words] == [("A&B", 2400, 6000)]
    azure.synthesize("Again", "en-US-AvaNeural", 5)
    assert '<prosody rate="+5%">Again</prosody>' in state.ssml[1]
    assert len(azure.words) == 1


@pytest.mark.parametrize("code,retryable,message", [
    ("AuthenticationFailure", False, "Khóa Azure"), ("Forbidden", False, "Khóa Azure"),
    ("BadRequest", False, "Azure từ chối câu"), ("TooManyRequests", True, "gói miễn phí"),
    ("ServiceUnavailable", True, "Không kết nối"), ("ServiceTimeout", True, "Không kết nối"),
    ("ConnectionFailure", True, "Không kết nối"), ("ServiceError", True, "Azure Speech báo lỗi"),
])
def test_azure_errors(code, retryable, message):
    sdk, state = azure_sdk(code)
    sleeps = []
    azure = AzureTts("secret", "region", sdk=sdk, sleep=sleeps.append)
    with pytest.raises(TtsError, match=message) as error:
        azure.synthesize("test", "en-US-AvaNeural", 0)
    assert error.value.retryable == retryable
    assert "secret" not in str(error.value)
    transient = code in ("TooManyRequests", "ServiceUnavailable", "ServiceTimeout", "ConnectionFailure")
    assert sleeps == ([2, 5] if transient else [])
    assert len(state.ssml) == (3 if transient else 1)
