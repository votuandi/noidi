"""Luồng nhập bài từ audio thu thật: khử ồn, chuẩn hóa, encode m4a, căn thời gian và ghi transcript."""

from datetime import datetime, timezone
from pathlib import Path
import re
import shutil
from typing import Callable

from .approval import content_hash
from .asr import AsrAligner
from .audio import AudioError, audio_warnings, speech_wpm
from .brief import load_yaml_data
from .ffmpeg import (
    MAX_AV_OFFSET_MS,
    denoise_and_normalize,
    encode_m4a,
    extract_audio_from_video,
    measure,
    probe_duration_ms,
    probe_video_meta,
    require_ffmpeg,
    transcode_video_h264_720p,
)
from .workflow import write_json_atomic

LOW_CONFIDENCE_THRESHOLD = 0.7


def import_recorded_audio(
    folder: Path,
    audio_path: Path | None,
    aligner: AsrAligner,
    *,
    provider: str,
    cefr: str,
    script: dict | None,
    run_id: str,
    now: Callable[[], datetime],
    video_path: Path | None = None,
) -> dict:
    """Khử ồn + chuẩn hóa WAV thu thật (hoặc tách từ video), chạy ASR/căn thời gian và ghi audio/ nguyên tử."""
    require_ffmpeg()
    if audio_path is None and video_path is None:
        raise AudioError("Cần ít nhất file audio WAV hoặc file video.")
    if audio_path is not None and not audio_path.is_file():
        raise AudioError(f"Không tìm thấy file audio: {audio_path}")
    if video_path is not None and not video_path.is_file():
        raise AudioError(f"Không tìm thấy file video: {video_path}")
    thresholds = load_yaml_data("thresholds.yaml")
    if cefr not in thresholds["levels"]:
        raise AudioError(f"Mức CEFR không hợp lệ: {cefr}")
    if not re.fullmatch(r"[A-Za-z0-9-]+", run_id):
        raise AudioError("Mã lượt chạy không hợp lệ.")

    temp = folder / ".pipeline" / f"tmp-audio-{run_id}"
    old = folder / ".pipeline" / f"audio-old-{run_id}"
    target = folder / "audio"
    sample_rate = 24000
    try:
        temp.mkdir(parents=True)
        wav = temp / "audio.wav"
        m4a = temp / "audio.m4a"
        if audio_path is None:
            assert video_path is not None
            extracted = temp / "extracted.wav"
            extract_audio_from_video(video_path, extracted, sample_rate=sample_rate)
            denoise_and_normalize(extracted, wav, sample_rate=sample_rate)
            extracted.unlink(missing_ok=True)
        else:
            denoise_and_normalize(audio_path, wav, sample_rate=sample_rate)
        encode_m4a(wav, m4a)
        lufs, peak = measure(m4a)
        # JSON.stringify bên web viết số nguyên không có .0; hash hai phía phải giống nhau.
        lufs = int(lufs) if lufs.is_integer() else lufs
        peak = int(peak) if peak.is_integer() else peak
        duration_ms = probe_duration_ms(wav)

        video_meta: dict | None = None
        if video_path is not None:
            mp4 = temp / "video.mp4"
            transcode_video_h264_720p(video_path, m4a, mp4)
            probed = probe_video_meta(mp4)
            if probed["codec"] != "h264" or probed["height"] > 720:
                raise AudioError(
                    f"Video sau chuyển mã không đạt chuẩn H.264 <= 720p ({probed['codec']} {probed['width']}x{probed['height']})."
                )
            video_meta = {"file": "video.mp4", **probed}

        aligned = aligner.align(wav, script=script, duration_ms=duration_ms)
        lines = [
            {
                "id": seg.id,
                "speaker": seg.speaker,
                "text": seg.text,
                "startMs": seg.start_ms,
                "endMs": seg.end_ms,
                "words": [{"t": w.t, "s": w.s, "e": w.e, "c": w.c} for w in seg.words],
            }
            for seg in aligned
        ]
        count = sum(len(line["words"]) for line in lines)
        wpm = speech_wpm(count, duration_ms, 0)
        low_conf_count = sum(
            1
            for line in lines
            for word in line["words"]
            if isinstance(word.get("c"), (int, float)) and word["c"] < LOW_CONFIDENCE_THRESHOLD
        )
        warnings = audio_warnings(
            cefr=cefr,
            duration_ms=duration_ms,
            wpm=wpm,
            lufs=lufs,
            true_peak=peak,
            thresholds=thresholds,
        )
        if video_meta is not None and video_meta["avOffsetMs"] > MAX_AV_OFFSET_MS:
            warnings.append({
                "code": "av_sync",
                "message": f"Độ lệch audio/video là {video_meta['avOffsetMs']} ms (vượt ngưỡng {MAX_AV_OFFSET_MS} ms).",
            })
        transcript = {
            "source": "original-recorded",
            "provider": provider,
            "voices": {},
            "ratePct": 0,
            "turnPauseMs": 0,
            "sentencePauseMs": 0,
            "sampleRate": sample_rate,
            "cefr": cefr,
            "wpmRange": thresholds["levels"][cefr]["wpm"],
            "scriptSha256": content_hash(script) if script is not None else None,
            "durationMs": duration_ms,
            "speechMs": duration_ms,
            "wordCount": count,
            "wpm": wpm,
            "lufs": lufs,
            "truePeak": peak,
            "characters": sum(len(line["text"]) for line in lines),
            "warnings": warnings,
            "lowConfidenceThreshold": LOW_CONFIDENCE_THRESHOLD,
            "lowConfidenceCount": low_conf_count,
            "lines": lines,
            "createdAt": now().astimezone(timezone.utc).isoformat().replace("+00:00", "Z"),
            "status": "draft",
        }
        if video_meta is not None:
            transcript["video"] = video_meta
        write_json_atomic(temp / "transcript.json", transcript)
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
            shutil.rmtree(old, ignore_errors=True)
        return transcript
    finally:
        if temp.exists():
            shutil.rmtree(temp)
