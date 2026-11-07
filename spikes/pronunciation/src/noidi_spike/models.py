from dataclasses import asdict, dataclass, field
from typing import Literal

ErrorType = Literal['none', 'mispronunciation', 'omission', 'oov']


@dataclass(slots=True)
class PhoneResult:
    phone: str
    score: float | None

    def to_dict(self):
        return asdict(self)

    @classmethod
    def from_dict(cls, data):
        return cls(**data)


@dataclass(slots=True)
class WordResult:
    index: int
    word: str
    score: float | None = None
    error_type: ErrorType = 'none'
    flagged: bool = False
    start_ms: int | None = None
    end_ms: int | None = None
    phones: list[PhoneResult] = field(default_factory=list)
    break_before: bool = False

    def to_dict(self):
        return asdict(self)

    @classmethod
    def from_dict(cls, data):
        return cls(**{**data, 'phones': [PhoneResult.from_dict(p) for p in data.get('phones', [])]})


@dataclass(slots=True)
class AssessResult:
    provider: Literal['azure', 'oss']
    recording_id: str | None
    text: str
    latency_ms: int | None = None
    words: list[WordResult] = field(default_factory=list)
    overall: dict[str, float] = field(default_factory=dict)
    error: str | None = None
    raw: dict | None = None

    def to_dict(self):
        return asdict(self)

    @classmethod
    def from_dict(cls, data):
        return cls(**{**data, 'words': [WordResult.from_dict(w) for w in data.get('words', [])]})


@dataclass(slots=True)
class Sentence:
    id: str
    text: str
    planned_errors: list[dict]
    lesson: str = ''
    segment: str = ''
