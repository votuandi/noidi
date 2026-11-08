---
id: E05-US01
status: implemented
implementer: codex
updated: 2026-11-08
pr: https://github.com/votuandi/noidi/pull/20
---

# Cooking · E05-US01 · Kiểm tra micro và tai nghe

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:** hàm thuần đo mức âm/SNR/phát hiện bíp/dấu thiết bị/lưu phiên + unit test; hook Web Audio `useMicCheck`; component `ShadowingStep` (kiểm tra micro + danh sách chế độ có trạng thái khóa); gắn vào trang học và trang xem trước admin; e2e.

**Không làm:** chế độ shadow thật, ghi WAV, chấm điểm, thanh bước bài học, DB, API, analytics. Không sửa `src/features/player/**`, `src/content/player.ts` (story khác đang sửa song song).

## 2. Chuẩn bị

Không có gói npm, biến môi trường, migration mới. Dùng `lucide-react`, `motion/react` đã có.

Sự thật đã kiểm:

- Không có thanh bước bài học; trang học `src/app/(app)/lesson/[slug]/learn/page.tsx` và xem trước `src/app/admin/lessons/[slug]/preview/page.tsx` là hai chỗ gắn.
- `Button` (`src/components/ui/button.tsx`) nhận `tone`, `onClick`, `disabled`, `className`, `children`; tone hợp lệ ở `src/components/ui/button-tones.ts`.
- `StateNotice` (`src/features/admin/components/state-notice.tsx`) nhận `tone: "info" | "error"`, `action`.
- Chrome trong Playwright: cờ `--use-fake-ui-for-media-stream` tự cho phép micro, `--use-fake-device-for-media-stream` cấp micro giả phát tiếng bíp định kỳ (nhãn kết quả với micro giả không xác định trước).

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `src/features/shadowing/mic-check.ts` | tạo | Hằng số, hàm thuần | 1 |
| `src/features/shadowing/mic-check.test.ts` | tạo | Unit test | 1 |
| `src/content/shadowing.ts` | tạo | Chuỗi giao diện | 2 |
| `src/features/shadowing/use-mic-check.ts` | tạo | Hook Web Audio | 3 |
| `src/features/shadowing/components/mic-check-panel.tsx` | tạo | Giao diện theo pha | 4 |
| `src/features/shadowing/components/shadowing-step.tsx` | tạo | Khối bước Shadowing + danh sách chế độ | 4 |
| `src/app/(app)/lesson/[slug]/learn/page.tsx` | sửa | Gắn `ShadowingStep` | 5 |
| `src/app/admin/lessons/[slug]/preview/page.tsx` | sửa | Gắn `ShadowingStep` | 5 |
| `tests/e2e/e05-us01-mic-check.spec.ts` | tạo | E2E | 6 |
| `docs/context/architecture.md` | sửa | Một dòng về `src/features/shadowing/` | 6 |

## 4. Dữ liệu

Không có bảng. `sessionStorage["noidi:mic-check:v1"]` chứa JSON `StoredCheck` (bước 1).

## 5. API / hợp đồng

Không có.

## 6. UI spec

### Khối "Shadowing" — dưới player ở `/lesson/[slug]/learn` và `/admin/lessons/[slug]/preview`

