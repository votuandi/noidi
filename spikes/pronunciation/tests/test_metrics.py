import pytest
from noidi_spike.metrics import evaluate, nearest_rank
from noidi_spike.models import AssessResult, WordResult, Sentence
from noidi_spike.paths import load_config


def data(breaks=3):
    sentences = {'s01': Sentence('s01', 'a b c d e', [])}
    labels = {'recordings': {'s01-error': {'errors': [{'index': None, 'type': 'choppy'}, {'index': 1, 'type': 'stress'}], 'checked': False}, 's01-correct': {'errors': [], 'checked': True}}}
    words = [WordResult(i, word, 50 if i == 1 else 100, flagged=i == 1, break_before=0 < i <= breaks) for i, word in enumerate('abcde')]
    results = {rid: AssessResult('azure', rid, 'a b c d e', 100, words=words) for rid in labels['recordings']}
    return results, labels, sentences


def test_metrics():
    results, labels, sentences = data()
    value = evaluate(results, labels, sentences, load_config(), 'azure')
    assert value['detected'] == value['total'] == 2
    assert value['false_positive']['count'] == 1
    assert value['false_positive']['total'] == 9
    assert value['false_positive']['correct_only_rate'] == .2
    assert value['cost']['5'] == pytest.approx(3.25)
    results, labels, sentences = data(1)
    assert evaluate(results, labels, sentences, load_config(), 'azure')['by_type']['choppy']['detected'] == 0
    results['s01-error'].error = 'failure'
    value = evaluate(results, labels, sentences, load_config(), 'azure')
    assert value['failed'] == ['s01-error'] and value['total'] == 0
    assert nearest_rank(list(range(100, 2001, 100)), .95) == 1900


def test_threshold_replays_without_mutation():
    from noidi_spike.oss_provider import score_from_tokens
    cfg = load_config()
    text = 'I fixed the bug'
    tokens = [(token, frame) for frame, token in enumerate('aɪ f ɪ k s ð ə b ʌ ɡ'.split())]
    words, overall = score_from_tokens(text, tokens, cfg['oss'])
    result = AssessResult('oss', 's01-error', text, 100, words, overall, raw={'tokens': tokens})
    labels = {'recordings': {'s01-error': {'errors': [{'index': 1, 'type': 'final_consonant'}], 'checked': True}}}
    sentences = {'s01': Sentence('s01', text, [])}
    before = result.to_dict()
    summary = evaluate({'s01-error': result}, labels, sentences, cfg, 'oss', 0)
    assert summary['detected'] == 1
    assert result.to_dict() == before
