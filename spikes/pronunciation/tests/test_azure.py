import json
from pathlib import Path
from copy import deepcopy
from noidi_spike.azure_provider import parse_azure_json, assess_azure
from noidi_spike.paths import load_config

TEXT = 'Hi Minh. Do you have a minute to talk about the sign-up form?'


def fixture():
    return json.loads((Path(__file__).parent / 'fixtures/azure_sample.json').read_text())


def test_fixture():
    words, overall = parse_azure_json(fixture(), TEXT, load_config()['azure'])
    assert len(words) == 13 and not any(w.flagged for w in words)
    assert overall['AccuracyScore'] == 90


def test_variants():
    data = fixture()
    source = data['NBest'][0]['Words']
    inserted = deepcopy(source[0])
    inserted['PronunciationAssessment']['ErrorType'] = 'Insertion'
    source.insert(3, inserted)
    minute = next(w for w in source if w['Word'] == 'minute')
    minute['PronunciationAssessment']['ErrorType'] = 'Mispronunciation'
    source[0]['PronunciationAssessment']['AccuracyScore'] = 55
    next(w for w in source if w['Word'] == 'talk')['PronunciationAssessment']['Feedback'] = {'Prosody': {'Break': {'ErrorTypes': ['UnexpectedBreak']}}}
    words, _ = parse_azure_json(data, TEXT, load_config()['azure'])
    assert len(words) == 13 and words[6].word == 'minute' and words[6].flagged
    assert words[0].flagged and words[8].break_before


def test_sdk_error_redacts(monkeypatch):
    import azure.cognitiveservices.speech as speech
    monkeypatch.setenv('AZURE_SPEECH_KEY', 'secret-test-key')
    monkeypatch.setenv('AZURE_SPEECH_REGION', 'region')
    def fail(**kwargs):
        raise RuntimeError('failure secret-test-key')
    monkeypatch.setattr(speech, 'SpeechConfig', fail)
    result = assess_azure(Path('x.wav'), TEXT, load_config()['azure'])
    assert result.error and 'secret-test-key' not in result.error
    assert result.words == [] and result.latency_ms is None


def test_missing_word_alignment():
    data = fixture()
    data['NBest'][0]['Words'] = [w for w in data['NBest'][0]['Words'] if w['Word'] != 'minute']
    words, _ = parse_azure_json(data, TEXT, load_config()['azure'])
    assert len(words) == 13
    assert words[6].error_type == 'omission' and words[6].flagged
    assert words[8].word == 'talk' and words[8].score is not None
