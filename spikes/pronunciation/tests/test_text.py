from noidi_spike.text import tokenize
from noidi_spike.paths import load_sentences
from noidi_spike.models import AssessResult, WordResult, PhoneResult


def test_tokenize():
    words = tokenize('Wait, do you mean this coming Friday or next Friday?')
    assert len(words) == 10 and words[6] == words[9] == 'friday'
    assert tokenize("I'll drop ... Slack channel.") == ["i'll", 'drop', 'slack', 'channel']
    assert tokenize('sign-up form?') == ['sign-up', 'form']


def test_indices():
    for sentence in load_sentences().values():
        for error in sentence.planned_errors:
            if error['index'] is not None:
                assert tokenize(sentence.text)[error['index']] == error['word']


def test_roundtrip():
    result = AssessResult('oss', None, 'hi', words=[WordResult(0, 'hi', phones=[PhoneResult('h', 100)])])
    assert AssessResult.from_dict(result.to_dict()) == result


def test_env(tmp_path, monkeypatch):
    from noidi_spike.env import load_env
    monkeypatch.setenv('SPIKE_EXISTING', 'kept')
    monkeypatch.delenv('SPIKE_NEW', raising=False)
    (tmp_path / '.env.local').write_text('# comment\nSPIKE_EXISTING=replaced\nexport SPIKE_NEW="hello"\n')
    load_env(tmp_path)
    import os
    assert os.environ['SPIKE_EXISTING'] == 'kept'
    assert os.environ['SPIKE_NEW'] == 'hello'
