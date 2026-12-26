"""Khớp word boundary, ghép PCM và duyệt bản audio."""

import json
from pathlib import Path
from typing import Literal

import typer

from .approval import approval_state, approve, content_hash, gate_or_exit
from .checks import WORD
from .tts import Boundary, Clip
from .workflow import write_json_atomic


class AudioError(Exception):
    pass


def align_words(line_id: str, text: str, words: list[Boundary]) -> list[tuple[str, int, int]]:
    norm = text.replace("’", "'")
    low, cursor = norm.lower(), 0
    result = []
    for boundary in words:
        needle = boundary.text.replace("’", "'")
        while needle and not needle[0].isalnum():
            needle = needle[1:]
        while needle and not needle[-1].isalnum():
            needle = needle[:-1]
        needle = needle.lower()
        if not needle:
            continue
        idx = low.find(needle, cursor)
        if idx < 0 or WORD.search(norm[cursor:idx]):
            raise AudioError(f"Câu {line_id}: không khớp từ “{boundary.text}” với kịch bản.")
        result.append((text[idx:idx + len(needle)], boundary.start, boundary.end))
        cursor = idx + len(needle)
    if not result:
        raise AudioError(f"Câu {line_id}: TTS không trả thời điểm từ.")
    missing = WORD.search(norm[cursor:])
    if missing:
        raise AudioError(f"Câu {line_id}: TTS bỏ sót “{missing.group()}”.")
    return result


