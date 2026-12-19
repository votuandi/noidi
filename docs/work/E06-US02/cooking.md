---
id: E06-US02
status: implemented
implementer: story-implementer
updated: 2026-12-19
pr: https://github.com/votuandi/noidi/pull/37
---

# Cooking · E06-US02 · Hiển thị lỗi theo từ và âm

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Thêm cột `speech_color_thresholds jsonb` vào `public.ai_setting` kèm check constraint hợp lệ và test pgTAP.
- Xây dựng `src/lib/scoring/thresholds.ts` (đọc/chuẩn hóa/chọn ngưỡng theo trình độ: mặc định 80/60; A2 70/50) và `src/features/scoring/feedback.ts` (phân loại từ theo ngưỡng, chọn tối đa 2 lỗi ưu tiên theo thứ tự thiếu từ → thiếu âm cuối → sai âm → trọng âm, tính chênh lệch điểm, khớp từ gốc để lấy IPA và timestamp).
- Mở rộng phần **Chấm phát âm** trên `/admin/settings/ai` cho admin cấu hình ngưỡng màu cho 4 mức (**Mặc định**, **A2**, **B1**, **B2**), validate server-side trong `saveSpeechSettingsAction`.
- Xây dựng component dùng chung `PronunciationFeedback` (`src/features/scoring/components/pronunciation-feedback.tsx`): điểm tổng to + badge chênh lệch lần trước, dòng từ bấm được với 3 màu + gạch chân đứt (bỏ sót) + mờ (từ thừa) + biểu tượng/nhãn cho người mù màu, thẻ chi tiết từ khi chạm (IPA chuẩn, âm vị chấm thấp, nút nghe từ gốc và từ của mình), khối tối đa 2 lỗi ưu tiên.
- Tích hợp `PronunciationFeedback`, ngưỡng theo trình độ tài khoản (`profile.speak_level ?? profile.listen_level`), `words` (IPA + timestamp gốc) và `previousScores` (khởi tạo từ `speech_attempt` gần nhất + cập nhật trong phiên) vào `RepeatSession`, `ShadowingStep`, `LessonFlow`, `/lesson/[slug]/learn`, `/admin/lessons/[slug]/preview`, và `/dev/scoring`.

**Không làm:**
- Mẹo sửa lỗi chi tiết từ `vn_error_rule` và 3 câu luyện trong thẻ lỗi (E06-US03, E06-US05).
- Báo chấm sai (E06-US04).
- Không thêm thư viện npm hay biến môi trường mới.

## 2. Chuẩn bị (điều phối viên làm trước)

