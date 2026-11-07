from noidi_spike.audio import parse_recording_name, prepare


def test_names():
    assert parse_recording_name('s07-correct.M4A') == ('s07', 'correct')
    assert parse_recording_name('s7-correct.m4a') is None
    assert parse_recording_name('s07-ok.m4a') is None


def test_prepare(tmp_path):
    raw = tmp_path / 'raw'
    raw.mkdir()
    (raw / 's21-error.m4a').touch()
    (raw / 'bad.wav').touch()
    report = prepare(raw, tmp_path / 'wav')
    assert report.unknown_sentences == ['s21-error.m4a']
    assert report.invalid_names == ['bad.wav']
    assert len(report.missing) == 40


def test_conversion_and_missing_ffmpeg(tmp_path, monkeypatch):
    import pytest
    from noidi_spike import audio
    raw = tmp_path / 'raw'
    raw.mkdir()
    (raw / 's01-correct.m4a').touch()
    calls = []
    def convert(args, **kwargs):
        calls.append(args)
        from pathlib import Path
        Path(args[-1]).touch()
    monkeypatch.setattr(audio.subprocess, 'run', convert)
    result = prepare(raw, tmp_path / 'wav')
    assert result.converted == ['s01-correct'] and len(result.missing) == 39
    assert calls[0][-7:-1] == ['-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le']
    def missing(*args, **kwargs):
        raise FileNotFoundError()
    monkeypatch.setattr(audio.subprocess, 'run', missing)
    with pytest.raises(RuntimeError, match='Không tìm thấy ffmpeg'):
        prepare(raw, tmp_path / 'wav')