```
┌ section rounded-3xl bg-mist p-5 (sm:p-8) ┐
│ Shadowing                       (h2)     │
│ ┌ panel rounded-2xl bg-white p-5 ──────┐ │
│ │ (Mic) Kiểm tra micro và tai nghe     │ │
│ │ giải thích…                          │ │
│ │ [ Kiểm tra micro ]                   │ │
│ └──────────────────────────────────────┘ │
│ Chế độ luyện                    (h3)     │
│ ┌ mode ┐ ┌ mode ┐  (1 cột; sm: 2 cột)    │
└──────────────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Khối | `<section aria-labelledby="shadowing-heading">`, `flex flex-col gap-6 rounded-3xl bg-mist p-5 sm:p-8`; h2 `font-display text-2xl font-bold text-ink` |
| Panel | `rounded-2xl border border-ink/10 bg-white p-5 flex flex-col gap-4`; tiêu đề panel `text-lg font-semibold text-ink` có icon `Mic` `size-5 text-azure`; giải thích `text-base text-ink-soft`; chú thích `text-sm text-ink-soft` |
| Nút | `Button` tone `blue` cho "Kiểm tra micro"/"Thử lại"; tone `outlineInk` cho "Kiểm tra lại" ở trạng thái kết quả; 375 px: `w-full sm:w-auto` |
| Tiến độ (đang kiểm tra) | `<ol>` 3 mục `flex flex-col gap-2 text-sm`; mục hiện tại `font-semibold text-ink`, mục xong có icon `Check` `text-good`, mục chưa tới `text-ink-soft`; hướng dẫn hiện tại trong `<p role="status" aria-live="polite">` `text-base text-ink`; câu mẫu `<p lang="en" className="text-lg font-semibold text-ink">` |
| Đồng hồ mức âm | `<div role="meter" aria-label="Mức âm micro" aria-valuemin={0} aria-valuemax={100} aria-valuenow={n}>` nền `h-2 rounded-full bg-mist overflow-hidden`, phần đầy `h-full rounded-full bg-azure transition-[width] duration-75 motion-reduce:transition-none` với `style={{ width: \`${n}%\` }}` |
| Kết quả | Hàng nhãn: icon `size-6` + `<p className="font-display text-xl font-bold text-ink">`; Tốt `CircleCheck text-good`; Ồn `AudioLines text-warn`; Nhỏ quá `Volume1 text-warn`; Đang dùng loa `Speaker text-bad`. Dưới: chỉ số `text-sm text-ink-soft`. Danh sách vấn đề `<ul className="flex flex-col gap-3">`, mỗi mục: `<p className="font-semibold text-ink">` + `<p className="text-sm text-ink-soft">`. Xuất hiện bằng `motion.div` opacity 0→1, y 8→0, 0.3 s, ease `[0.22, 1, 0.36, 1]`; `useReducedMotion()` true → `initial={false}` |
| Lỗi / bị từ chối / thiết bị đổi | `StateNotice` (`error` cho từ chối, không có micro, không hỗ trợ, lỗi; `info` cho thiết bị đổi) với nút trong `action` |
| Danh sách chế độ | h3 `text-lg font-semibold text-ink`; `<ul className="grid gap-3 sm:grid-cols-2">`; mỗi `<li>` `flex flex-col gap-2 rounded-2xl border border-ink/10 bg-white p-4`; tên `font-semibold text-ink`, mô tả `text-sm text-ink-soft`; nhãn trạng thái `self-start inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold`: mở → `bg-mist text-ink` "Sắp có"; khóa → `bg-bad/10 text-ink` + icon `Lock size-3.5 text-bad` "Khóa: cần tai nghe" |
| Responsive | 375: một cột, nút rộng 100%; ≥ 640 (`sm`): danh sách chế độ 2 cột, nút tự rộng; 1280: như 768 (khung cha `max-w-3xl`) |
| A11y | Icon `aria-hidden`; nhãn kết quả có chữ (không chỉ màu); mọi nút ≥ 44 px (Button đã cao 52 px); thứ tự tab: nút trong panel rồi hết |

Chữ trên giao diện — đặt trong `src/content/shadowing.ts` đúng nguyên văn:

- heading `Shadowing`; panelTitle `Kiểm tra micro và tai nghe`
- intro `Shadowing cần micro để nghe bạn nói. App sẽ xin quyền micro, đo tiếng ồn xung quanh, nghe giọng bạn và phát một tiếng bíp ngắn để biết bạn đang dùng loa hay tai nghe. Mất khoảng 10 giây, âm thanh không được ghi lại hay gửi đi.`
- tip `Nên đeo tai nghe: điểm chính xác hơn và mở được mọi chế độ.`
- start `Kiểm tra micro`; retry `Thử lại`; recheck `Kiểm tra lại`
- requesting `Đang xin quyền micro… Chọn “Cho phép” trên trình duyệt.`
- steps: `Giữ im lặng 2 giây`, `Đọc to một câu`, `Nghe tiếng bíp`
- noise `Giữ im lặng, đang đo tiếng ồn xung quanh…`; voice `Đọc to câu này:`; beep `Đang phát tiếng bíp, giữ im lặng…`
- sentence `Could you send me the updated report by Friday?`
- meter `Mức âm micro`
- labels: good `Tốt`, noisy `Ồn`, quiet `Nhỏ quá`, speaker `Đang dùng loa`
- metrics `(snr, noise) => \`Tín hiệu/nhiễu ${snr} dB · Ồn nền ${noise} dBFS\``
- goodText `Micro sẵn sàng. Bạn có thể bắt đầu shadowing.`
- issues:
  - speaker: `Micro thu được tiếng bíp từ loa.` / `Đeo tai nghe (có dây hoặc Bluetooth) rồi bấm Kiểm tra lại. Khi dùng loa, chỉ chế độ Nghe – nhắc lại được mở.`
  - quiet: `Giọng bạn thu vào quá nhỏ.` / `Nói to hơn, đưa micro lại gần miệng hoặc chọn đúng micro trong cài đặt trình duyệt.`
  - noisy: `Tiếng ồn xung quanh lớn so với giọng nói.` / `Chuyển tới chỗ yên tĩnh hơn hoặc dùng tai nghe có micro. Bạn vẫn học tiếp được, nhưng điểm có thể thấp hơn thực tế.`
- remembered `Kết quả được nhớ đến khi bạn đóng tab.`
- stale `Thiết bị âm thanh vừa thay đổi. Kiểm tra lại để kết quả chính xác.`
- denied `Bạn đã chặn quyền micro nên chưa luyện nói được.`; deniedHow `Cách bật lại:`; guides (tên trình duyệt in đậm):
  - `Chrome (máy tính, Android)` — `bấm biểu tượng cài đặt trang cạnh thanh địa chỉ → Micro → Cho phép, rồi tải lại trang.`
  - `Safari (Mac)` — `menu Safari → Cài đặt cho trang web này → Micro → Cho phép, rồi tải lại trang.`
  - `Safari (iPhone, iPad)` — `bấm “Aa” trên thanh địa chỉ → Cài đặt trang web → Micro → Cho phép. Không thấy thì vào Cài đặt → Safari → Micro.`
- noDevice `Không tìm thấy micro. Cắm tai nghe có micro hoặc kiểm tra micro trong cài đặt máy, rồi bấm Thử lại.`
- unavailable `Trình duyệt này không cho dùng micro. Mở NóiĐi bằng Chrome hoặc Safari bản mới qua địa chỉ https.`
- error `Không kiểm tra được micro. Đóng ứng dụng khác đang dùng micro rồi thử lại.`
- modesTitle `Chế độ luyện`; soon `Sắp có`; locked `Khóa: cần tai nghe`
- lockedNote `Đang dùng loa: các chế độ nói đồng thời bị khóa để micro không thu lại tiếng của bài. Nghe – nhắc lại vẫn dùng được.` (`text-sm text-ink-soft`, chỉ hiện khi khóa)
- modes: `repeat` `Nghe – nhắc lại` / `Phát một câu, tự dừng, bạn nói lại`; `shadowText` `Shadow có chữ` / `Nói đồng thời với audio, chữ sáng theo từ`; `shadowBlind` `Shadow không chữ` / `Nói đồng thời, ẩn transcript`; `shadowFull` `Shadow cả đoạn` / `Nói liền một mạch cả bài`

## 7. Các bước thực hiện

### Bước 1 — Hàm thuần và unit test

- [x] Xong
- **File:** `src/features/shadowing/mic-check.ts`, `mic-check.test.ts` (tạo). Không `"use client"`, không đụng DOM.
- **Tạo ra:**

```ts
export type MicIssue = "speaker" | "quiet" | "noisy";
export type MicLabel = "good" | MicIssue;
export type ShadowMode = "repeat" | "shadowText" | "shadowBlind" | "shadowFull";
export const SHADOW_MODES: readonly ShadowMode[]; // đúng thứ tự trên
export interface MicCheckResult { label: MicLabel; issues: MicIssue[]; noiseDb: number; voiceDb: number; snrDb: number }
export interface DeviceSnapshot { ids: string; counts: string }
export interface StoredCheck { v: 1; result: MicCheckResult; devices: DeviceSnapshot; checkedAt: number }
export const MIC_CHECK: { noiseMs: 2000; voiceMs: 4000; frameMs: 50; minSnrDb: 15; minVoiceDb: -40; floorDb: -100;
  beep: { hz: 1000; pulses: 3; pulseMs: 150; gapMs: 250; gain: 0.25; baselineMs: 300; tailMs: 500 };
  loopbackMarginDb: 15; loopbackMinFrames: 2 };
export const VOICE_CONSTRAINTS: MediaTrackConstraints;    // { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
export const LOOPBACK_CONSTRAINTS: MediaTrackConstraints; // cả ba false
export const STORAGE_KEY = "noidi:mic-check:v1";
export function rmsDb(samples: Float32Array): number;           // 20·log10(RMS), không nhỏ hơn floorDb; mảng rỗng/toàn 0 → floorDb
export function noiseLevelDb(frames: number[]): number;         // trung vị; rỗng → floorDb
export function voiceLevelDb(frames: number[]): number;         // trung bình của ceil(30%) khung lớn nhất (ít nhất 1); rỗng → floorDb
export function detectLoopback(baselineDb: number[], windowDb: number[]): boolean; // ref = max(baseline) (rỗng → floorDb); đếm khung window > ref + loopbackMarginDb; ≥ loopbackMinFrames → true
export function summarize(input: { noiseFrames: number[]; voiceFrames: number[]; loopback: boolean }): MicCheckResult;
export function modeAvailability(result: MicCheckResult | null): Record<ShadowMode, { locked: boolean }>;
export function deviceSnapshot(devices: readonly Pick<MediaDeviceInfo, "kind" | "deviceId">[]): DeviceSnapshot;
export function sameDevices(stored: DeviceSnapshot, current: DeviceSnapshot): boolean;
export function serializeCheck(result: MicCheckResult, devices: DeviceSnapshot, now: number): string;
export function parseCheck(raw: string | null): StoredCheck | null;
export function micErrorKind(error: unknown): "denied" | "no-device" | "error";
```

- **Quy tắc:**
  - `summarize`: `noiseDb = noiseLevelDb`, `voiceDb = voiceLevelDb`, `snrDb = voiceDb − noiseDb`; ba số làm tròn `Math.round`. `issues` theo thứ tự: `speaker` nếu `loopback`; `quiet` nếu `voiceDb < minVoiceDb`; `noisy` nếu `snrDb < minSnrDb`. `label = issues[0] ?? "good"`.
  - `modeAvailability`: `locked = mode !== "repeat" && result?.issues.includes("speaker") === true`. `quiet`/`noisy` không khóa gì.
  - `deviceSnapshot`: chỉ lấy `audioinput`, `audiooutput`. `ids` = các `${kind}:${deviceId}` có `deviceId` khác rỗng, sắp xếp, nối `|`. `counts` = `audioinput=<n>,audiooutput=<m>`.
  - `sameDevices`: `current.ids === ""` (trình duyệt chưa cấp quyền ẩn id) → so `counts`; ngược lại so `ids`.
  - `parseCheck`: `null`, JSON hỏng, `v !== 1`, `label`/`issues` không thuộc tập hợp lệ, số không hữu hạn, thiếu `devices.ids`/`counts` dạng chuỗi → `null`. Không ném lỗi.
  - `micErrorKind`: `name` (đọc qua thu hẹp `unknown`) là `NotAllowedError`, `SecurityError`, `PermissionDeniedError` → `denied`; `NotFoundError`, `DevicesNotFoundError`, `OverconstrainedError` → `no-device`; còn lại → `error`.
- **Test (`mic-check.test.ts`, Vitest):** rmsDb (sóng sin biên độ 1 → ≈ −3 dB; toàn 0 → −100); noiseLevelDb trung vị số lẻ/chẵn; voiceLevelDb lấy top 30%; detectLoopback true khi 3 khung vượt 20 dB, false khi chỉ 1 khung, false khi không vượt margin, baseline rỗng; summarize cho đủ 4 nhãn và trường hợp nhiều vấn đề (speaker + noisy → label speaker, issues cả hai); SNR = 14 → noisy, 15 → không; modeAvailability null/speaker/noisy; deviceSnapshot bỏ videoinput và id rỗng; sameDevices cả 2 nhánh + đổi tai nghe (id khác) → false; serialize → parse khứ hồi; parseCheck các ca hỏng; micErrorKind với `new DOMException("x", "NotAllowedError")`, `{ name: "NotFoundError" }`, `"chuỗi"`; `VOICE_CONSTRAINTS.echoCancellation === true && noiseSuppression === true`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test types` → đạt.
- **AC:** SNR, loa → khóa, lưu phiên/đổi thiết bị, constraints.

### Bước 2 — Chuỗi giao diện

- [x] Xong
- **File:** `src/content/shadowing.ts` (tạo): `export const shadowingCopy = { … }` theo mục 6, khóa đặt đúng tên trong danh sách (labels/issues/modes là object theo `MicLabel`/`MicIssue`/`ShadowMode`; metrics là hàm; guides là mảng `{ browser, steps }`). Kiểu `satisfies` để TS bắt thiếu khóa: dùng type từ bước 1.
- **Kiểm tra:** `node scripts/agents/verify.mjs types`.

### Bước 3 — Hook `useMicCheck`

- [x] Xong
- **File:** `src/features/shadowing/use-mic-check.ts` (tạo, `"use client"`).
- **Dùng:** mọi thứ từ bước 1.
- **Tạo ra:**

```ts
export type MicPhase = "idle" | "requesting" | "noise" | "voice" | "beep" | "done" | "stale" | "denied" | "no-device" | "unavailable" | "error";
export function useMicCheck(): { phase: MicPhase; result: MicCheckResult | null; level: number /* 0–100 */; start: () => void };
```

- **Khi mount** (effect): đọc `sessionStorage.getItem(STORAGE_KEY)` trong try/catch → `parseCheck`. Có kết quả → `enumerateDevices()` → `sameDevices` đúng thì `phase "done"` + result; sai thì xóa khóa, `phase "stale"`. Không có `navigator.mediaDevices?.getUserMedia` → `phase "unavailable"`. Đăng ký `navigator.mediaDevices` `devicechange`: khi không đang chạy và đang có kết quả lưu, lấy snapshot mới; khác snapshot đã lưu → xóa khóa, `result null`, `phase "stale"`. Cleanup gỡ listener.
- **`start()`** (gọi trong handler click; không `await` trước khi tạo `AudioContext`):
  1. Tạm dừng mọi `document.querySelectorAll("audio")` (`pause()`), để audio bài không lọt vào phép thử bíp.
  2. `const ctx = new AudioContext()`; `void ctx.resume()`. `phase "requesting"`.
  3. `getUserMedia({ audio: VOICE_CONSTRAINTS })`; lỗi → `micErrorKind` → phase tương ứng, dọn dẹp, dừng.
  4. `MediaStreamSource → AnalyserNode` (`fftSize 2048`), **không** nối tới `destination`. `phase "noise"`: mỗi `frameMs` đọc `getFloatTimeDomainData` → `rmsDb`, lưu khung, cập nhật `level = clamp(round((db + 70) / 70 × 100), 0, 100)`, trong `noiseMs`. Rồi `phase "voice"` tương tự trong `voiceMs`.
  5. Dừng mọi track luồng 1 **trước khi** mở luồng 2 (iOS tắt tiếng track cũ). `getUserMedia({ audio: LOOPBACK_CONSTRAINTS })`. Analyser mới `fftSize 2048`, `smoothingTimeConstant 0`. `phase "beep"`, `level 0`. Bin = `Math.round(hz × fftSize / ctx.sampleRate)`; giá trị khung = max của bin−1..bin+1 từ `getFloatFrequencyData` (−Infinity → floorDb). Đo `baselineMs` → baseline. Rồi lập lịch `pulses` xung `OscillatorNode` sin `hz` qua `GainNode` (ramp tuyến tính 10 ms lên `gain`/xuống 0 để không lách cách) tới `ctx.destination`, xung cách nhau `pulseMs + gapMs`; đo khung trong suốt `pulses×pulseMs + (pulses−1)×gapMs + tailMs` → window. `loopback = detectLoopback(baseline, window)`.
  6. Dừng track luồng 2, `ctx.close()`. `summarize(...)` → lấy `deviceSnapshot(await enumerateDevices())` → `sessionStorage.setItem(STORAGE_KEY, serializeCheck(...))` trong try/catch (lỗi bỏ qua) → `phase "done"`.
- **Dọn dẹp:** giữ stream/ctx/timer trong ref; một `runId` ref tăng mỗi lần `start` và khi unmount; mọi vòng chờ kiểm `runId` còn khớp, không khớp thì dừng track, đóng ctx, thoát im lặng. Unmount → dừng mọi track, đóng ctx, xóa timer. Lỗi bất ngờ ở bước 4–6 → `phase "error"` và dọn dẹp. `start()` khi đang chạy (`requesting`…`beep`) → bỏ qua.
- **Skill:** `react-best-practices`: `rerender-use-ref-transient-values` (stream/ctx/khung đo để trong ref, chỉ `level`/`phase` vào state), `client-event-listeners` (gỡ listener khi unmount).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types lint`.
- **AC:** tất cả; trọng tâm review: dọn dẹp, AudioContext tạo trong cử chỉ, sessionStorage lỗi, không có micro, audio bài đang phát.

### Bước 4 — Component

- [x] Xong
- **File:** `src/features/shadowing/components/mic-check-panel.tsx` (`"use client"` không cần — nhận props từ cha client; vẫn để `"use client"` vì dùng `motion`): `export function MicCheckPanel({ phase, result, level, onStart }: { phase: MicPhase; result: MicCheckResult | null; level: number; onStart: () => void })` — hiển thị theo mục 6: `idle` → giới thiệu + tip + nút start; `requesting` → `<p role="status">`; `noise`/`voice`/`beep` → `<ol>` 3 bước + hướng dẫn + câu mẫu (chỉ ở `voice`) + đồng hồ mức âm (ẩn ở `beep`); `done` → kết quả (nhãn, metrics, mỗi issue một mục; không có issue → goodText), nút "Kiểm tra lại", câu remembered; `stale` → `StateNotice info` + nút "Kiểm tra lại"; `denied` → `StateNotice error` (denied + deniedHow + `<ul>` guides, tên trình duyệt `<strong>`) + nút "Thử lại"; `no-device`/`error` → `StateNotice error` + "Thử lại"; `unavailable` → `StateNotice error` không nút. Mọi nút gọi `onStart`.
- **File:** `src/features/shadowing/components/shadowing-step.tsx` (`"use client"`): `export function ShadowingStep()` gọi `useMicCheck()`, render section mục 6 với `MicCheckPanel` và danh sách chế độ từ `SHADOW_MODES` + `modeAvailability(phase === "done" ? result : null)`; hiện `lockedNote` khi có chế độ khóa.
- **Skill:** `composition-patterns`: `architecture-avoid-boolean-props` (một prop `phase` thay vì nhiều cờ); `react-best-practices`: `rendering-conditional-render` (dùng toán tử ba ngôi, không `&&` với số).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types lint`.

### Bước 5 — Gắn vào trang

- [ ] Xong
- **File:** `src/app/(app)/lesson/[slug]/learn/page.tsx` — ngay sau `<LearnerPlayer lesson={result.lesson} initialMs={result.positionMs} />` thêm `<ShadowingStep />`.
- **File:** `src/app/admin/lessons/[slug]/preview/page.tsx` — trong nhánh `result.lesson ?`, ngay sau `<LessonPlayer lesson={result.lesson} />` thêm `<ShadowingStep />`.
- Hai trang vẫn là server component; chỉ thêm import + một phần tử.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types lint build`.

### Bước 6 — E2E và tài liệu

- [x] Xong
- **File:** `tests/e2e/e05-us01-mic-check.spec.ts` (tạo). Mẫu đăng nhập/quyền admin: `tests/e2e/e03-us04-player.spec.ts` (`loginWithCode`, `uniqueEmail`, `runAdminRole`). Slug `standup-delay-b1`. Đầu file: `test.use({ viewport: { width: 375, height: 800 }, launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] } })`, `test.setTimeout(90_000)`. Khối Shadowing tìm bằng `page.getByRole("region", { name: "Shadowing" })`.
- **Ca:**
  1. `kiểm tra xong dưới 15 giây, xin micro có khử vang/khử ồn, tắt micro sau khi xong, nhớ trong phiên` — `addInitScript` bọc `navigator.mediaDevices.getUserMedia` ghi `constraints` vào `window.__gum` và stream vào `window.__streams` rồi gọi bản gốc. Bấm "Kiểm tra micro", đo thời gian tới khi một trong 4 nhãn hiện (regex `^(Tốt|Ồn|Nhỏ quá|Đang dùng loa)$`) < 15 000 ms. Kiểm `__gum[0].audio.echoCancellation === true`, `noiseSuppression === true`; mọi track trong `__streams` `readyState === "ended"`. `page.reload()` → nhãn hiện lại ngay, có nút "Kiểm tra lại", không gọi `getUserMedia` mới (`__gum` rỗng sau reload).
  2. `đổi thiết bị thì yêu cầu kiểm tra lại` — chạy kiểm tra xong; `page.evaluate` thay `navigator.mediaDevices.enumerateDevices` bằng hàm trả thêm một `audioinput` id `"e2e-headset"` rồi `dispatchEvent(new Event("devicechange"))` → thấy chữ stale.
  3. `đang dùng loa thì khóa shadow đồng thời, Nghe – nhắc lại vẫn mở` — chạy kiểm tra xong; đọc `sessionStorage[STORAGE_KEY]`, sửa `result.label = "speaker"`, `result.issues = ["speaker"]`, ghi lại, `reload` → thấy "Đang dùng loa", 3 mục chế độ shadow chứa "Khóa: cần tai nghe", mục "Nghe – nhắc lại" chứa "Sắp có" và không chứa "Khóa".
  4. `từ chối quyền thì hiện hướng dẫn Chrome và Safari` — `addInitScript` cho `getUserMedia` reject `new DOMException("denied", "NotAllowedError")`; bấm → thấy chữ denied, "Chrome (máy tính, Android)", "Safari (Mac)", "Safari (iPhone, iPad)", nút "Thử lại".
  5. `không có micro thì báo rõ` — reject `NotFoundError` → thấy chữ noDevice.
  6. `admin xem trước có bước kiểm tra micro` — cấp quyền admin, mở `/admin/lessons/standup-delay-b1/preview` → region "Shadowing" có nút "Kiểm tra micro"; `finally` thu quyền.
- **File:** `docs/context/architecture.md` — thêm vào mục Hiện trạng repo một gạch: `- Shadowing \`src/features/shadowing/\`: \`ShadowingStep\` (kiểm tra micro + danh sách chế độ, khóa shadow đồng thời khi dùng loa) gắn dưới player ở trang học và xem trước admin; hàm thuần trong \`mic-check.ts\`; kết quả lưu \`sessionStorage\`, đổi thiết bị thì kiểm tra lại.`
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types lint` (e2e do điều phối viên chạy).

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca |
| --- | --- | --- | --- |
| SNR, cảnh báo, vẫn học tiếp | unit | `mic-check.test.ts` | summarize, ngưỡng 14/15, modeAvailability noisy |
| Loa → nhãn + khóa shadow, repeat mở | unit + e2e | `mic-check.test.ts`, spec ca 3 | detectLoopback, modeAvailability |
| Từ chối quyền → hướng dẫn Chrome/Safari | e2e | spec ca 4 | |
| Lưu phiên; đổi thiết bị → kiểm lại | unit + e2e | spec ca 1, 2 | sameDevices, parseCheck |
| `echoCancellation`, `noiseSuppression` | unit + e2e | spec ca 1 | |
| Xong trong 15 giây | e2e | spec ca 1 | |
| Dọn dẹp track | e2e | spec ca 1 | |
| sessionStorage hỏng | unit | parseCheck | |
| Không có micro | unit + e2e | micErrorKind, spec ca 5 | |
| AudioContext trong cử chỉ; audio bài đang phát | review code | — | |
| Admin xem trước | e2e | spec ca 6 | |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
```

Ngoài sandbox (điều phối viên): chạy spec e2e trên prod build cổng 8071.

## 10. Không được làm

- Không thêm thư viện; không sửa `src/features/player/**`, `src/content/player.ts`, `content/lessons/**`, DB, API.
- Không nối nguồn micro tới `ctx.destination` (gây hú).
- Không gửi/lưu âm thanh ở đâu.

## 11. Câu hỏi còn mở

(không có)

## Ghi chú cho reviewer

- Bước 5: đã gắn hai trang, types/lint đạt; build chưa xác minh được trong sandbox (lần đầu không trả kết quả sau vài phút và đã dừng). Giữ ô Xong chưa đánh dấu.
- Bước 6: types/lint đạt; e2e chưa xác minh được, để điều phối viên chạy với DB/Mailpit và prod build cổng 8071.
- Ruling: Vẫn hoàn thiện bước 6 sau khi thử kiểm tra bước 5 — build không trả kết quả trong sandbox, phần e2e/tài liệu không phụ thuộc kết quả build — cần điều phối viên xác minh build trước khi duyệt.
- Xác minh cuối: lint, types, test, schema, seed, skills đạt; pipeline không chạy do thiếu `pipeline/.venv`; lệnh `timeout --signal=TERM --kill-after=5s 120s node scripts/agents/verify.mjs` hết hạn (mã 124) khi đang build, nên build chưa xác minh được.