Không cần gói npm hay biến môi trường mới.
Lưu ý: Bước chạy Postgres/Docker (`npm run db:reset`, `npm run db:types`, `node scripts/agents/verify.mjs db`) do điều phối viên chạy nếu môi trường implementer không có Docker; nếu chạy được `npm run db:reset && npm run db:types` ngay trong Bước 1 thì chạy luôn và ghi kết quả vào báo cáo.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `db/migrations/20261219193000_speech_color_thresholds.sql` | tạo | Thêm cột `speech_color_thresholds` + hàm check trên `public.ai_setting` | 1 |
| `db/tests/16_speech_scoring.test.sql` | sửa | Bổ sung ca pgTAP cho mặc định, check constraint và RLS ngưỡng màu | 1 |
| `src/lib/db/types.ts` | sửa (sinh) | Cập nhật kiểu cột `speech_color_thresholds` từ DB | 1 |
| `src/lib/scoring/thresholds.ts` | tạo | Kiểu, mặc định, chuẩn hóa, validate, chọn ngưỡng theo trình độ, đọc DB `getActiveSpeechThresholds()` | 2 |
| `src/lib/scoring/thresholds.test.ts` | tạo | Unit test ngưỡng màu và validation | 2 |
| `src/features/scoring/feedback.ts` | tạo | Phân loại từ theo ngưỡng, chọn tối đa 2 lỗi ưu tiên, chênh lệch điểm, khớp từ gốc (IPA + ms) | 3 |
| `src/features/scoring/feedback.test.ts` | tạo | Unit test phân loại, thứ tự 4 loại lỗi ưu tiên, cắt ≤ 2, chênh lệch, khớp từ | 3 |
| `src/content/admin.ts` | sửa | Thêm chữ tiếng Việt cho bảng ngưỡng màu trong `/admin/settings/ai` | 4 |
| `src/features/admin/ai-settings.ts` | sửa | Đọc/trả `speechColorThresholds` trong `AiSettingsSnapshot` | 4 |
| `src/app/admin/settings/ai/actions.ts` | sửa | Validate và lưu `speechColorThresholds` trong `saveSpeechSettingsAction` | 4 |
| `src/app/admin/settings/ai/actions.test.ts` | sửa | Test lưu hợp lệ, từ chối ngưỡng sai (`warn >= good`, ngoài 1..100), chặn non-admin | 4 |
| `src/features/admin/components/ai-settings-client.tsx` | sửa | Thêm lưới chỉnh ngưỡng màu 4 mức trong `SpeechSettingsSection` | 4 |
| `src/content/shadowing.ts` | sửa | Thêm chuỗi tiếng Việt cho thẻ chi tiết từ, lỗi ưu tiên, chênh lệch điểm, nghe từ gốc/của mình | 5 |
| `src/features/scoring/components/pronunciation-feedback.tsx` | tạo | Component hiển thị điểm to, chênh lệch, dòng từ bấm được, thẻ chi tiết IPA/âm vị/nghe, ≤ 2 lỗi ưu tiên | 5 |
| `src/features/scoring/components/pronunciation-feedback.test.tsx` | tạo | Test render 3 màu, bỏ sót, thừa, a11y biểu tượng/nhãn, chênh lệch, lỗi ưu tiên | 5 |
| `src/features/player/controls.ts` | sửa | Giữ thêm `ipa?: string` trong `PlayerWord` | 6 |
| `src/features/shadowing/chunks.ts` | sửa | Giữ thêm `words?: PlayerWord[]` trong `PracticeItem` | 6 |
| `src/features/player/data.ts` | sửa | Đọc `speak_level`/`listen_level`, `speechThresholds`, và `previousSpeechScores` từ `speech_attempt` | 6 |
| `src/features/listening/components/lesson-flow.tsx` | sửa | Truyền `learnerLevel`, `speechThresholds`, `initialPreviousScores` xuống `ShadowingStep` | 6 |
| `src/features/shadowing/components/shadowing-step.tsx` | sửa | Truyền props ngưỡng/trình độ/điểm trước xuống `RepeatSession` | 6 |
| `src/features/shadowing/components/repeat-session.tsx` | sửa | Giữ `lastWavUrl` (Blob URL + revoke), `previousScores`, thay `RepeatWordList` bằng `PronunciationFeedback` | 6 |
| `src/features/shadowing/components/repeat-session.test.tsx` | sửa | Kiểm tra cập nhật `previousScores` và hiển thị chênh lệch / ngưỡng trình độ | 6 |
| `src/app/(app)/lesson/[slug]/learn/page.tsx` | sửa | Truyền `learnerLevel`, `speechThresholds`, `initialPreviousScores` cho `LessonFlow` | 6 |
| `src/app/admin/lessons/[slug]/preview/page.tsx` | sửa | Truyền `speechThresholds` từ `getActiveSpeechThresholds()` cho `LessonFlow` | 6 |
| `src/app/dev/scoring/page.tsx` & `scoring-dev-client.tsx` | sửa | Nạp `speechThresholds`, gắn `PronunciationFeedback`, bộ chọn trình độ (Mặc định/A2/B1/B2), lưu điểm trước theo câu | 7 |
| `docs/context/architecture.md` | sửa | Ghi ngắn gọn `speech_color_thresholds` và `PronunciationFeedback` | 7 |

## 4. Dữ liệu

Migration `db/migrations/20261219193000_speech_color_thresholds.sql`:

```sql
create or replace function public.is_valid_speech_color_thresholds(p_val jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_key text;
  v_entry jsonb;
  v_good numeric;
  v_warn numeric;
begin
  if p_val is null or jsonb_typeof(p_val) <> 'object' then
    return false;
  end if;

  foreach v_key in array array['default', 'A2', 'B1', 'B2'] loop
    v_entry := p_val -> v_key;
    if v_entry is null or jsonb_typeof(v_entry) <> 'object' then
      return false;
    end if;
    if jsonb_typeof(v_entry -> 'good') <> 'number' or jsonb_typeof(v_entry -> 'warn') <> 'number' then
      return false;
    end if;
    v_good := (v_entry ->> 'good')::numeric;
    v_warn := (v_entry ->> 'warn')::numeric;
    if v_good <> trunc(v_good) or v_warn <> trunc(v_warn) then
      return false;
    end if;
    if v_warn < 1 or v_good > 100 or v_warn >= v_good then
      return false;
    end if;
  end loop;

  return true;
end;
$$;

alter table public.ai_setting
  add column speech_color_thresholds jsonb not null
    default '{"default":{"good":80,"warn":60},"A2":{"good":70,"warn":50},"B1":{"good":80,"warn":60},"B2":{"good":80,"warn":60}}'::jsonb
    check (public.is_valid_speech_color_thresholds(speech_color_thresholds));
```

Ghi chú bảo mật: `public.ai_setting` đã bật RLS (`is_admin()` mới được SELECT/INSERT/UPDATE). Phía người học đọc ngưỡng qua `getActiveSpeechThresholds()` sử dụng `system()` — chỉ đọc đúng cột `speech_color_thresholds`, không trả thông tin bí mật.

Kiểu TypeScript tương ứng (`src/lib/scoring/thresholds.ts`):

```ts
export type ThresholdLevelKey = "default" | "A2" | "B1" | "B2";
export type CefrLevel = "A2" | "B1" | "B2";
export interface LevelThreshold { good: number; warn: number; }
export type SpeechColorThresholds = Record<ThresholdLevelKey, LevelThreshold>;
```

