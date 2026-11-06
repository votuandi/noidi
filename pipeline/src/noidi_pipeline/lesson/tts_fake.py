"""PCM và word boundary xác định, dành cho kiểm thử offline."""

import math
import sys
from array import array

from .checks import WORD
from .tts import Boundary, Clip, TtsError


class FakeTts:
    name = "fake"
    sample_rate = 24000

    def __init__(self, fail_on: int | None = None):
        self.calls: list[tuple[str, str, int]] = []
        self.fail_on = fail_on

    def synthesize(self, text: str, voice: str, rate_pct: int) -> Clip:
        self.calls.append((text, voice, rate_pct))
        if len(self.calls) == self.fail_on:
            raise TtsError("Lỗi giả lập.", True)
        samples = array("h", [0] * (120 * 24))
        words = []
        for i, match in enumerate(WORD.finditer(text.replace("’", "'"))):
            if i:
                samples.extend([0] * (70 * 24))
            word = match.group()
            length = round((80 + 25 * len(word)) * 100 / (100 + rate_pct)) * 24
            start = len(samples)
            samples.extend(round(8000 * math.sin(2 * math.pi * 440 * j / self.sample_rate)) for j in range(length))
            words.append(Boundary(word, start, len(samples)))
        samples.extend([0] * (200 * 24))
        if sys.byteorder != "little":
            samples.byteswap()
        return Clip(samples.tobytes(), self.sample_rate, words)
