from noidi_spike.oss_provider import score_from_tokens
from noidi_spike.paths import load_config

TOKENS = 'aɪ f ɪ k s t ð ə b ʌ ɡ'.split()


def score(tokens=TOKENS, text='I fixed the bug', gap=0):
    return score_from_tokens(text, [(t, i + (gap if i >= len(tokens)-3 else 0)) for i, t in enumerate(tokens)], load_config()['oss'])


def test_correct_and_final():
    words, _ = score()
    assert not any(w.flagged for w in words)
    words, _ = score(TOKENS[:5] + TOKENS[6:])
    assert words[1].flagged and words[1].score >= 70


def test_pause_unknown_oov():
    words, _ = score(gap=20)
    assert words[3].break_before
    assert score(TOKENS + ['???'])[1]['unmapped'] == 1
    words, _ = score(text='I fixed qzxv')
    assert words[-1].error_type == 'oov' and not words[-1].flagged



def test_weak_form_variant_is_not_flagged():
    # "to" đọc nhẹ /tə/ là cách đọc hợp lệ trong CMUdict (T AH0), không được báo sai.
    tokens = 'aɪ w ɑː n t t ə ɡ oʊ'.split()
    words, _ = score_from_tokens('I want to go', [(t, i) for i, t in enumerate(tokens)], load_config()['oss'])
    assert not words[2].flagged


def test_variant_does_not_hide_dropped_final():
    tokens = 'f ɪ k s'.split()  # "fixed" mất /t/ cuối — không biến thể nào hợp lệ
    words, _ = score_from_tokens('fixed', [(t, i) for i, t in enumerate(tokens)], load_config()['oss'])
    assert words[0].flagged