## 5. API / hợp đồng

Không thêm route HTTP mới. Mở rộng Server Action hiện có:

| Action / Hàm | Ai gọi | Input | Output / Lỗi |
| --- | --- | --- | --- |
| `saveSpeechSettingsAction(prev, formData)` | Admin trên `/admin/settings/ai` | Ngoài `speechProvider`, `speechDailyLimitSeconds`, thêm 8 trường: `threshold_default_good`, `threshold_default_warn`, `threshold_A2_good`, `threshold_A2_warn`, `threshold_B1_good`, `threshold_B1_warn`, `threshold_B2_good`, `threshold_B2_warn` | `{ status: "saved", message }` hoặc `{ status: "error", message }` khi sai phạm vi `1..100` hoặc `warn >= good`. Chặn non-admin bằng `requireAdmin("/admin/settings/ai")`. |
| `getActiveSpeechThresholds()` | Server components (`/lesson/[slug]/learn`, `/admin/lessons/[slug]/preview`, `/dev/scoring`) | Không | `Promise<SpeechColorThresholds>` (fallback `DEFAULT_SPEECH_COLOR_THRESHOLDS` khi DB chưa có dòng). |

## 6. UI spec

### 6.1 Component `PronunciationFeedback` — dùng trong `RepeatSession` và `/dev/scoring`

Wireframe (375 px):

