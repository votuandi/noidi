import re
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal
from .paths import load_sentences


@dataclass(slots=True)
class PrepareReport:
    converted: list[str] = field(default_factory=list)
    invalid_names: list[str] = field(default_factory=list)
    unknown_sentences: list[str] = field(default_factory=list)
    missing: list[str] = field(default_factory=list)


def parse_recording_name(name: str) -> tuple[str, Literal['correct', 'error']] | None:
    match = re.fullmatch(r'(s\d{2})-(correct|error)\.(?i:wav|m4a|mp3|ogg|webm|aac|flac)', name)
    return (match[1], match[2]) if match else None


def expected_ids(sentences) -> list[str]:
    return [f'{sid}-{kind}' for sid in sentences for kind in ('correct', 'error')]


def normalize_audio(src: Path, dst: Path) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    try:
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(src), '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', str(dst)], check=True, capture_output=True)
    except FileNotFoundError as exc:
        raise RuntimeError('Không tìm thấy ffmpeg; cần cài ffmpeg để chuẩn hóa bản ghi') from exc
    except subprocess.CalledProcessError as exc:
        raise RuntimeError(f'ffmpeg không chuyển được {src.name}: {exc.stderr.decode(errors="replace")[:200]}') from exc


def prepare(raw_dir, wav_dir) -> PrepareReport:
    sentences = load_sentences()
    result = PrepareReport()
    for src in sorted(Path(raw_dir).iterdir()) if Path(raw_dir).is_dir() else []:
        if not src.is_file():
            continue
        parsed = parse_recording_name(src.name)
        if parsed is None:
            result.invalid_names.append(src.name)
        elif parsed[0] not in sentences:
            result.unknown_sentences.append(src.name)
        else:
            recording_id = '-'.join(parsed)
            normalize_audio(src, Path(wav_dir) / f'{recording_id}.wav')
            result.converted.append(recording_id)
    result.missing = [rid for rid in expected_ids(sentences) if not (Path(wav_dir) / f'{rid}.wav').is_file()]
    return result
