import { describe, expect, it } from "vitest";
import { rmsDb, noiseLevelDb, voiceLevelDb, detectLoopback, summarize, modeAvailability, deviceSnapshot, sameDevices, deviceChanged, changedDuringCheck, serializeCheck, parseCheck, micErrorKind, VOICE_CONSTRAINTS } from "./mic-check";
const result = summarize({ noiseFrames: [-60], voiceFrames: [-20], loopback: false });
const devices = { labels: "audioinput:Built-in Microphone" };
describe("mic check", () => {
  it("measures RMS and silence", () => {
    expect(rmsDb(Float32Array.from({ length: 1000 }, (_, i) => Math.sin(2 * Math.PI * i / 100)))).toBeCloseTo(-3.01, 2);
    expect(rmsDb(new Float32Array(20))).toBe(-100);
    expect(rmsDb(new Float32Array())).toBe(-100);
  });
  it("aggregates noise and top voice frames", () => {
    expect(noiseLevelDb([-50, -30, -40])).toBe(-40);
    expect(noiseLevelDb([-50, -30])).toBe(-40);
    expect(noiseLevelDb([])).toBe(-100);
    expect(voiceLevelDb([-10, -20, -30, -40, -50, -60, -70, -80, -90, -100])).toBe(-20);
    expect(voiceLevelDb([])).toBe(-100);
  });
  it("detects sustained loopback above the margin", () => {
    expect(detectLoopback([-60], [-40, -40, -40])).toBe(true);
    expect(detectLoopback([-60], [-40])).toBe(false);
    expect(detectLoopback([-60], [-45, -45])).toBe(false);
    expect(detectLoopback([], [-80, -80])).toBe(true);
  });
  it("summarizes all labels and the SNR boundary", () => {
    expect(result.label).toBe("good");
    expect(summarize({ noiseFrames: [-60], voiceFrames: [-45], loopback: false }).label).toBe("quiet");
    for (const snr of [14, 15]) expect(summarize({ noiseFrames: [-40], voiceFrames: [-40 + snr], loopback: false }).issues.includes("noisy")).toBe(snr === 14);
    const multi = summarize({ noiseFrames: [-30], voiceFrames: [-20], loopback: true });
    expect(multi.label).toBe("speaker");
    expect(multi.issues).toEqual(["speaker", "noisy"]);
  });
  it("locks only simultaneous modes for speakers", () => {
    for (const r of [null, result, { ...result, issues: ["noisy"] as const }]) expect(modeAvailability(r ? { ...r, issues: [...r.issues] } : null).shadowText.locked).toBe(false);
    const availability = modeAvailability({ ...result, issues: ["speaker"] });
    expect(availability.repeat.locked).toBe(false);
    expect(availability.shadowText.locked && availability.shadowBlind.locked && availability.shadowFull.locked).toBe(true);
  });
  it("compares audio identities with a hidden-id fallback", () => {
    expect(deviceSnapshot([{ kind: "videoinput", label: "Camera" }, { kind: "audioinput", label: "" }, { kind: "audiooutput", label: "Speakers" }])).toEqual({ labels: "audiooutput:Speakers" });
    expect(sameDevices(devices, devices)).toBe(true);
    expect(sameDevices(devices, { labels: "" })).toBe(true);
    expect(deviceChanged(devices, devices)).toBe(false);
    expect(deviceChanged(devices, { labels: "" })).toBe(true);
    expect(deviceChanged(devices, { labels: "audioinput:AirPods" })).toBe(true);
    expect(changedDuringCheck(devices, devices)).toBe(false);
    expect(changedDuringCheck(devices, { labels: "" })).toBe(false);
    expect(changedDuringCheck({ labels: "" }, devices)).toBe(false);
    expect(changedDuringCheck(devices, { labels: "audioinput:AirPods" })).toBe(true);
    expect(sameDevices(devices, { labels: "audioinput:AirPods" })).toBe(false);
  });
  it("validates stored results without throwing", () => {
    const raw = serializeCheck(result, devices, 42);
    expect(parseCheck(raw)).toEqual({ v: 1, result, devices, checkedAt: 42 });
    for (const bad of [null, "{", "null", "{}", JSON.stringify({ ...JSON.parse(raw), v: 2 }), JSON.stringify({ ...JSON.parse(raw), devices: {} }), JSON.stringify({ ...JSON.parse(raw), checkedAt: null })]) expect(parseCheck(bad)).toBeNull();
    for (const patch of [{ label: "invalid" }, { issues: ["invalid"] }, { noiseDb: null }, { voiceDb: "3" }, { snrDb: null }]) expect(parseCheck(serializeCheck({ ...result, ...patch } as typeof result, devices, 42))).toBeNull();
  });
  it("maps errors and enables voice processing", () => {
    expect(micErrorKind(new DOMException("x", "NotAllowedError"))).toBe("denied");
    expect(micErrorKind({ name: "NotFoundError" })).toBe("no-device");
    expect(micErrorKind("chuỗi")).toBe("error");
    expect(VOICE_CONSTRAINTS.echoCancellation === true && VOICE_CONSTRAINTS.noiseSuppression === true).toBe(true);
  });
});