```
┌──────────────────────────────────┐
│  82/100   [▲ +12 so với lần trước]│
│  [✓ Đạt]   Ngưỡng A2: ≥70 · ≥50  │
├──────────────────────────────────┤
│  [✓ Could] [⚠ you] [✗ send]      │
│  [− me (đứt)] [+ uh (mờ)]        │
├──────────────────────────────────┤
│  ┌─ Chi tiết từ: "send" ─────[✕]┐│
│  │ /send/ · 45/100 · Sai        ││
│  │ [/s/ 90 ✓] [/e/ 82 ✓]        ││
│  │ [/n/ 78 ✓] [/d/ 28 ✗]        ││
│  │ [▶ Nghe từ gốc] [▶ Từ của tôi]││
│  └──────────────────────────────┘│
├──────────────────────────────────┤
│  Ưu tiên sửa (tối đa 2 lỗi)      │
│  1. [Thiếu từ] Bỏ sót từ "me"    │
│  2. [Thiếu âm cuối] Âm /d/ cuối  │
│     từ "send" chưa rõ            │
└──────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Lưới / container | Khối dọc `flex flex-col gap-4` bên trong vùng kết quả (`rounded-2xl bg-mist/60 p-4` ở `RepeatSession`, `rounded-3xl border border-ink/10 bg-white p-5 sm:p-6` ở `/dev/scoring`) |
| Khoảng cách | Giữa các phần `gap-4` (16 px); giữa các chip từ `gap-2` (8 px); padding thẻ chi tiết `p-4` (16 px) |
| Màu | Điểm tổng `text-ink`; delta tăng `bg-good/10 text-good`, giảm `bg-bad/10 text-bad`, giữ nguyên `bg-ink/10 text-ink-soft`. Từ tốt `bg-good/10 text-good border-good/25`; cần chỉnh `bg-warn/10 text-warn border-warn/25`; sai `bg-bad/10 text-bad border-bad/25`; bỏ sót `bg-bad/10 text-bad border-b-2 border-dashed border-bad`; thừa `bg-ink/5 text-ink-soft opacity-60 border-ink/15`. Thẻ chi tiết nền `bg-white border border-ink/10` |
| Kiểu chữ | Điểm tổng `font-display text-4xl font-extrabold tracking-tight tabular-nums text-ink`; chip từ `text-base font-semibold`; IPA `font-mono text-sm text-ink-soft`; mô tả lỗi `text-sm text-ink` |
| Bo góc, bóng | Chip từ `rounded-full`; thẻ chi tiết `rounded-2xl shadow-sm`; nút nghe trong thẻ `rounded-full` |
| Component dùng lại | `useClipPlayer` (`src/features/vocab/use-clip-player.ts`), icon `lucide-react` (`Check`, `AlertTriangle`, `X`, `Minus`, `Plus`, `TrendingUp`, `TrendingDown`, `Volume2`, `Square`) |
| Trạng thái | Mặc định: chưa mở thẻ chi tiết; hover chip từ: nâng nền nhẹ (`hover:brightness-95`); focus-visible: theo outline `tangerine` toàn cục; active: `active:scale-[0.98] motion-reduce:transform-none`; đang chọn: `ring-2 ring-azure ring-offset-1`; đang phát audio: đổi icon sang `Square` và nhãn "Dừng nghe"; không có lỗi ưu tiên: hiện thông báo tích cực "Không phát hiện lỗi nổi bật ở câu này." |
| Responsive | 375 px: điểm tổng & badge wrap gọn, 2 nút nghe xếp hàng ngang hoặc wrap đủ chạm `min-h-11`; 768/1280 px: hàng đầu nằm ngang `justify-between`, danh sách âm vị và nút nghe rộng rãi |
| Chuyển động | Mở/đóng thẻ chi tiết từ bằng `motion/react` `AnimatePresence` + `motion.div` (`initial={{ opacity: 0, y: reduced ? 0 : -6 }}`, `animate={{ opacity: 1, y: 0 }}`, `exit={{ opacity: 0, y: reduced ? 0 : -4 }}`, `transition={reduced ? { duration: 0.12 } : { type: "spring", bounce: 0, duration: 0.25 }}`) |
| A11y | Mỗi từ là `<button type="button" aria-expanded={isSelected} className="min-h-11 ...">`, luôn có icon + `sr-only` nhãn trạng thái (`(Tốt)`, `(Cần chỉnh)`, `(Sai)`, `(Bỏ sót)`, `(Từ thừa)`), `lang="en"` trên từ tiếng Anh. Phím `Escape` đóng thẻ chi tiết. Nút đóng có `aria-label="Đóng chi tiết từ"`. |
| Chữ trên giao diện | Điểm: `${Math.round(score)}/100`; chênh lệch: `+${delta} so với lần trước`, `${delta} so với lần trước`, `Bằng lần trước`; hướng dẫn ngắn: `"Chạm vào một từ để xem IPA, âm bị chấm thấp và nghe lại."`; nhãn chi tiết: `"IPA chuẩn"`, `"Âm vị"`, `"Nghe từ gốc"`, `"Nghe từ của mình"`, `"Dừng nghe"`; khối lỗi: `"Lỗi cần sửa trước"`, nhãn 4 loại: `"Thiếu từ"`, `"Thiếu âm cuối"`, `"Sai âm"`, `"Trọng âm"`, không có lỗi: `"Phát âm rõ ràng, chưa có lỗi nổi bật cần sửa."` |

### 6.2 Bảng ngưỡng màu trong `/admin/settings/ai` (khối **Chấm phát âm**)

Wireframe (375 px):

```
┌──────────────────────────────────┐
│ Ngưỡng màu theo trình độ         │
│ Mặc định: 80/60 · A2: 70/50      │
│ ┌─ Mặc định ───────────────────┐ │
│ │ Tốt (≥) [80]  Cần chỉnh (≥) [60]│
│ └──────────────────────────────┘ │
│ ┌─ Trình độ A2 ────────────────┐ │
│ │ Tốt (≥) [70]  Cần chỉnh (≥) [50]│
│ └──────────────────────────────┘ │
│ (tương tự B1, B2)                │
│ [Lưu cài đặt chấm phát âm]       │
└──────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Lưới / container | Nằm trong `SpeechSettingsSection` (`rounded-3xl border border-ink/10 bg-white p-6`), lưới 4 dòng: `grid gap-3 sm:grid-cols-2` (375 px: 1 cột; ≥ 768 px: 2 cột) |
| Khoảng cách | Thẻ mỗi trình độ `rounded-2xl border border-ink/10 bg-mist/40 p-4`; 2 ô input bên trong `grid grid-cols-2 gap-3` |
| Màu / Kiểu chữ | Tiêu đề mục `text-base font-bold text-ink`, mô tả `text-xs text-ink-soft`, badge màu minh họa: chấm `bg-good` cho Tốt, `bg-warn` cho Cần chỉnh, `bg-bad` cho Sai (`< Cần chỉnh`) |
| Trạng thái | Input `type="number" min={1} max={100} step={1}`, disabled khi `isPending`; lỗi nhập `warn >= good` hiển thị ở `StateNotice tone="error"` khi lưu |
| A11y | Mỗi input có `<label htmlFor>` riêng (`threshold-A2-good`, `threshold-A2-warn`…) |
| Chữ trên giao diện | Tiêu đề: `"Ngưỡng màu theo trình độ"`; gợi ý: `"Điểm từ ngưỡng Tốt trở lên hiện màu xanh, từ Cần chỉnh trở lên hiện màu vàng, thấp hơn hiện màu đỏ. Mặc định 80/60; A2 dùng 70/50."`; tên 4 mức: `"Mặc định (chưa chọn trình độ)"`, `"Trình độ A2"`, `"Trình độ B1"`, `"Trình độ B2"`; nhãn 2 ô: `"Tốt (≥)"`, `"Cần chỉnh (≥)"` |

## 7. Các bước thực hiện

### Bước 1 — Migration DB, pgTAP và sinh types

