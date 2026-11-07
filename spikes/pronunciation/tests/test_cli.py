import wave
from typer.testing import CliRunner
from noidi_spike import cli
from noidi_spike.models import AssessResult, WordResult

runner = CliRunner()


def test_single(tmp_path, monkeypatch):
    wav = tmp_path / 'x.wav'
    with wave.open(str(wav), 'wb') as stream:
        stream.setnchannels(1)
        stream.setsampwidth(2)
        stream.setframerate(16000)
        stream.writeframes(b'\0\0' * 160)
    monkeypatch.setattr(cli, 'assess_azure', lambda wav, text, cfg, rid: AssessResult('azure', rid, text, words=[WordResult(2, 'fixed', 90)]))
    result = runner.invoke(cli.app, ['run', '--file', str(wav), '--sentence', 's01'])
    assert result.exit_code == 0, result.output
    assert 'fixed' in result.output and 'Âm vị (IPA:điểm)' in result.output
    assert runner.invoke(cli.app, ['run', '--file', str(wav)]).exit_code == 2


def test_prepare_invalid(tmp_path, monkeypatch):
    (tmp_path / 'bad.wav').touch()
    monkeypatch.setattr(cli.paths, 'RECORDINGS_RAW', tmp_path)
    monkeypatch.setattr(cli.paths, 'RECORDINGS_WAV', tmp_path / 'wav')
    result = runner.invoke(cli.app, ['prepare'])
    assert result.exit_code == 1 and 'bad.wav' in result.output


def test_batch_warmup_skip_and_report(tmp_path, monkeypatch):
    import json
    wav_dir = tmp_path / 'wav'
    wav_dir.mkdir()
    for rid in ('s01-correct', 's01-error'):
        (wav_dir / (rid + '.wav')).touch()
    sentences = cli.paths.load_sentences()
    monkeypatch.setattr(cli.paths, 'load_sentences', lambda: sentences)
    data_dir = tmp_path / 'data'
    data_dir.mkdir()
    monkeypatch.setattr(cli.paths, 'RECORDINGS_WAV', wav_dir)
    monkeypatch.setattr(cli.paths, 'RESULTS_DIR', tmp_path / 'results')
    monkeypatch.setattr(cli.paths, 'DATA_DIR', data_dir)
    calls = []
    class FakeScorer:
        def __init__(self, cfg):
            calls.append('init')
        def assess(self, wav, text, recording_id=None):
            calls.append(recording_id)
            from noidi_spike.oss_provider import score_from_tokens
            words, overall = score_from_tokens(text, [], cli.paths.load_config()['oss'])
            return AssessResult('oss', recording_id, text, 10, words=words, overall=overall, raw={'tokens': []})
    monkeypatch.setattr(cli, 'OssScorer', FakeScorer)
    result = runner.invoke(cli.app, ['run', '--provider', 'oss'])
    assert result.exit_code == 0, result.output
    assert calls == ['init', None, 's01-correct', 's01-error']
    assert runner.invoke(cli.app, ['run', '--provider', 'oss']).exit_code == 0
    assert len(calls) == 4
    assert runner.invoke(cli.app, ['labels-init']).exit_code == 0
    assert runner.invoke(cli.app, ['report']).exit_code == 0
    summary = json.loads((tmp_path / 'results/summary.json').read_text())
    assert len(summary['oss']['sweep']) == 6
    assert len(summary['azure']['failed']) == 40
    assert (tmp_path / 'results/report.md').is_file()
