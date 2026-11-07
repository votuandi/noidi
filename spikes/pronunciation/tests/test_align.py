from noidi_spike.align import align


def test_alignment():
    ops = align('kitten', 'sitting', lambda a, b: a == b)
    assert sum(op != 'match' for op, _, _ in ops) == 3
    assert align('', 'ab', lambda a, b: a == b) == [('ins', None, 0), ('ins', None, 1)]
    assert align('a', 'b', lambda a, b: a == b) == [('sub', 0, 0)]