- [x] Xong
- **File:** `db/migrations/20261219193000_speech_color_thresholds.sql` (tạo), `db/tests/16_speech_scoring.test.sql` (sửa), `src/lib/db/types.ts` (sinh lại)
- **Làm gì:**
  - Tạo migration đúng SQL ở Mục 4.
  - Cập nhật `db/tests/16_speech_scoring.test.sql` (tăng `select plan(24);`): thêm 4 ca kiểm thử:
    1. Default `speech_color_thresholds -> 'default' ->> 'good'` là `'80'` và `-> 'A2' ->> 'good'` là `'70'`, `-> 'A2' ->> 'warn'` là `'50'`.
    2. Chặn `update public.ai_setting set speech_color_thresholds = '{"default":{"good":60,"warn":60},"A2":{"good":70,"warn":50},"B1":{"good":80,"warn":60},"B2":{"good":80,"warn":60}}'::jsonb` (mã lỗi `23514`, `warn >= good`).
    3. Chặn `update public.ai_setting set speech_color_thresholds = '{"default":{"good":101,"warn":60},"A2":{"good":70,"warn":50},"B1":{"good":80,"warn":60},"B2":{"good":80,"warn":60}}'::jsonb` (mã lỗi `23514`, `> 100`).
    4. User thường qua `noidi_app` bị chặn `UPDATE public.ai_setting set speech_color_thresholds = ...` (0 dòng cập nhật hoặc lỗi quyền).
  - Chạy `npm run db:reset && npm run db:types` (nếu có Docker); nếu không có Docker, bổ sung tạm `speech_color_thresholds: unknown;` trong `src/lib/db/types.ts` và báo trong báo cáo để điều phối viên chạy `db:reset` + `db:types` + `verify.mjs db`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs db` (hoặc `node scripts/agents/verify.mjs types` nếu không có Docker) → pass.
- **AC:** AC 2.

### Bước 2 — Thư viện ngưỡng màu theo trình độ (`src/lib/scoring/thresholds.ts`)

- [x] Xong
- **File:** `src/lib/scoring/thresholds.ts` (tạo), `src/lib/scoring/thresholds.test.ts` (tạo)
- **Tạo ra:**
  - `THRESHOLD_LEVEL_KEYS = ["default", "A2", "B1", "B2"] as const`
  - `DEFAULT_SPEECH_COLOR_THRESHOLDS: SpeechColorThresholds` (`default: {80,60}`, `A2: {70,50}`, `B1: {80,60}`, `B2: {80,60}`)
  - `isCefrLevel(value: unknown): value is CefrLevel`
  - `normalizeSpeechColorThresholds(raw: unknown): SpeechColorThresholds` (lấy giá trị hợp lệ từng khóa, fallback về mặc định nếu thiếu/lỗi)
  - `parseSpeechColorThresholdsInput(input: Record<string, string>): { ok: true; value: SpeechColorThresholds } | { ok: false; message: string }` (parse 8 field `threshold_<key>_good` / `threshold_<key>_warn`, kiểm nguyên `1..100` và `warn < good`)
  - `resolveThresholdsForLevel(thresholds: SpeechColorThresholds, level: CefrLevel | null | undefined): { levelKey: ThresholdLevelKey; threshold: LevelThreshold }`
  - `getActiveSpeechThresholds(): Promise<SpeechColorThresholds>` (đọc `select speech_color_thresholds from public.ai_setting where id = 1` qua `system()`, catch fallback `DEFAULT_SPEECH_COLOR_THRESHOLDS`)
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/lib/scoring/thresholds.test.ts` → tất cả test pass.
- **AC:** AC 2.

### Bước 3 — Bộ phân tích phản hồi thuần (`src/features/scoring/feedback.ts`)

