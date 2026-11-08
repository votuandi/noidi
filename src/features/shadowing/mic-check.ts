export type MicIssue = "speaker" | "quiet" | "noisy";
export type MicLabel = "good" | MicIssue;
export type ShadowMode = "repeat" | "shadowText" | "shadowBlind" | "shadowFull";
export const SHADOW_MODES: readonly ShadowMode[] = ["repeat", "shadowText", "shadowBlind", "shadowFull"];
export interface MicCheckResult { label: MicLabel; issues: MicIssue[]; noiseDb: number; voiceDb: number; snrDb: number }
export interface DeviceSnapshot { labels: string }
export interface StoredCheck { v: 1; result: MicCheckResult; devices: DeviceSnapshot; checkedAt: number }
export const MIC_CHECK = { noiseMs: 2000, voiceMs: 4000, frameMs: 50, minSnrDb: 15, minVoiceDb: -40, floorDb: -100, beep: { hz: 1000, pulses: 3, pulseMs: 150, gapMs: 250, gain: 0.25, baselineMs: 300, tailMs: 500 }, loopbackMarginDb: 15, loopbackMinFrames: 2 } as const;
export const VOICE_CONSTRAINTS: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
export const LOOPBACK_CONSTRAINTS: MediaTrackConstraints = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
export const STORAGE_KEY = "noidi:mic-check:v1";
export function rmsDb(samples: Float32Array): number {
  if (!samples.length) return MIC_CHECK.floorDb;
  return Math.max(MIC_CHECK.floorDb, 10 * Math.log10(samples.reduce((sum, n) => sum + n * n, 0) / samples.length));
}
export function noiseLevelDb(frames: number[]): number {
  if (!frames.length) return MIC_CHECK.floorDb;
  const sorted = [...frames].sort((a, b) => a - b), mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
export function voiceLevelDb(frames: number[]): number {
  if (!frames.length) return MIC_CHECK.floorDb;
  const top = [...frames].sort((a, b) => b - a).slice(0, Math.ceil(frames.length * 0.3));
  return top.reduce((a, b) => a + b, 0) / top.length;
}
export function detectLoopback(baselineDb: number[], windowDb: number[]): boolean {
  const ref = baselineDb.length ? Math.max(...baselineDb) : MIC_CHECK.floorDb;
  return windowDb.filter(n => n > ref + MIC_CHECK.loopbackMarginDb).length >= MIC_CHECK.loopbackMinFrames;
}
export function summarize(input: { noiseFrames: number[]; voiceFrames: number[]; loopback: boolean }): MicCheckResult {
  const noise = noiseLevelDb(input.noiseFrames), voice = voiceLevelDb(input.voiceFrames), snr = voice - noise;
  const issues: MicIssue[] = [];
  if (input.loopback) issues.push("speaker");
  if (voice < MIC_CHECK.minVoiceDb) issues.push("quiet");
  if (snr < MIC_CHECK.minSnrDb) issues.push("noisy");
  return { label: issues[0] ?? "good", issues, noiseDb: Math.round(noise), voiceDb: Math.round(voice), snrDb: Math.round(snr) };
}
export function modeAvailability(result: MicCheckResult | null): Record<ShadowMode, { locked: boolean }> {
  return Object.fromEntries(SHADOW_MODES.map(mode => [mode, { locked: mode !== "repeat" && result?.issues.includes("speaker") === true }])) as Record<ShadowMode, { locked: boolean }>;
}
// So theo tên thiết bị, không theo deviceId: Safari và hồ sơ trình duyệt tạm (Playwright) đổi deviceId mỗi lần tải trang.
export function deviceSnapshot(devices: readonly Pick<MediaDeviceInfo, "kind" | "label">[]): DeviceSnapshot {
  const audio = devices.filter(d => d.kind === "audioinput" || d.kind === "audiooutput");
  return { labels: audio.filter(d => d.label).map(d => `${d.kind}:${d.label}`).sort().join("|") };
}
// Chưa có quyền micro (quyền không được lưu, Safari sau khi tải lại), trình duyệt ẩn tên thiết bị:
// không so được nên giữ kết quả; đổi thiết bị trong lúc trang mở vẫn bắt được qua sự kiện devicechange.
export function sameDevices(stored: DeviceSnapshot, current: DeviceSnapshot): boolean { return current.labels === "" || stored.labels === current.labels; }
// Có sự kiện devicechange: không xác minh được (tên bị ẩn) thì coi như đã đổi — bắt kiểm lại an toàn hơn giữ kết quả cũ.
export function deviceChanged(stored: DeviceSnapshot, current: DeviceSnapshot): boolean { return current.labels === "" || stored.labels !== current.labels; }
// Trong một lượt kiểm: chỉ kết luận đã đổi khi cả hai lần đều thấy tên thiết bị; không so được thì vẫn lưu kết quả.
export function changedDuringCheck(before: DeviceSnapshot, after: DeviceSnapshot): boolean { return before.labels !== "" && after.labels !== "" && before.labels !== after.labels; }
export function serializeCheck(result: MicCheckResult, devices: DeviceSnapshot, now: number): string { return JSON.stringify({ v: 1, result, devices, checkedAt: now }); }
export function parseCheck(raw: string | null): StoredCheck | null {
  try {
    if (!raw) return null;
    const value = JSON.parse(raw);
    const r = value?.result;
    if (value?.v !== 1 || !r || !["good", "speaker", "quiet", "noisy"].includes(r.label) || !Array.isArray(r.issues) || !r.issues.every((i: unknown) => i === "speaker" || i === "quiet" || i === "noisy") || ![r.noiseDb, r.voiceDb, r.snrDb, value.checkedAt].every(n => typeof n === "number" && Number.isFinite(n)) || typeof value.devices?.labels !== "string") return null;
    return value;
  } catch { return null; }
}
export function micErrorKind(error: unknown): "denied" | "no-device" | "error" {
  const name = typeof error === "object" && error !== null && "name" in error ? error.name : null;
  if (["NotAllowedError", "SecurityError", "PermissionDeniedError"].includes(String(name))) return "denied";
  if (["NotFoundError", "DevicesNotFoundError", "OverconstrainedError"].includes(String(name))) return "no-device";
  return "error";
}
