"""Các lệnh ffmpeg không đổi vị trí thời gian của mẫu."""

import json
import math
import re
import shutil
import subprocess
import tempfile
import wave
from pathlib import Path

from .audio import AudioError

MAX_AV_OFFSET_MS = 40


def require_ffmpeg() -> None:
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        raise AudioError("Không tìm thấy ffmpeg trong PATH; cài ffmpeg rồi thử lại.")


def write_wav(path: Path, pcm: bytes, sample_rate: int) -> None:
    with wave.open(str(path), "wb") as stream:
        stream.setnchannels(1)
        stream.setsampwidth(2)
        stream.setframerate(sample_rate)
        stream.writeframes(pcm)


def _run(args: list[str]) -> str:
    try:
        result = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-y", *args], capture_output=True,
                                text=True, encoding="utf-8", errors="replace", check=False)
    except OSError:
        raise AudioError("Không tìm thấy ffmpeg trong PATH; cài ffmpeg rồi thử lại.") from None
    if result.returncode:
        raise AudioError("ffmpeg lỗi: " + "\n".join(result.stderr.splitlines()[-4:]))
    return result.stderr


def normalize(src: Path, dst: Path, sample_rate: int) -> None:
    base = "loudnorm=I=-16:TP=-1.5:LRA=11"
    stderr = _run(["-i", str(src), "-af", base + ":print_format=json", "-f", "null", "-"])
    try:
        values = json.loads(stderr[stderr.rfind("{"):stderr.rfind("}") + 1])
        if not all(math.isfinite(float(values[key])) for key in ("input_i", "input_tp", "input_lra", "input_thresh", "target_offset")):
            raise ValueError()
    except (ValueError, KeyError, TypeError):
        raise AudioError("ffmpeg lỗi: không đo được độ lớn âm để chuẩn hóa.") from None
    measured = (f":measured_I={values['input_i']}:measured_TP={values['input_tp']}"
                f":measured_LRA={values['input_lra']}:measured_thresh={values['input_thresh']}"
                f":offset={values['target_offset']}:linear=true,aresample={sample_rate}")
    _run(["-i", str(src), "-af", base + measured, "-ar", str(sample_rate), "-ac", "1", "-c:a", "pcm_s16le", str(dst)])


def encode_m4a(src: Path, dst: Path) -> None:
    _run(["-i", str(src), "-c:a", "aac", "-b:a", "64k", "-ac", "1", "-movflags", "+faststart", str(dst)])


def measure(path: Path) -> tuple[float, float]:
    stderr = _run(["-nostats", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"])
    loudness = re.findall(r"^\s*I:\s+(-?[\d.]+) LUFS", stderr, re.MULTILINE)
    peaks = re.findall(r"^\s*Peak:\s+(-?[\d.]+) dBFS", stderr, re.MULTILINE)
    if not loudness or not peaks:
        raise AudioError("ffmpeg lỗi: không đọc được độ lớn âm hoặc đỉnh âm.")
    return float(loudness[-1]), float(peaks[-1])


def denoise_and_normalize(src: Path, dst: Path, sample_rate: int = 24000) -> None:
    """Khử ồn nền bằng highpass + afftdn rồi chuẩn hóa âm lượng về -16 LUFS."""
    with tempfile.TemporaryDirectory(prefix="noidi-denoise-") as tmp:
        denoised = Path(tmp) / "denoised.wav"
        _run([
            "-i", str(src),
            "-af", "highpass=f=80,afftdn",
            "-ac", "1",
            "-ar", str(sample_rate),
            "-c:a", "pcm_s16le",
            str(denoised),
        ])
        normalize(denoised, dst, sample_rate)


def probe_duration_ms(path: Path) -> int:
    """Đọc thời lượng file audio bằng ffprobe (trả về số nguyên mili giây)."""
    try:
        result = subprocess.run(
            [
                "ffprobe",
                "-v", "error",
                "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1",
                str(path),
            ],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            check=False,
        )
    except OSError:
        raise AudioError("Không tìm thấy ffprobe trong PATH; cài ffmpeg rồi thử lại.") from None
    if result.returncode:
        raise AudioError("ffprobe lỗi: " + "\n".join(result.stderr.splitlines()[-4:]))
    raw = result.stdout.strip()
    try:
        seconds = float(raw)
        if not math.isfinite(seconds) or seconds <= 0:
            raise ValueError()
    except ValueError:
        raise AudioError("ffprobe lỗi: không đọc được thời lượng audio hợp lệ.") from None
    return round(seconds * 1000)


def extract_audio_from_video(video_path: Path, dst_wav: Path, sample_rate: int = 24000) -> None:
    """Tách audio PCM mono từ file video."""
    _run([
        "-i", str(video_path),
        "-vn",
        "-ac", "1",
        "-ar", str(sample_rate),
        "-c:a", "pcm_s16le",
        str(dst_wav),
    ])


def transcode_video_h264_720p(video_src: Path, audio_m4a: Path, dst_mp4: Path) -> None:
    """Chuyển mã video H.264 tối đa 720p (giữ tỉ lệ, chia hết cho 2) và mux audio đã chuẩn hóa."""
    _run([
        "-i", str(video_src),
        "-i", str(audio_m4a),
        "-map", "0:v:0",
        "-map", "1:a:0",
        "-vf", "scale='min(1280,iw)':'min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "24",
        "-pix_fmt", "yuv420p",
        "-c:a", "copy",
        "-shortest",
        "-movflags", "+faststart",
        str(dst_mp4),
    ])


def probe_video_meta(path: Path) -> dict:
    """Đọc thông số video và độ lệch audio/video (ms) bằng ffprobe."""
    try:
        result = subprocess.run(
            [
                "ffprobe",
                "-v", "error",
                "-show_streams",
                "-show_format",
                "-of", "json",
                str(path),
            ],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            check=False,
        )
    except OSError:
        raise AudioError("Không tìm thấy ffprobe trong PATH; cài ffmpeg rồi thử lại.") from None
    if result.returncode:
        raise AudioError("ffprobe lỗi: " + "\n".join(result.stderr.splitlines()[-4:]))
    try:
        payload = json.loads(result.stdout)
        streams = payload.get("streams") or []
        v_stream = next((s for s in streams if s.get("codec_type") == "video"), None)
        a_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)
        if v_stream is None or a_stream is None:
            raise AudioError("File video phải có cả luồng hình ảnh và luồng âm thanh.")
        codec = str(v_stream.get("codec_name") or "").lower()
        width = int(v_stream["width"])
        height = int(v_stream["height"])
        seconds = float(payload["format"]["duration"])
        if width <= 0 or height <= 0 or not math.isfinite(seconds) or seconds <= 0:
            raise ValueError()
        v_start = float(v_stream.get("start_time") or 0)
        a_start = float(a_stream.get("start_time") or 0)
        if not math.isfinite(v_start) or not math.isfinite(a_start):
            raise ValueError()
    except AudioError:
        raise
    except (ValueError, KeyError, TypeError):
        raise AudioError("ffprobe lỗi: không đọc được thông số video hợp lệ.") from None
    return {
        "codec": codec,
        "width": width,
        "height": height,
        "durationMs": round(seconds * 1000),
        "avOffsetMs": abs(round((v_start - a_start) * 1000)),
    }