- [x] Xong
- **File:** `src/features/scoring/feedback.ts` (tạo), `src/features/scoring/feedback.test.ts` (tạo)
- **Dùng:** `WordScore`, `PhonemeScore` (`src/lib/scoring/types.ts`), `LevelThreshold` (`src/lib/scoring/thresholds.ts`), `PlayerWord` (`src/features/player/controls.ts`)
- **Tạo ra:**
  - `WordVisualStatus = "good" | "warn" | "bad" | "omission" | "insertion"`
  - `classifyWordByThreshold(word: WordScore, threshold: LevelThreshold): WordVisualStatus`
    - `omission` → `"omission"`, `insertion` → `"insertion"`.
    - Còn lại (`none` và `mispronunciation`): `score !== null && score >= threshold.good` → `"good"`; `score !== null && score >= threshold.warn` → `"warn"`; còn lại → `"bad"`.
  - `classifyPhonemeByThreshold(score: number | null, threshold: LevelThreshold): "good" | "warn" | "bad"`
  - `isConsonantPhoneme(phoneme: string): boolean` (phân biệt phụ âm IPA: `p b t d k g f v θ ð s z ʃ ʒ h tʃ dʒ m n ŋ l r w j ɹ ɾ ʔ` vs nguyên âm `i ɪ e ɛ æ ɑ ɔ o ʊ u ʌ ə ɝ ɚ a`)
  - `PriorityErrorKind = "omission" | "missing_final_sound" | "mispronounced_phoneme" | "word_stress"`
  - `PriorityErrorItem = { kind: PriorityErrorKind; wordIndex: number; word: string; phoneme: string | null; score: number | null; message: string }`
  - `selectPriorityErrors(words: readonly WordScore[], threshold: LevelThreshold, referenceWords?: readonly (PlayerWord | null)[]): PriorityErrorItem[]`
    - Tìm ứng viên theo 4 nhóm ưu tiên (1: `omission`; 2: `missing_final_sound` — từ đã đọc có `phonemes.length >= 2`, âm vị cuối là phụ âm và `score !== null && score < threshold.warn`; 3: `mispronounced_phoneme` — từ có `score < threshold.good` và có âm vị `< threshold.warn`, chọn âm thấp nhất; 4: `word_stress` — từ nhiều âm tiết theo `referenceWord.ipa` chứa `ˈ` hoặc có ≥ 2 nguyên âm trong `phonemes`, có `score !== null && score < threshold.good` và không rơi vào nhóm 1–3).
    - Sắp xếp theo thứ tự ưu tiên (1 → 2 → 3 → 4), trong cùng nhóm ưu tiên điểm thấp hơn trước, mỗi từ xuất hiện tối đa 1 lần, trả tối đa **2** phần tử.
  - `formatScoreDelta(currentScore: number, previousScore: number | null | undefined): { delta: number; direction: "up" | "down" | "same"; label: string } | null`
  - `matchReferenceWords(words: readonly WordScore[], referenceWords: readonly PlayerWord[]): Array<PlayerWord | null>` (căn tuần tự theo chỉ mục bỏ qua `insertion`, khớp từ chuẩn hóa lowercase không dấu câu khi lệch nhẹ)
  - `formatWordIpa(word: WordScore, referenceWord: PlayerWord | null): string | null` (ưu tiên `referenceWord?.ipa`, fallback ghép `word.phonemes` dạng `/.../`)
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/features/scoring/feedback.test.ts` → tất cả test pass.
- **AC:** AC 1, AC 3, AC 4, AC 5.

### Bước 4 — Admin `/admin/settings/ai` (phần Chấm phát âm)

- [x] Xong
- **File:** `src/content/admin.ts`, `src/features/admin/ai-settings.ts`, `src/app/admin/settings/ai/actions.ts`, `src/app/admin/settings/ai/actions.test.ts`, `src/features/admin/components/ai-settings-client.tsx` (sửa)
- **Dùng:** `DEFAULT_SPEECH_COLOR_THRESHOLDS`, `normalizeSpeechColorThresholds`, `parseSpeechColorThresholdsInput`, `THRESHOLD_LEVEL_KEYS`, `SpeechColorThresholds`
- **Làm gì:**
  - `AiSettingsSnapshot` thêm `speechColorThresholds: SpeechColorThresholds`; `defaultAiSettings()` trả `DEFAULT_SPEECH_COLOR_THRESHOLDS`; `getAiSettingsPageData()` đọc `dbData.settingRow.speech_color_thresholds` qua `normalizeSpeechColorThresholds()`.
  - `saveSpeechSettingsAction`: đọc 8 trường ngưỡng màu từ `formData` (nếu cả 8 đều rỗng để tương thích ngược test cũ thì giữ nguyên giá trị cũ trong DB hoặc mặc định; nếu có bất kỳ trường nào thì gọi `parseSpeechColorThresholdsInput()` — sai thì trả `{ status: "error", message }`), lưu `speech_color_thresholds = $8::jsonb` trong `insert ... on conflict do update`, và ghi tóm tắt ngưỡng vào `ai_setting_event` (ví dụ `to_model = "${speechDailyLimitSeconds}s · A2:${t.A2.good}/${t.A2.warn}"`).
  - `SpeechSettingsSection` trong `ai-settings-client.tsx`: nhận `initialThresholds: SpeechColorThresholds`, hiển thị lưới 4 mức (Mặc định, A2, B1, B2) đúng UI spec 6.2.
  - `actions.test.ts`: thêm ca test lưu ngưỡng màu hợp lệ, chặn `warn >= good`, chặn giá trị `> 100` / âm / không phải số nguyên, và chặn non-admin.
- **Skill:** `react-best-practices`: `rerender-functional-setstate`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/app/admin/settings/ai/actions.test.ts` → pass.
- **AC:** AC 2.

### Bước 5 — Component `PronunciationFeedback`

- [x] Xong
- **File:** `src/content/shadowing.ts` (sửa), `src/features/scoring/components/pronunciation-feedback.tsx` (tạo), `src/features/scoring/components/pronunciation-feedback.test.tsx` (tạo)
- **Dùng:** `AssessmentResult`, `LevelThreshold`, `ThresholdLevelKey`, `PlayerWord`, các hàm từ `src/features/scoring/feedback.ts`, `useClipPlayer` (`src/features/vocab/use-clip-player.ts`).
- **Tạo ra:**
  ```ts
  export interface PronunciationFeedbackProps {
    result: AssessmentResult;
    threshold: LevelThreshold;
    levelKey: ThresholdLevelKey;
    previousScore?: number | null;
    referenceAudioUrl?: string | null;
    referenceWords?: readonly PlayerWord[];
    userAudioUrl?: string | null;
    passScore?: number;
    headerRight?: React.ReactNode;
  }
  export function PronunciationFeedback(props: PronunciationFeedbackProps): React.JSX.Element
  ```
