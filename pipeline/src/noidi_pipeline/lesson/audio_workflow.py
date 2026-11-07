"""Tạo audio trong thư mục tạm rồi thay bản cũ sau khi đã hoàn tất."""

import re
import shutil
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

from .audio import AudioError, align_words, assemble, audio_warnings, speech_wpm
from .approval import content_hash
from .brief import load_yaml_data
from .ffmpeg import encode_m4a, measure, normalize, require_ffmpeg, write_wav
from .tts import TtsProvider
from .workflow import write_json_atomic


def generate_audio(folder: Path, script: dict, tts: TtsProvider, *, provider: str, voices: dict[str, str],
                   rate_pct: int, turn_pause_ms: int, run_id: str, now: Callable[[], datetime]) -> dict:
    require_ffmpeg()
    thresholds = load_yaml_data("thresholds.yaml")
    if rate_pct not in thresholds["tts_rates"]:
        raise AudioError("Tốc độ đọc phải là một trong -20…20, bước 5.")
    lo, hi = thresholds["turn_pause_range_ms"]
    if not lo <= turn_pause_ms <= hi:
        raise AudioError("Khoảng nghỉ phải từ 100 đến 2000 ms.")
    if not re.fullmatch(r"[A-Za-z0-9-]+", run_id):
        raise AudioError("Mã lượt chạy không hợp lệ.")
    temp = folder / ".pipeline" / f"tmp-audio-{run_id}"
    old = folder / ".pipeline" / f"audio-old-{run_id}"
    target = folder / "audio"
    try:
        clips = [tts.synthesize(line["text"], voices[line["speaker"]], rate_pct) for line in script["lines"]]
        aligned = [align_words(line["id"], line["text"], clip.words) for line, clip in zip(script["lines"], clips)]
        pcm, lines, pause_samples = assemble(script["lines"], clips, aligned, turn_pause_ms=turn_pause_ms,
            sentence_pause_ms=thresholds["sentence_pause_ms"], trim_lead_ms=thresholds["trim_lead_ms"],
            trim_tail_ms=thresholds["trim_tail_ms"])
        sr = clips[0].sample_rate
        temp.mkdir(parents=True)
        raw, wav, m4a = [temp / name for name in ("raw.wav", "audio.wav", "audio.m4a")]
        write_wav(raw, pcm, sr)
        normalize(raw, wav, sr)
        encode_m4a(wav, m4a)
        lufs, peak = measure(m4a)
        # JSON.stringify bên web viết số nguyên không có .0; hash hai phía phải giống nhau.
        lufs = int(lufs) if lufs.is_integer() else lufs
        peak = int(peak) if peak.is_integer() else peak
        duration_ms = round(len(pcm) / 2 * 1000 / sr)
        inserted_ms = round(pause_samples * 1000 / sr)
        count = sum(len(line["words"]) for line in lines)
        wpm = speech_wpm(count, duration_ms, inserted_ms)
        transcript = {"provider": provider, "voices": voices, "ratePct": rate_pct, "turnPauseMs": turn_pause_ms,
            "sentencePauseMs": thresholds["sentence_pause_ms"], "sampleRate": sr, "cefr": script["cefr"],
            "wpmRange": thresholds["levels"][script["cefr"]]["wpm"], "scriptSha256": content_hash(script),
            "durationMs": duration_ms, "speechMs": duration_ms - inserted_ms, "wordCount": count, "wpm": wpm,
            "lufs": lufs, "truePeak": peak, "characters": sum(len(line["text"]) for line in script["lines"]),
            "warnings": audio_warnings(cefr=script["cefr"], duration_ms=duration_ms, wpm=wpm, lufs=lufs,
                                       true_peak=peak, thresholds=thresholds),
            "lines": lines, "createdAt": now().astimezone(timezone.utc).isoformat().replace("+00:00", "Z"), "status": "draft"}
        write_json_atomic(temp / "transcript.json", transcript)
        raw.unlink()
        moved_old = False
        try:
            if target.exists():
                target.rename(old)
                moved_old = True
            temp.rename(target)
        except OSError:
            if moved_old:
                old.rename(target)
            raise AudioError("Không thay được thư mục audio (file đang mở?); đóng trình phát rồi thử lại.") from None
        if moved_old:
            shutil.rmtree(old, ignore_errors=True)  # bản mới đã thay xong; rác còn sót không làm lượt chạy thất bại
        return transcript
    finally:
        if temp.exists():
            shutil.rmtree(temp)
