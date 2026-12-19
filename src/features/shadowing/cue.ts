/**
 * Phát tín hiệu âm thanh nhẹ ~120 ms ("đến lượt bạn") bằng Web Audio API.
 * Bắt mọi lỗi âm thầm để không bao giờ chặn luồng ghi âm khi trình duyệt hạn chế AudioContext.
 */
export async function playTurnCue(): Promise<void> {
  if (typeof window === "undefined") return;
  const AudioContextCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) return;

  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioContextCtor();
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    const now = ctx.currentTime;
    const durationSec = 0.12;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.setValueAtTime(880, now + 0.055);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.015);
    gain.gain.setValueAtTime(0.12, now + durationSec - 0.015);
    gain.gain.linearRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.01);

    await new Promise<void>((resolve) => {
      setTimeout(resolve, Math.round(durationSec * 1000) + 15);
    });
  } catch {
    // Bỏ qua lỗi âm thanh cue để không ảnh hưởng luồng ghi âm
  } finally {
    if (ctx && ctx.state !== "closed") {
      void ctx.close().catch(() => undefined);
    }
  }
}