- **Làm gì:**
  - Thực hiện đúng UI spec 6.1: điểm tổng to + badge chênh lệch + nhãn đạt/thử lại + thông tin ngưỡng đang áp dụng (ví dụ `Ngưỡng A2: ≥70 · ≥50`), dòng từ bấm được (`min-h-11`, 3 màu + bỏ sót gạch chân đứt + thừa mờ + icon + nhãn `sr-only`), thẻ chi tiết từ có `AnimatePresence` + `useReducedMotion` + Escape để đóng (IPA chuẩn, chip từng âm vị chấm thấp nổi bật kèm icon, nút **Nghe từ gốc** phát `[refWord.s - 40, refWord.e + 40]` trên `<audio>` gốc, nút **Nghe từ của mình** phát `[word.startMs, word.endMs]` trên `<audio>` của `userAudioUrl` — dừng audio kia trước khi phát), và khối **Lỗi cần sửa trước** (tối đa 2 mục, bấm vào mở chi tiết từ tương ứng).
  - Reset `selectedIndex` về `null` khi `result` thay đổi.
- **Skill:** `react-best-practices`: `rerender-derived-state-no-effect`; `apple-design` (spring `bounce: 0, duration: 0.25`, instant press feedback `active:scale-[0.98]`, tôn trọng `useReducedMotion`).
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/features/scoring/components/pronunciation-feedback.test.tsx` → pass.
- **AC:** AC 1, AC 3, AC 4, AC 5.

### Bước 6 — Tích hợp luồng người học (`RepeatSession`, `ShadowingStep`, `LessonFlow`, `getLearnLesson`, Preview)

- [x] Xong
- **File:** `src/features/player/controls.ts`, `src/features/shadowing/chunks.ts`, `src/features/player/data.ts`, `src/features/listening/components/lesson-flow.tsx`, `src/features/shadowing/components/shadowing-step.tsx`, `src/features/shadowing/components/repeat-session.tsx`, `src/features/shadowing/components/repeat-session.test.tsx`, `src/app/(app)/lesson/[slug]/learn/page.tsx`, `src/app/admin/lessons/[slug]/preview/page.tsx` (sửa)
- **Làm gì:**
  - `controls.ts`: thêm `ipa?: string` vào `PlayerWord` và gán `ipa: word.ipa` trong `segmentsFromPayload`.
  - `chunks.ts`: thêm `words?: PlayerWord[]` vào `PracticeItem` (chứa slice `words` của cụm hoặc cả câu).
  - `data.ts`: trong `getLearnLesson()`:
    - Mở rộng truy vấn `profile` lấy `timezone, speak_level, listen_level`.
    - Truy vấn thêm điểm gần nhất của các câu từ `public.speech_attempt`:
      ```sql
      select segment_id, overall, raw
      from public.speech_attempt
      where user_id = $1 and lesson_id = $2 and mode = 'repeat'
      order by created_at desc
      ```
      Ánh xạ thành `previousSpeechScores: Record<string, number>` với khóa khớp `PracticeItem.key` (`${segmentId}-chunk-${chunkIndex}` nếu `raw.chunkIndex` là số và `< chunkTotal`, ngược lại `${segmentId}-full`), chỉ lấy bản ghi mới nhất cho mỗi khóa.
    - Gọi `getActiveSpeechThresholds()` song song và trả `learnerLevel: CefrLevel | null` (`isCefrLevel(profile?.speak_level) ? profile.speak_level : isCefrLevel(profile?.listen_level) ? profile.listen_level : null`), `speechThresholds`, `previousSpeechScores`.
  - `LessonFlow` & `ShadowingStep`: truyền optional `learnerLevel`, `speechThresholds`, `initialPreviousScores` xuống `RepeatSession` (có fallback mặc định `DEFAULT_SPEECH_COLOR_THRESHOLDS` để không vỡ test/caller cũ).
  - `RepeatSession`:
    - Trong `RepeatSessionState`: thêm `previousScores: Record<string, number>` (khởi tạo từ `initialPreviousScores ?? {}`) và `lastAttemptPreviousScore: number | null` (lưu điểm trước đó của chính mục vừa chấm trước khi cập nhật `previousScores[item.key] = result.overall`).
    - Quản lý `lastWavUrl: string | null` bằng `URL.createObjectURL(new Blob([wavBytes], { type: "audio/wav" }))` và `URL.revokeObjectURL` khi thay mới / đổi mục / unmount.
    - Thay `<RepeatWordList>` + phần điểm cũ bằng `<PronunciationFeedback>` truyền đủ `result`, `threshold`, `levelKey`, `previousScore={lastAttemptPreviousScore}`, `referenceAudioUrl={audioUrl}`, `referenceWords={currentItem.words}`, `userAudioUrl={lastWavUrl}`, `passScore={PASS_SCORE}`, và `headerRight` (countdown tự chuyển nếu có).
  - `preview/page.tsx`: gọi `getActiveSpeechThresholds()` và truyền xuống `LessonFlow`.
- **Skill:** `react-best-practices`: `async-parallel`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/features/shadowing/components/repeat-session.test.tsx` → pass.
- **AC:** AC 1, AC 2, AC 3, AC 4, AC 5.

