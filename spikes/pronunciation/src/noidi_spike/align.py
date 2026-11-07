from collections.abc import Callable, Sequence
from typing import TypeVar, Literal

T = TypeVar('T')
U = TypeVar('U')


def align(ref: Sequence[T], hyp: Sequence[U], equal: Callable[[T, U], bool]) -> list[tuple[Literal['match', 'sub', 'del', 'ins'], int | None, int | None]]:
    costs = [[0] * (len(hyp) + 1) for _ in range(len(ref) + 1)]
    for i in range(len(ref) + 1):
        costs[i][0] = i
    for j in range(len(hyp) + 1):
        costs[0][j] = j
    for i in range(1, len(ref) + 1):
        for j in range(1, len(hyp) + 1):
            costs[i][j] = min(costs[i-1][j-1] + (not equal(ref[i-1], hyp[j-1])), costs[i-1][j] + 1, costs[i][j-1] + 1)
    result = []
    i, j = len(ref), len(hyp)
    while i or j:
        if i and j and costs[i][j] == costs[i-1][j-1] + (not equal(ref[i-1], hyp[j-1])):
            result.append(('match' if equal(ref[i-1], hyp[j-1]) else 'sub', i-1, j-1))
            i, j = i-1, j-1
        elif i and costs[i][j] == costs[i-1][j] + 1:
            result.append(('del', i-1, None))
            i -= 1
        else:
            result.append(('ins', None, j-1))
            j -= 1
    return result[::-1]