def assemble(lines: list[dict], clips: list[Clip], aligned: list[list[tuple]], *, turn_pause_ms: int,
             sentence_pause_ms: int, trim_lead_ms: int, trim_tail_ms: int) -> tuple[bytes, list[dict], int]:
    if not clips or len(lines) != len(clips) or len(lines) != len(aligned):
        raise AudioError("Không có đủ audio cho các câu trong kịch bản.")
    sr = clips[0].sample_rate
    if any(clip.sample_rate != sr for clip in clips):
        raise AudioError("Các câu audio có tần số lấy mẫu khác nhau.")
    pcm, transcript, position, pauses = bytearray(), [], 0, 0
    ms = lambda sample: round(sample * 1000 / sr)
    for i, (line, clip, words) in enumerate(zip(lines, clips, aligned)):
        if not words or any(s < 0 or e < s or e > len(clip.pcm) // 2 for _, s, e in words):
            raise AudioError(f"Câu {line['id']}: thời điểm từ không hợp lệ.")
        if i:
            pause = turn_pause_ms if line["speaker"] != lines[i - 1]["speaker"] else sentence_pause_ms
            count = round(pause * sr / 1000)
            pcm.extend(b"\0\0" * count)
            position += count
            pauses += count
        cut_start = max(0, words[0][1] - round(trim_lead_ms * sr / 1000))
        cut_end = min(len(clip.pcm) // 2, words[-1][2] + round(trim_tail_ms * sr / 1000))
        transcript.append({"id": line["id"], "speaker": line["speaker"], "text": line["text"],
                           "startMs": ms(position), "endMs": ms(position + cut_end - cut_start),
                           "words": [{"t": t, "s": ms(position + s - cut_start), "e": ms(position + e - cut_start)}
                                     for t, s, e in words]})
        pcm.extend(clip.pcm[cut_start * 2:cut_end * 2])
        position += cut_end - cut_start
    return bytes(pcm), transcript, pauses


def speech_wpm(word_count, duration_ms, inserted_pause_ms) -> int:
    speech_ms = duration_ms - inserted_pause_ms
    if speech_ms <= 0:
        raise AudioError("Audio không có thời lượng lời nói.")
    return round(word_count * 60000 / speech_ms)


def audio_warnings(*, cefr, duration_ms, wpm, lufs, true_peak, thresholds) -> list[dict]:
    result = []
    level = thresholds["levels"][cefr]
    lo, hi = level["wpm"]
    if not lo <= wpm <= hi:
        result.append({"code": "wpm", "message": f"Tốc độ thực tế {wpm} từ/phút ngoài khoảng {lo}–{hi} của {cefr}."})
    lo, hi = level["duration_s"]
    s = duration_ms / 1000
    if not lo <= s <= hi:
        result.append({"code": "duration", "message": f"Thời lượng {s:.1f} giây ngoài khoảng {lo}–{hi} giây của {cefr}."})
    tol, target = thresholds["lufs_tolerance"], thresholds["lufs_target"]
    if abs(lufs - target) > tol:
        result.append({"code": "lufs", "message": f"Độ lớn âm {lufs:.1f} LUFS lệch quá {tol} LU so với {target} LUFS."})
    maximum = thresholds["true_peak_max"]
    if true_peak > maximum:
        result.append({"code": "peak", "message": f"Đỉnh âm {true_peak:.1f} dBTP vượt {maximum} dBTP."})
    return result


def read_transcript(folder: Path) -> dict | None:
    try:
        value = json.loads((folder / "audio/transcript.json").read_text(encoding="utf-8"))
        if not isinstance(value, dict):
            raise ValueError()
        return value
    except FileNotFoundError:
        return None
    except (OSError, UnicodeError, ValueError):
        raise AudioError("Không đọc được audio/transcript.json.") from None


def is_recorded(transcript: dict | None) -> bool:
    return isinstance(transcript, dict) and transcript.get("source") == "original-recorded"


def audio_state(folder: Path, script: dict | None) -> Literal["missing", "invalid", "stale", "draft", "approved", "modified"]:
    try:
        transcript = read_transcript(folder)
    except AudioError:
        return "invalid"
    if transcript is None:
        return "missing"
    if not isinstance(transcript.get("lines"), list) or not (folder / "audio/audio.m4a").is_file():
        return "invalid"
    if is_recorded(transcript) and transcript.get("scriptSha256") is None:
        return approval_state(transcript)
    if not isinstance(transcript.get("scriptSha256"), str):
        return "invalid"
    if script is None or transcript["scriptSha256"] != content_hash(script):
        return "stale"
    return approval_state(transcript)


def approve_audio(folder, script, by, accepted_warnings, now) -> dict:
    state = audio_state(folder, script)
    if state == "missing":
        raise AudioError("Chưa có audio — chạy lesson audio trước.")
    if state == "invalid":
        raise AudioError("Không đọc được audio/transcript.json.")
    if state == "stale":
        raise AudioError("Kịch bản đã đổi sau khi tạo audio — tạo lại audio.")
    if not by.strip():
        raise AudioError("Tên người duyệt không được để trống.")
    transcript = read_transcript(folder)
    if state == "approved":
        return transcript
    warnings = transcript.get("warnings", [])
    if warnings and not (accepted_warnings and accepted_warnings.strip()):
        raise AudioError(f"Còn {len(warnings)} cảnh báo; ghi lý do chấp nhận (--accept-warnings).")
    result = approve(transcript, by, accepted_warnings, now)
    write_json_atomic(folder / "audio/transcript.json", result)
    return result


def audio_gate_or_exit(folder: Path) -> dict:
    try:
        transcript = read_transcript(folder)
    except AudioError:
        transcript = None
    if is_recorded(transcript) and transcript.get("scriptSha256") is None:
        state = audio_state(folder, None)
        if state != "approved":
            typer.echo("Audio chưa được duyệt — chạy lesson audio-approve", err=True)
            raise typer.Exit(3)
        return transcript
    script = gate_or_exit(folder)
    state = audio_state(folder, script)
    if state != "approved":
        message = "Kịch bản đã đổi sau khi tạo audio — tạo lại audio." if state == "stale" else "Audio chưa được duyệt — chạy lesson audio-approve"
        typer.echo(message, err=True)
        raise typer.Exit(3)
    return read_transcript(folder)