### Bước 7 — Tích hợp `/dev/scoring` và cập nhật tài liệu kiến trúc

- [x] Xong
- **File:** `src/app/dev/scoring/page.tsx`, `src/app/dev/scoring/scoring-dev-client.tsx`, `docs/context/architecture.md` (sửa)
- **Làm gì:**
  - `src/app/dev/scoring/page.tsx`: gọi `getActiveSpeechThresholds()` trong `DevScoringContent`, truyền `speechThresholds` vào `ScoringDevClient`.
  - `src/app/dev/scoring/scoring-dev-client.tsx`:
    - Thêm bộ chọn trình độ áp ngưỡng màu (`Mặc định`, `A2`, `B1`, `B2`) để dev/admin kiểm tra nhanh ngay sau khi đổi ngưỡng ở `/admin/settings/ai`.
    - Lưu `previousScoresByText: Record<string, number>` và `lastPreviousScore: number | null` mỗi khi chấm thành công để hiển thị chênh lệch điểm.
    - Thay phần hiển thị danh sách từ cũ trong tab **Thử chấm câu** bằng `<PronunciationFeedback>` (truyền `userAudioUrl={audioUrl}` là URL bản ghi WAV đã có sẵn trong `ScoringDevClient`), giữ nguyên bảng 4 điểm thành phần (Chính xác / Trôi chảy / Đầy đủ / Ngữ điệu).
  - `docs/context/architecture.md`: cập nhật 1–2 dòng mục chấm phát âm về `speech_color_thresholds` và `PronunciationFeedback`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → pass.
- **AC:** AC 1, AC 2, AC 3, AC 4, AC 5.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC 1: 3 màu, bỏ sót gạch chân đứt, thừa mờ | unit | `src/features/scoring/feedback.test.ts`, `pronunciation-feedback.test.tsx` | Phân loại `good`/`warn`/`bad`/`omission`/`insertion`; kiểm class `border-dashed` và `opacity-60` |
| AC 2 + Review #2 #3: Ngưỡng theo trình độ, A2 70/50, đổi ngưỡng đổi màu kể cả `mispronunciation` | unit + pgTAP | `src/lib/scoring/thresholds.test.ts`, `actions.test.ts`, `16_speech_scoring.test.sql` | A2 mặc định 70/50; đổi A2 thành 60/40 khiến từ 55 điểm chuyển từ `bad` sang `warn`; chặn `warn >= good`, `> 100`, `< 1` |
| AC 3: Không chỉ dựa vào màu | unit | `pronunciation-feedback.test.tsx` | Mỗi từ & âm vị đều có icon + nhãn trạng thái văn bản/`sr-only` |
| AC 4: Tối đa 2 lỗi ưu tiên theo đúng thứ tự | unit | `src/features/scoring/feedback.test.ts` | Câu có đủ 4 loại lỗi chỉ trả 2 lỗi đầu (thiếu từ, thiếu âm cuối); câu có thiếu âm cuối + sai âm + trọng âm chỉ trả 2 lỗi; câu sạch trả `[]` |
| AC 5: Chênh lệch so với lần thử trước | unit | `feedback.test.ts`, `repeat-session.test.tsx` | Lần 1 không có badge; lần 2 tăng 12 hiện `+12 so với lần trước`; giảm hiện `-5 so với lần trước`; bằng hiện `Bằng lần trước` |
| Review #1: Non-admin sửa ngưỡng màu | unit + pgTAP | `actions.test.ts`, `16_speech_scoring.test.sql` | `requireAdmin` từ chối; `noidi_app` non-admin bị RLS chặn |
| Review #4 #5: Lệch chỉ mục `insertion`, thiếu `phonemes`/`startMs`, revoke Blob URL | unit | `feedback.test.ts`, `pronunciation-feedback.test.tsx`, `repeat-session.test.tsx` | `matchReferenceWords` bỏ qua `insertion`; từ thiếu timestamp không crash; đổi câu/chấm lại gọi `revokeObjectURL` |
| Kiểm tra UI 375 / 768 / 1280 px | Playwright MCP | `docs/work/E06-US02/screens/` | `/admin/settings/ai` (đổi ngưỡng A2), `/dev/scoring` (chọn A2, chạm từ xem IPA/âm vị, lỗi ưu tiên, chênh lệch điểm) |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
```

Ngoài sandbox (điều phối viên):

```bash
npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db
```

## 10. Không được làm

- Không sửa các migration cũ đã merge.
- Không hardcode ngưỡng `80`/`60` trong UI người học hay `RepeatWordList`.
- Không dùng hex màu hoặc px rời ngoài token của `src/app/globals.css`.
- Không thêm gói npm mới.
- Không commit trong pha implement (điều phối viên commit ở Pha 4).

## 11. Câu hỏi còn mở

*(Không còn.)*
