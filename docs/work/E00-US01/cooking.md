---
id: E00-US01
status: implemented
implementer: codex
updated: 2026-11-03
pr: https://github.com/votuandi/noidi/pull/2
---

# Cooking · E00-US01 · Khởi tạo dự án và triển khai tự động

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Spec sai hoặc không làm được → dừng và báo ở mục **Chặn**. Không commit.

## 1. Phạm vi

**Làm:**

- npm workspaces (`packages/*`); script `typecheck`, `test`, `schema:generate`, `schema:check`, `pipeline:test`, `check`; Node 24 (`engines`, `.nvmrc`).
- Vitest ở gốc.
- `packages/lesson-schema/`: `lesson.schema.json` (draft-07, nguồn chuẩn), kiểu TS sinh tự động và commit, hàm `validateLesson`, fixture đúng/sai, script kiểm tra lệch giữa schema và kiểu.
- `pipeline/`: dự án `uv` (Python 3.12, Typer), lệnh `noidi validate <lesson.json>` đọc chung schema, pytest.
- `scripts/agents/verify.mjs` thêm bước `schema` và `pipeline`.
- `.github/workflows/ci.yml`: job `web` (lint, kiểu, unit test, schema) và `pipeline` (pytest), chạy trên PR và push lên `main`.
- Tài liệu: README, `docs/context/architecture.md`, `conventions.md`, `docs/agents/setup.md`, `AGENTS.md`, mẫu PR, `codex-implement.sh`, `03-implement.md`.

**Không làm:** Supabase/migration; chuyển landing vào route group; UI mới; Playwright E2E; PWA, Sentry, PostHog; sinh kiểu Python; luật kiểm tra chéo nội dung (ví dụ đáp án phải có trong transcript, đếm câu `shadow`); lệnh sản xuất nội dung của pipeline.

**Điều phối viên làm (không phải Codex):** cài Node 24, cài gói, tạo khung `pipeline/` và `uv.lock` (mục 2); tạo project Vercel qua MCP và mở PR (pha 4).

## 2. Chuẩn bị (điều phối viên làm trước)

| Loại | Tên | Phiên bản / giá trị | Ghi chú |
| --- | --- | --- | --- |
| runtime | Node.js | 24 LTS | `nvm install 24` rồi `nvm use 24` |
| công cụ | `uv` | bản mới nhất | `winget install --id=astral-sh.uv -e` |
| npm (dev, gốc) | `vitest` | `^5.1.0` | |
| npm (dev, gốc) | `vite` | `^8.3.5` | peer dependency bắt buộc của Vitest 5, npm không tự cài |
| npm (dev, gốc) | `json-schema-to-typescript` | `^16.0.0` | |
| npm (dev, gốc) | `@types/node` | `^24` | thay `^20` |
| npm (workspace `@noidi/lesson-schema`) | `ajv` | `^8.20.0` | |
| PyPI | `typer` | `>=0.27` | |
| PyPI | `jsonschema` | `>=4.26` | |
| PyPI (nhóm `dev`) | `pytest` | `>=9.2` | |
| env | — | — | Không có biến mới |

Thứ tự điều phối viên làm:

1. Node 24 như bảng trên.
2. Thêm `"workspaces": ["packages/*"]` vào `package.json` gốc. Tạo `packages/lesson-schema/package.json`:

   ```json
   {
     "name": "@noidi/lesson-schema",
     "version": "0.1.0",
     "private": true,
     "type": "module",
     "description": "JSON Schema của gói bài học NóiĐi và kiểu TypeScript sinh từ schema.",
     "exports": {
       ".": "./src/index.ts",
       "./lesson.schema.json": "./lesson.schema.json"
     }
   }
   ```

3. `npm install -D vitest@^5.1.0 json-schema-to-typescript@^16.0.0 @types/node@^24` và `npm install ajv@^8.20.0 -w @noidi/lesson-schema`.
4. Tạo `pipeline/.python-version` (nội dung `3.12`), `pipeline/src/noidi_pipeline/__init__.py` (nội dung `"""Pipeline sản xuất nội dung NóiĐi."""`), và `pipeline/pyproject.toml`:

   ```toml
   [project]
   name = "noidi-pipeline"
   version = "0.1.0"
   description = "CLI sản xuất nội dung bài học NóiĐi"
   requires-python = ">=3.12,<3.13"
   dependencies = ["typer>=0.27", "jsonschema>=4.26"]

   [project.scripts]
   noidi = "noidi_pipeline.cli:app"

   [dependency-groups]
   dev = ["pytest>=9.2"]

   [build-system]
   requires = ["hatchling"]
   build-backend = "hatchling.build"

   [tool.hatch.build.targets.wheel]
   packages = ["src/noidi_pipeline"]

   [tool.pytest.ini_options]
   testpaths = ["tests"]
   addopts = "-q"
   ```

5. `uv --directory pipeline sync` → sinh `pipeline/uv.lock` và `pipeline/.venv` (project cài dạng editable).
6. Ghi đường dẫn thật của file chạy Vitest vào bước 6 nếu khác `node_modules/vitest/vitest.mjs`.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `package.json` | sửa | script, `engines` | 1 |
| `.nvmrc` | tạo | Node 24 | 1 |
| `tsconfig.json` | sửa | loại `pipeline` | 1 |
| `eslint.config.mjs` | sửa | bỏ qua `pipeline/**`, `coverage/**`, file sinh tự động | 1 |
| `.gitignore` | sửa | file Python | 1 |
| `.env.example` | tạo | ghi chú chưa có biến | 1 |
| `vitest.config.mts` | tạo | cấu hình Vitest | 1 |
| `packages/lesson-schema/lesson.schema.json` | tạo | nguồn chuẩn | 2 |
| `packages/lesson-schema/scripts/types.mjs` | tạo | hàm sinh kiểu dùng chung | 3 |
| `packages/lesson-schema/scripts/generate.mjs` | tạo | ghi file kiểu | 3 |
| `packages/lesson-schema/src/lesson.generated.ts` | tạo (sinh ra) | kiểu TS | 3 |
| `packages/lesson-schema/fixtures/valid/standup-delay-b1.json` | tạo | bài mẫu hợp lệ | 4 |
| `packages/lesson-schema/fixtures/invalid/*.json` (11 file) | tạo | ca sai, dạng bản vá | 4 |
| `packages/lesson-schema/scripts/fixtures.mjs` | tạo | đọc fixture, áp bản vá | 4 |
| `packages/lesson-schema/scripts/check.mjs` | tạo | `schema:check` | 4 |
| `packages/lesson-schema/src/index.ts` | tạo | `validateLesson`, xuất kiểu | 5 |
| `packages/lesson-schema/src/index.test.ts` | tạo | unit test | 5 |
| `scripts/agents/verify.mjs` | sửa | bước `schema`, `pipeline` | 6 |
| `pipeline/src/noidi_pipeline/schema.py` | tạo | đọc schema, kiểm tra | 7 |
| `pipeline/src/noidi_pipeline/cli.py` | tạo | lệnh `validate` | 7 |
| `pipeline/tests/conftest.py` | tạo | fixture pytest | 7 |
| `pipeline/tests/test_validate.py` | tạo | pytest | 7 |
| `.github/workflows/ci.yml` | tạo | CI | 8 |
| `README.md` | sửa | lệnh chạy toàn bộ, CI, deploy, rollback | 9 |
| `docs/context/architecture.md` | sửa | hiện trạng | 9 |
| `docs/context/conventions.md` | sửa | lệnh, CI, test Python | 9 |
| `docs/agents/setup.md` | sửa | Node 24, uv, bước verify | 9 |
| `AGENTS.md` | sửa | mục Lệnh | 9 |
| `scripts/agents/codex-implement.sh` | sửa | danh sách bước verify | 9 |
| `docs/agents/run-story/03-implement.md` | sửa | bỏ câu "test bị bỏ qua" | 9 |
| `.github/pull_request_template.md`, `docs/agents/templates/pr-body.md` | sửa | ô "CI xanh" | 9 |

## 4. Dữ liệu

Không có DB. Hợp đồng dữ liệu là `lesson.schema.json` ở bước 2.

## 5. API / hợp đồng

Không có route. Hợp đồng code:

```ts
// @noidi/lesson-schema
export type * from "./lesson.generated"; // Lesson, Segment, Word, VocabItem, Tests, Mcq, Gap, Dictation, Summary, ...
export const lessonSchema: object;
export type LessonError = { path: string; message: string };
export type LessonValidation = { ok: true; lesson: Lesson } | { ok: false; errors: LessonError[] };
export function validateLesson(data: unknown): LessonValidation;
```

```text
noidi validate <path>   # mã thoát 0 hợp lệ · 1 sai schema · 2 không đọc được file/JSON
```

`path` của lỗi giống nhau ở TS và Python: JSON Pointer của chỗ lỗi, gốc là chuỗi rỗng (`""`, `"/cefr"`, `"/tests/mcq/0/options"`). Đây là `instancePath` của Ajv và `"".join(f"/{p}" for p in error.absolute_path)` của Python.

## 6. UI spec

Không có UI.

## 7. Các bước thực hiện

Lệnh kiểm tra chạy từ gốc repo. Không dùng `npm`/`npx`.

### Bước 1 — Cấu hình gốc

- [x] Xong
- **`package.json`:** giữ nguyên `name`, `version`, `private`, `workspaces`, `dependencies`, `devDependencies` (đã do điều phối viên cài). Thêm `"engines": { "node": "24.x" }` ngay sau `workspaces`. Thay khối `scripts` bằng:

  ```json
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "eslint",
    "typecheck": "next typegen && tsc --noEmit",
    "test": "vitest run",
    "schema:generate": "node packages/lesson-schema/scripts/generate.mjs",
    "schema:check": "node packages/lesson-schema/scripts/check.mjs",
    "pipeline:test": "uv --directory pipeline run pytest",
    "check": "node scripts/agents/verify.mjs lint types test schema pipeline"
  }
  ```

- **`.nvmrc`:** một dòng `24`.
- **`tsconfig.json`:** `"exclude": ["node_modules"]` → `"exclude": ["node_modules", "pipeline"]`. Không đổi gì khác.
- **`eslint.config.mjs`:** trong `globalIgnores([...])`, sau `"next-env.d.ts",` thêm:

  ```js
    // Repo riêng
    "coverage/**",
    "pipeline/**",
    "packages/lesson-schema/src/lesson.generated.ts",
  ```

- **`.gitignore`:** thêm trước khối `# agent workflow`:

  ```gitignore
  # python (pipeline)
  .venv/
  __pycache__/
  *.py[cod]
  .pytest_cache/
  ```

- **`.env.example`:** tạo, nội dung:

  ```dotenv
  # Biến môi trường của NóiĐi. Chép thành .env.local rồi điền giá trị thật; không commit .env.local.
  # Hiện chưa có biến nào. Story thêm biến mới thì ghi tên và giá trị giả vào đây.
  ```

- **`vitest.config.mts`:** tạo:

  ```ts
  import { defineConfig } from "vitest/config";

  export default defineConfig({
    test: {
      environment: "node",
      include: ["src/**/*.test.ts", "packages/**/*.test.ts"],
    },
  });
  ```

- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint` → `ĐẠT  lint`.
- **AC:** 1

### Bước 2 — `lesson.schema.json`

- [x] Xong
- **File:** `packages/lesson-schema/lesson.schema.json` (tạo), đúng nội dung dưới đây. Draft-07 vì Ajv, `json-schema-to-typescript` và `jsonschema` (Python) đều hỗ trợ đầy đủ. Mọi object đều `additionalProperties: false`; mọi definition có `title` để tên kiểu TS ổn định.

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Lesson",
  "description": "Gói bài học NóiĐi (lesson.json). Thời gian là số nguyên mili giây. Schema chỉ kiểm tra cấu trúc; luật kiểm tra chéo nội dung nằm ở pipeline.",
  "type": "object",
  "additionalProperties": false,
  "required": ["id", "title", "topic", "cefr", "accent", "durationMs", "wpm", "source", "license", "media", "focus", "segments", "vocab", "tests"],
  "properties": {
    "id": { "$ref": "#/definitions/Slug" },
    "title": { "type": "string", "minLength": 1, "maxLength": 120, "description": "Tiêu đề tiếng Việt" },
    "topic": { "$ref": "#/definitions/Slug" },
    "cefr": { "$ref": "#/definitions/Cefr" },
    "accent": { "type": "string", "pattern": "^en-[A-Z]{2}$", "description": "Giọng chính, ví dụ en-US, en-GB, en-IN, en-SG" },
    "durationMs": { "$ref": "#/definitions/PositiveMs" },
    "wpm": { "type": "integer", "minimum": 60, "maximum": 250, "description": "Tốc độ nói, từ/phút" },
    "source": { "$ref": "#/definitions/Source" },
    "license": { "$ref": "#/definitions/License" },
    "attribution": { "$ref": "#/definitions/NonEmptyText", "description": "Ghi công tác giả, bắt buộc về mặt nội dung khi license là cc-by hoặc cc-by-sa" },
    "media": { "$ref": "#/definitions/Media" },
    "focus": {
      "type": "array",
      "description": "1–2 điểm phát âm trọng tâm, ví dụ final-s, linking-cv",
      "minItems": 1,
      "maxItems": 2,
      "uniqueItems": true,
      "items": { "$ref": "#/definitions/Slug" }
    },
    "segments": { "type": "array", "minItems": 1, "items": { "$ref": "#/definitions/Segment" } },
    "vocab": { "type": "array", "minItems": 6, "maxItems": 10, "items": { "$ref": "#/definitions/VocabItem" } },
    "tests": { "$ref": "#/definitions/Tests" }
  },
  "definitions": {
    "Slug": { "title": "Slug", "type": "string", "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$", "maxLength": 80 },
    "NonEmptyText": { "title": "NonEmptyText", "type": "string", "minLength": 1 },
    "Ms": { "title": "Ms", "type": "integer", "minimum": 0 },
    "PositiveMs": { "title": "PositiveMs", "type": "integer", "minimum": 1 },
    "SegmentId": { "title": "SegmentId", "type": "string", "pattern": "^s[1-9][0-9]*$" },
    "Cefr": { "title": "Cefr", "type": "string", "enum": ["A2", "B1", "B2"] },
    "Source": {
      "title": "Source",
      "description": "original-tts: kịch bản tự viết + TTS · original-recorded: thu âm người thật · public-domain · cc-licensed",
      "type": "string",
      "enum": ["original-tts", "original-recorded", "public-domain", "cc-licensed"]
    },
    "License": {
      "title": "License",
      "description": "owned: của mình · consent: có văn bản đồng ý dùng thương mại · contract: hợp đồng lồng tiếng · public-domain · cc-by · cc-by-sa",
      "type": "string",
      "enum": ["owned", "consent", "contract", "public-domain", "cc-by", "cc-by-sa"]
    },
    "Media": {
      "title": "Media",
      "type": "object",
      "additionalProperties": false,
      "required": ["audio", "video"],
      "properties": {
        "audio": { "type": "string", "pattern": "^[a-z0-9._-]+\\.m4a$", "description": "Tên file audio trong thư mục bài" },
        "video": { "type": ["string", "null"], "pattern": "^[a-z0-9._-]+\\.mp4$", "description": "Tên file video, null nếu không có" }
      }
    },
    "Word": {
      "title": "Word",
      "type": "object",
      "additionalProperties": false,
      "required": ["t", "s", "e", "ipa"],
      "properties": {
        "t": { "$ref": "#/definitions/NonEmptyText", "description": "Từ như trong câu" },
        "s": { "$ref": "#/definitions/Ms", "description": "Thời điểm bắt đầu" },
        "e": { "$ref": "#/definitions/Ms", "description": "Thời điểm kết thúc" },
        "ipa": { "$ref": "#/definitions/NonEmptyText", "description": "IPA, có dấu trọng âm" },
        "weak": { "type": "boolean", "description": "Từ chức năng đọc dạng yếu" },
        "linkNext": { "type": "boolean", "description": "Nối âm với từ kế tiếp" }
      }
    },
    "Segment": {
      "title": "Segment",
      "type": "object",
      "additionalProperties": false,
      "required": ["id", "speaker", "startMs", "endMs", "text", "vi", "words", "shadow"],
      "properties": {
        "id": { "$ref": "#/definitions/SegmentId" },
        "speaker": { "type": "string", "pattern": "^[A-Z]$" },
        "startMs": { "$ref": "#/definitions/Ms" },
        "endMs": { "$ref": "#/definitions/Ms" },
        "text": { "$ref": "#/definitions/NonEmptyText" },
        "vi": { "$ref": "#/definitions/NonEmptyText", "description": "Bản dịch tiếng Việt" },
        "words": { "type": "array", "minItems": 1, "items": { "$ref": "#/definitions/Word" } },
        "shadow": { "type": "boolean", "description": "Câu shadowing trọng tâm" }
      }
    },
    "VocabItem": {
      "title": "VocabItem",
      "type": "object",
      "additionalProperties": false,
      "required": ["term", "ipa", "vi", "segmentId", "startMs", "endMs"],
      "properties": {
        "term": { "$ref": "#/definitions/NonEmptyText" },
        "ipa": { "$ref": "#/definitions/NonEmptyText" },
        "vi": { "$ref": "#/definitions/NonEmptyText" },
        "segmentId": { "$ref": "#/definitions/SegmentId", "description": "Câu ví dụ trong bài" },
        "startMs": { "$ref": "#/definitions/Ms", "description": "Đoạn audio của từ trong bài" },
        "endMs": { "$ref": "#/definitions/Ms" }
      }
    },
    "Mcq": {
      "title": "Mcq",
      "type": "object",
      "additionalProperties": false,
      "required": ["id", "kind", "question", "options", "answer", "segmentId", "startMs", "endMs"],
      "properties": {
        "id": { "type": "string", "pattern": "^q[1-9][0-9]*$" },
        "kind": { "type": "string", "enum": ["main-idea", "detail", "inference"] },
        "question": { "$ref": "#/definitions/NonEmptyText" },
        "options": {
          "type": "array",
          "minItems": 4,
          "maxItems": 4,
          "uniqueItems": true,
          "items": { "$ref": "#/definitions/NonEmptyText" }
        },
        "answer": { "type": "integer", "minimum": 0, "maximum": 3, "description": "Chỉ số phương án đúng" },
        "segmentId": { "$ref": "#/definitions/SegmentId", "description": "Câu chứng minh đáp án" },
        "startMs": { "$ref": "#/definitions/Ms", "description": "Mốc phát lại đoạn chứa đáp án" },
        "endMs": { "$ref": "#/definitions/Ms" }
      }
    },
    "Gap": {
      "title": "Gap",
      "type": "object",
      "additionalProperties": false,
      "required": ["id", "segmentId", "wordStart", "wordCount", "answers", "kind"],
      "properties": {
        "id": { "type": "string", "pattern": "^g[1-9][0-9]*$" },
        "segmentId": { "$ref": "#/definitions/SegmentId" },
        "wordStart": { "type": "integer", "minimum": 0, "description": "Chỉ số từ đầu tiên trong words của câu" },
        "wordCount": { "type": "integer", "minimum": 1, "maximum": 4 },
        "answers": {
          "type": "array",
          "minItems": 1,
          "uniqueItems": true,
          "description": "Các đáp án chấp nhận được",
          "items": { "$ref": "#/definitions/NonEmptyText" }
        },
        "kind": { "type": "string", "enum": ["final-s", "final-ed", "weak-form", "linking", "number", "proper-noun"] }
      }
    },
    "Dictation": {
      "title": "Dictation",
      "type": "object",
      "additionalProperties": false,
      "required": ["id", "segmentId"],
      "properties": {
        "id": { "type": "string", "pattern": "^d[1-9][0-9]*$" },
        "segmentId": { "$ref": "#/definitions/SegmentId" }
      }
    },
    "KeyPoint": {
      "title": "KeyPoint",
      "type": "object",
      "additionalProperties": false,
      "required": ["text", "weight"],
      "properties": {
        "text": { "$ref": "#/definitions/NonEmptyText" },
        "weight": { "type": "integer", "minimum": 1, "maximum": 3 }
      }
    },
    "Summary": {
      "title": "Summary",
      "type": "object",
      "additionalProperties": false,
      "required": ["prompt", "lang", "keyPoints", "sample"],
      "properties": {
        "prompt": { "$ref": "#/definitions/NonEmptyText", "description": "Đề bài tiếng Việt" },
        "lang": { "type": "string", "enum": ["vi", "en"], "description": "Ngôn ngữ người học viết: A2 là vi, B1 trở lên là en" },
        "keyPoints": { "type": "array", "minItems": 3, "maxItems": 5, "items": { "$ref": "#/definitions/KeyPoint" } },
        "sample": { "$ref": "#/definitions/NonEmptyText", "description": "Bài mẫu 40–60 từ" }
      }
    },
    "Tests": {
      "title": "Tests",
      "type": "object",
      "additionalProperties": false,
      "required": ["mcq", "gaps", "dictation", "summary"],
      "properties": {
        "mcq": { "type": "array", "minItems": 3, "maxItems": 5, "items": { "$ref": "#/definitions/Mcq" } },
        "gaps": { "type": "array", "minItems": 6, "maxItems": 10, "items": { "$ref": "#/definitions/Gap" } },
        "dictation": { "type": "array", "minItems": 3, "maxItems": 5, "items": { "$ref": "#/definitions/Dictation" } },
        "summary": { "$ref": "#/definitions/Summary" }
      }
    }
  }
}
```

- **Kiểm tra xong bước:** `node -e "JSON.parse(require('fs').readFileSync('packages/lesson-schema/lesson.schema.json','utf8'));console.log('ok')"` → `ok`.
- **AC:** 1, 2

### Bước 3 — Sinh kiểu TS

- [x] Xong
- **`packages/lesson-schema/scripts/types.mjs`** (tạo):

```js
// Sinh kiểu TypeScript từ lesson.schema.json. Dùng chung cho generate.mjs và check.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compile } from "json-schema-to-typescript";

export const PACKAGE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const SCHEMA_FILE = path.join(PACKAGE_DIR, "lesson.schema.json");
export const GENERATED_FILE = path.join(PACKAGE_DIR, "src", "lesson.generated.ts");

const BANNER = "/* Sinh tự động từ lesson.schema.json bằng `npm run schema:generate`. Không sửa tay. */";

export function readSchema() {
  return JSON.parse(fs.readFileSync(SCHEMA_FILE, "utf8"));
}

export async function generateTypes() {
  // compile có thể sửa object đầu vào nên truyền bản sao.
  return compile(structuredClone(readSchema()), "Lesson", { bannerComment: BANNER, additionalProperties: false });
}
```

- **`packages/lesson-schema/scripts/generate.mjs`** (tạo): import `generateTypes`, `GENERATED_FILE`; ghi kết quả vào `GENERATED_FILE` (utf8, LF); in `Đã ghi packages/lesson-schema/src/lesson.generated.ts`.
- Chạy `node packages/lesson-schema/scripts/generate.mjs` để tạo `src/lesson.generated.ts`. Không sửa tay file sinh ra. File phải có `export interface Lesson`, `Segment`, `Word`, `VocabItem`, `Tests`, `Mcq`, `Gap`, `Dictation`, `Summary`, `KeyPoint`, `Media`. Nếu thư viện đặt tên khác (ví dụ `Lesson1`) → ghi vào **Chặn**, không sửa schema theo ý mình.
- **Kiểm tra xong bước:** chạy generate hai lần, `git -c safe.directory=* status --porcelain packages/lesson-schema/src` chỉ thấy file mới, lần hai không đổi nội dung.
- **AC:** 2

### Bước 4 — Fixture và `schema:check`

- [x] Xong
- **`fixtures/valid/standup-delay-b1.json`:** bài B1 hợp lệ, chủ đề báo trễ tiến độ trong daily standup, dựa trên ví dụ:
  - `id` `standup-delay-b1`, `title` `Báo trễ tiến độ trong daily standup`, `topic` `meetings`, `cefr` `B1`, `accent` `en-IN`, `wpm` `138`, `source` `original-tts`, `license` `owned`, không có `attribution`, `media` `{ "audio": "audio.m4a", "video": null }`, `focus` `["final-s", "linking-cv"]`.
  - Đúng 6 `segments` `s1`…`s6`, người nói luân phiên `A`/`B`, mỗi câu 5–10 từ tiếng Anh tự nhiên về việc trễ hạn (ví dụ câu đầu `Yesterday I finished the login flow.`). Thời gian liên tục, tăng dần; `durationMs` bằng `endMs` của `s6`. Mỗi câu có `words` đủ mọi từ (`t`, `s`, `e`, `ipa`), từ nằm trong khoảng của câu; có ít nhất một từ `weak: true` và một từ `linkNext: true`. `shadow: true` ở `s1`, `s3`, `s5`.
  - Đúng 6 `vocab`, mỗi mục lấy từ hoặc cụm có trong câu `segmentId`, `startMs`/`endMs` khớp thời gian từ đó.
  - `tests`: 3 `mcq` (`q1` main-idea, `q2` detail, `q3` inference), câu hỏi tiếng Việt, 4 phương án tiếng Anh khác nhau; 6 `gaps` (`g1`…`g6`) dùng đủ 6 giá trị `kind`, `wordStart`/`wordCount` nằm trong `words` của câu đó; 3 `dictation` (`d1`…`d3`); `summary` với `lang` `en`, đề tiếng Việt, 3 `keyPoints`, `sample` 40–60 từ tiếng Anh.
- **`fixtures/invalid/*.json`:** mỗi file là một bản vá áp lên fixture đúng, không chép cả bài:

  ```json
  {
    "description": "cefr ngoài A2/B1/B2",
    "base": "standup-delay-b1.json",
    "set": { "/cefr": "C1" },
    "remove": [],
    "expectedErrorPath": "/cefr"
  }
  ```

  Tạo đúng 11 file:

  | File | `set` | `remove` | `expectedErrorPath` |
  | --- | --- | --- | --- |
  | `cefr-khong-hop-le.json` | `/cefr`: `"C1"` | — | `/cefr` |
  | `thieu-tests.json` | — | `/tests` | `""` |
  | `truong-thua.json` | `/extra`: `true` | — | `""` |
  | `thoi-gian-am.json` | `/segments/0/startMs`: `-1` | — | `/segments/0/startMs` |
  | `thoi-gian-so-thuc.json` | `/durationMs`: `74200.5` | — | `/durationMs` |
  | `id-khong-phai-slug.json` | `/id`: `"Standup Delay"` | — | `/id` |
  | `video-sai-kieu.json` | `/media/video`: `1` | — | `/media/video` |
  | `mcq-thieu-phuong-an.json` | — | `/tests/mcq/0/options/3` | `/tests/mcq/0/options` |
  | `mcq-dap-an-ngoai-pham-vi.json` | `/tests/mcq/0/answer`: `4` | — | `/tests/mcq/0/answer` |
  | `qua-it-cho-trong.json` | — | `/tests/gaps/5` | `/tests/gaps` |
  | `tom-tat-sai-ngon-ngu.json` | `/tests/summary/lang`: `"fr"` | — | `/tests/summary/lang` |

  `description` là một câu tiếng Việt ngắn mô tả lỗi.

- **`packages/lesson-schema/scripts/fixtures.mjs`** (tạo). Có JSDoc để TS suy ra kiểu khi test import:

```js
/**
 * @typedef {{ name: string, data: unknown }} ValidFixture
 * @typedef {{ name: string, description: string, data: unknown, expectedErrorPath: string }} InvalidFixture
 */

/** Áp bản vá: `set` trước (tạo hoặc thay key/chỉ số), rồi `remove` (xóa key hoặc splice phần tử mảng).
 *  Con trỏ JSON dạng "/a/0/b", không hỗ trợ ký tự thoát ~0 ~1. Cha của con trỏ phải tồn tại, không thì throw. */
export function applyPatch(base, set, remove) { /* structuredClone(base) rồi áp */ }

/** @returns {{ valid: ValidFixture[], invalid: InvalidFixture[] }} — đọc fixtures/valid và fixtures/invalid, sắp theo tên file. */
export function loadFixtures() {}
```

- **`packages/lesson-schema/scripts/check.mjs`** (tạo), làm ba việc theo thứ tự, mỗi việc in một dòng `ĐẠT  …` hoặc `LỖI  …` kèm chi tiết, cuối cùng `process.exit(1)` nếu có lỗi:
  1. `new Ajv({ allErrors: true, strict: true, allowUnionTypes: true })` rồi `ajv.compile(readSchema())`; throw → `LỖI  schema: <message>`. Đạt → `ĐẠT  schema hợp lệ (draft-07)`.
  2. So `await generateTypes()` với nội dung `GENERATED_FILE` (đổi `\r\n` thành `\n` trước khi so). Lệch → `LỖI  src/lesson.generated.ts lệch với lesson.schema.json — chạy npm run schema:generate`. Đạt → `ĐẠT  kiểu TS khớp schema`.
  3. Mọi fixture đúng phải đạt; mọi fixture sai phải trượt và có lỗi với `instancePath === expectedErrorPath`. Sai → in tên file và các lỗi Ajv (`<instancePath> <message>`). Đạt → `ĐẠT  fixture: 1 đúng, 11 sai`.
- **Kiểm tra xong bước:** `node packages/lesson-schema/scripts/check.mjs` → ba dòng `ĐẠT`, mã thoát 0. Thử sửa tạm `"maxItems": 2` của `focus` thành `3`, chạy lại → `LỖI` dòng kiểu TS lệch, mã 1; trả lại như cũ.
- **AC:** 2

### Bước 5 — `validateLesson` và unit test

- [x] Xong
- **`packages/lesson-schema/src/index.ts`** (tạo):

```ts
import Ajv from "ajv";
import schema from "../lesson.schema.json";
import type { Lesson } from "./lesson.generated";

export type * from "./lesson.generated";
export { schema as lessonSchema };

export type LessonError = { path: string; message: string };
export type LessonValidation = { ok: true; lesson: Lesson } | { ok: false; errors: LessonError[] };

const ajv = new Ajv({ allErrors: true, strict: true, allowUnionTypes: true });
const validate = ajv.compile<Lesson>(schema);

export function validateLesson(data: unknown): LessonValidation {
  if (validate(data)) return { ok: true, lesson: data };
  return {
    ok: false,
    errors: (validate.errors ?? []).map((error) => ({ path: error.instancePath, message: error.message ?? "không hợp lệ" })),
  };
}
```

- **`packages/lesson-schema/src/index.test.ts`** (tạo), Vitest, import `loadFixtures` từ `../scripts/fixtures.mjs`:
  - `it.each` fixture đúng → `ok === true` và `lesson.id === data.id`.
  - `it.each` fixture sai → `ok === false` và `errors.some(e => e.path === expectedErrorPath)`.
  - `null`, `"abc"`, `[]` → `ok === false`.
  - Mọi lỗi có `message` là chuỗi khác rỗng.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types test` → hai dòng `ĐẠT`.
- **AC:** 1, 2

### Bước 6 — `verify.mjs`: bước `schema` và `pipeline`

- [x] Xong
- **File:** `scripts/agents/verify.mjs` (sửa).
- **Code hiện tại:**

```js
const STEPS = {
  lint: [["node_modules/eslint/bin/eslint.js"]],
  types: [[NEXT, "typegen"], ["node_modules/typescript/bin/tsc", "--noEmit"]],
  test: [["node_modules/vitest/vitest.mjs", "run"]],
  build: [[NEXT, "build"]],
};
```

- **Làm gì:**
  1. Thêm hằng `PYTHON` = `pipeline/.venv/Scripts/python.exe` trên `win32`, `pipeline/.venv/bin/python` ở nơi khác.
  2. `STEPS` theo thứ tự `lint`, `types`, `test`, `schema` (`[["packages/lesson-schema/scripts/check.mjs"]]`), `pipeline` (`[[PYTHON, "-m", "pytest"]]`), `build`.
  3. Lệnh có file đầu là `PYTHON` thì chạy thẳng `path.join(ROOT, PYTHON)` với các tham số còn lại, `cwd` = `ROOT/pipeline`, env thêm `PYTHONUTF8=1`. Lệnh khác giữ như cũ (`process.execPath`, `cwd` = `ROOT`).
  4. Thiếu file: `pipeline` → `LỖI  pipeline: chưa có pipeline/.venv — cài uv (https://docs.astral.sh/uv/) rồi chạy: uv --directory pipeline sync`; bước khác giữ `LỖI  <bước>: thiếu <file>, chạy npm install`. Bỏ nhánh `BỎ QUA test` vì Vitest đã cài.
  5. Sửa chú thích đầu file: mặc định chạy `lint, types, test, schema, pipeline, build`; ví dụ `node scripts/agents/verify.mjs types lint`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs schema` → `ĐẠT  schema`; `node scripts/agents/verify.mjs foo` → mã 2, liệt kê 6 bước hợp lệ.
- **AC:** 1, 2

### Bước 7 — `pipeline/`: lệnh `validate` và pytest

- [x] Xong
- Điều phối viên đã tạo `pyproject.toml`, `.python-version`, `uv.lock`, `.venv`, `src/noidi_pipeline/__init__.py`. Không sửa các file đó.
- **`pipeline/src/noidi_pipeline/schema.py`** (tạo):

```python
"""Kiểm tra lesson.json bằng schema dùng chung ở packages/lesson-schema."""

import json
from dataclasses import dataclass
from functools import cache
from pathlib import Path

from jsonschema import Draft7Validator

# schema.py -> noidi_pipeline -> src -> pipeline -> gốc repo (project cài dạng editable bằng uv).
SCHEMA_PATH = Path(__file__).resolve().parents[3] / "packages" / "lesson-schema" / "lesson.schema.json"


@dataclass(frozen=True)
class LessonError:
    path: str  # JSON Pointer, gốc là ""
    message: str


@cache
def load_schema() -> dict:
    return json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))


def validate_lesson(data: object) -> list[LessonError]:
    validator = Draft7Validator(load_schema())
    errors = sorted(validator.iter_errors(data), key=lambda e: [str(p) for p in e.absolute_path])
    return [LessonError("".join(f"/{p}" for p in e.absolute_path), e.message) for e in errors]
```

- **`pipeline/src/noidi_pipeline/cli.py`** (tạo): `app = typer.Typer(help="Pipeline sản xuất nội dung NóiĐi.", no_args_is_help=True)`; có `@app.callback()` rỗng (docstring `"""Pipeline sản xuất nội dung NóiĐi."""`) để `validate` luôn là lệnh con. Lệnh:

```python
@app.command()
def validate(path: Annotated[Path, typer.Argument(exists=True, dir_okay=False, readable=True, help="Đường dẫn lesson.json")]) -> None:
    """Kiểm tra một lesson.json theo schema."""
```

  - Đọc file `utf-8`, `json.loads`. Lỗi `UnicodeDecodeError` hoặc `json.JSONDecodeError` → stderr `Không đọc được JSON: {path}: {lỗi}`, `typer.Exit(2)`.
  - Có lỗi schema → mỗi lỗi một dòng stderr `  {e.path or "/"}: {e.message}`, rồi `Không hợp lệ: {path} ({n} lỗi)`, `typer.Exit(1)`.
  - Không lỗi → stdout `Hợp lệ: {path}`.
  - In bằng `typer.echo(..., err=True)` cho stderr.
- **`pipeline/tests/conftest.py`** (tạo): hằng `FIXTURES = Path(__file__).resolve().parents[2] / "packages" / "lesson-schema" / "fixtures"`; hàm `apply_patch(base, set_, remove)` cùng nghĩa với `applyPatch` ở bước 4 (deepcopy, `set` trước, `remove` sau, mảng thì `pop`); fixture pytest `valid_fixtures()` trả `list[tuple[str, dict]]`, `invalid_fixtures()` trả `list[tuple[str, dict, str]]` (tên, dữ liệu đã vá, `expectedErrorPath`).
- **`pipeline/tests/test_validate.py`** (tạo), dùng `typer.testing.CliRunner`:
  - `Draft7Validator.check_schema(load_schema())` không lỗi.
  - Mỗi fixture đúng: `validate_lesson` trả `[]`; CLI trên file đó → mã 0, có `Hợp lệ`.
  - Mỗi fixture sai (`pytest.mark.parametrize` theo tên file): `expectedErrorPath` nằm trong `[e.path for e in validate_lesson(data)]`.
  - Một fixture sai ghi ra `tmp_path` rồi chạy CLI → mã 1, có `Không hợp lệ`.
  - File `{` trong `tmp_path` → mã 2.
  - File không tồn tại → mã 2.
  - Gọi CLI dạng `runner.invoke(app, ["validate", str(path)])`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs pipeline` → `ĐẠT  pipeline`. Trong sandbox Codex, Python của `uv` nằm dưới `C:\Users\...` nên có thể lỗi `EPERM`/`Access is denied`. Khi đó ghi "pipeline: không chạy được trong sandbox" vào báo cáo, **không** coi là Chặn, làm tiếp bước 8; điều phối viên sẽ chạy.
- **AC:** 1, 2

### Bước 8 — CI

- [x] Xong
- **File:** `.github/workflows/ci.yml` (tạo), đúng nội dung:

```yaml
name: CI

on:
  pull_request:
  push:
    branches: [main]

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true

permissions:
  contents: read

jobs:
  web:
    name: web
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: npm
      - run: npm ci
      - name: Lint
        run: npm run lint
      - name: Kiểm tra kiểu
        run: npm run typecheck
      - name: Unit test
        run: npm test
      - name: Kiểm tra schema
        run: npm run schema:check

  pipeline:
    name: pipeline
    runs-on: ubuntu-latest
    timeout-minutes: 10
    defaults:
      run:
        working-directory: pipeline
    steps:
      - uses: actions/checkout@v7
      - uses: astral-sh/setup-uv@v10
        with:
          enable-cache: true
          cache-dependency-glob: pipeline/uv.lock
      - run: uv sync --locked
      - name: Pytest
        run: uv run pytest
```

- Không chạy `next build` trong CI: Vercel build mỗi PR và có status riêng.
- **Kiểm tra xong bước:** `node -e "const s=require('fs').readFileSync('.github/workflows/ci.yml','utf8');for(const k of ['npm run lint','npm run typecheck','npm test','npm run schema:check','uv run pytest'])if(!s.includes(k))throw k;console.log('ok')"` → `ok`.
- **AC:** 2

### Bước 9 — Tài liệu

- [x] Xong
- **`README.md`:** thay mục `## Chạy local` (đến hết dòng `Lệnh khác: ...`) bằng:

  ````markdown
  ## Chạy local

  Cần Node 24 (`nvm install 24 && nvm use 24`, xem `.nvmrc`) và [uv](https://docs.astral.sh/uv/) cho pipeline Python (Windows: `winget install --id=astral-sh.uv -e`).

  ```bash
  npm install
  uv --directory pipeline sync   # tạo pipeline/.venv, tự tải Python 3.12
  npm run dev                    # http://localhost:3000
  ```

  Kiểm tra toàn bộ trước khi mở PR — lint, kiểu, unit test, schema bài học, pytest:

  ```bash
  npm run check
  ```

  | Lệnh | Việc |
  | --- | --- |
  | `npm run lint` · `npm run typecheck` · `npm test` | Từng bước kiểm tra của app |
  | `npm run schema:check` | Schema hợp lệ, kiểu TS khớp schema, fixture đúng/sai |
  | `npm run schema:generate` | Sinh lại `packages/lesson-schema/src/lesson.generated.ts` sau khi sửa schema |
  | `npm run pipeline:test` | Pytest của pipeline |
  | `uv --directory pipeline run noidi validate <lesson.json>` | Kiểm tra một bài theo schema |
  | `npm run build` | Build production |

  ## Cấu trúc

  | Thư mục | Nội dung |
  | --- | --- |
  | `src/` | App Next.js |
  | `packages/lesson-schema/` | `lesson.schema.json` — hợp đồng dữ liệu bài học, nguồn chuẩn cho cả app và pipeline; kiểu TS sinh tự động |
  | `pipeline/` | CLI Python sản xuất nội dung (`uv`, Typer) |

  ## CI và triển khai

  - **CI** (`.github/workflows/ci.yml`) chạy trên mỗi PR và mỗi lần push lên `main`: job `web` (lint, kiểu, unit test, schema) và `pipeline` (pytest).
  - **Không merge khi CI đỏ.** Repo private gói free không bật được branch protection, nên đây là quy tắc làm việc, không phải chặn tự động.
  - **Preview:** Vercel build mỗi PR và gắn link preview vào PR.
  - **Production:** merge vào `main` thì Vercel tự triển khai.
  - **Quay về bản trước:** Vercel → project → Deployments → bản production trước đó → menu `⋯` → **Instant Rollback**. Sau khi sửa lỗi, merge bản sửa rồi promote deployment mới lên production.
  - Không có khóa bí mật nào trong repo; biến môi trường ghi tên ở `.env.example`, giá trị thật để trong Vercel và `.env.local`.
  ````

  Dòng `## Công nghệ` cuối file: `Dự kiến: Supabase, Playwright, Vitest, pipeline nội dung bằng Python.` → `Vitest; JSON Schema (Ajv); pipeline Python 3.12 (uv, Typer, jsonschema, pytest); GitHub Actions; Vercel. Dự kiến: Supabase, Playwright.`
- **`docs/context/architecture.md`:** mục `## Hiện trạng repo (2026-11-01)` → `(2026-11-03)`; dòng `- Chưa có: DB, đăng nhập, test, CI, pipeline nội dung.` thay bằng:

  ```markdown
  - npm workspaces: `packages/lesson-schema/` (`@noidi/lesson-schema`) — `lesson.schema.json` (draft-07) là nguồn chuẩn; `src/lesson.generated.ts` sinh tự động; `validateLesson()` dùng Ajv.
  - `pipeline/`: dự án `uv` (Python 3.12, Typer), lệnh `noidi validate`, đọc thẳng `packages/lesson-schema/lesson.schema.json`.
  - Vitest (unit), pytest (pipeline), GitHub Actions CI (`web`, `pipeline`), Vercel Git integration (preview mỗi PR, production từ `main`). Node 24.
  - Chưa có: DB, đăng nhập, E2E.
  ```

- **`docs/context/conventions.md`:**
  - Mục `## Kiểm thử`, thêm sau dòng Unit: `- Python (pipeline): pytest trong \`pipeline/tests/\`.`; thêm dòng `- Sửa \`lesson.schema.json\` → chạy \`npm run schema:generate\` và commit cả file kiểu sinh ra; thêm fixture đúng/sai trong \`packages/lesson-schema/fixtures/\`.`
  - Mục `## Git`, thêm: `- CI (\`.github/workflows/ci.yml\`) phải xanh trước khi merge. Repo không có branch protection, nên không merge khi CI đỏ là quy tắc bắt buộc.`
  - Bảng `## Lệnh`: dòng `Kiểm tra kiểu` → `npm run typecheck`; dòng `Test` → `npm test`; thêm sau `Build`: `| Kiểm tra toàn bộ (lint, kiểu, test, schema, pytest) | \`npm run check\` |`, `| Schema bài học | \`npm run schema:check\` · \`npm run schema:generate\` |`, `| Pytest | \`npm run pipeline:test\` |`.
- **`docs/agents/setup.md`:** dòng `node -v            # cần Node 20.9 trở lên (theo Next.js 16.4)` → `node -v            # cần Node 24 (xem .nvmrc)`; thêm ngay sau dòng đó `uv --version       # pipeline Python; cài: winget install --id=astral-sh.uv -e, rồi uv --directory pipeline sync`. Dòng `node scripts/agents/verify.mjs                     # lint, types, test, build` → `# lint, types, test, schema, pipeline, build`.
- **`AGENTS.md`**, mục `## Lệnh`, hai dòng đầu thay bằng:

  ```markdown
  - `npm run dev` · `npm run check` (lint, kiểu, test, schema, pytest) · `npm run build`
  - Trong sandbox Codex (`npm`/`npx` báo EPERM): `node scripts/agents/verify.mjs [lint types test schema pipeline build]`
  ```

  Không đụng khối đầu file do `next dev` sinh ra.
- **`scripts/agents/codex-implement.sh`:** trong prompt, `node scripts/agents/verify.mjs [lint types test build]` → `node scripts/agents/verify.mjs [lint types test schema pipeline build]`; dòng mục báo cáo `### Lệnh xác minh (lint, types, test, build: ...)` → `(lint, types, test, schema, pipeline, build: ...)`. Không đổi gì khác.
- **`docs/agents/run-story/03-implement.md`:** `(mỗi bước một dòng, chỉ in phần lỗi; test bị bỏ qua nếu chưa cài Vitest)` → `(mỗi bước một dòng, chỉ in phần lỗi)`.
- **`.github/pull_request_template.md`:** thêm cuối file:

  ```markdown
  ### Trước khi merge

  - [ ] CI xanh (`web`, `pipeline`) — không merge khi CI đỏ
  - [ ] Đã xem link preview Vercel
  ```

- **`docs/agents/templates/pr-body.md`:** thêm cùng khối `### Trước khi merge` ngay trước `### Review`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint` → `ĐẠT`; `git -c safe.directory=* diff --stat` có đủ các file trong mục này.
- **AC:** 1, 2, 4

## 8. Kiểm thử

| AC | Loại | File / cách | Ca kiểm thử |
| --- | --- | --- | --- |
| 1 | unit | `packages/lesson-schema/src/index.test.ts` | fixture đúng đạt; 11 fixture sai trượt đúng chỗ; đầu vào không phải object |
| 1 | unit | `pipeline/tests/test_validate.py` | cùng fixture qua Python; CLI mã 0/1/2 |
| 1 | tay (điều phối viên) | `npm run check` trên Windows | 5 dòng `ĐẠT` |
| 2 | CI | `.github/workflows/ci.yml` | PR của story: `web`, `pipeline` xanh. PR nháp tạm làm hỏng lần lượt lint, kiểu, test, schema, pytest → job đỏ; đóng PR, xóa nhánh |
| 2 | script | `schema:check` | kiểu lệch schema → mã 1 (bước 4) |
| 3 | tay (pha 4) | PR trên GitHub | có link preview Vercel; quét secret: `git grep -nIE "(sk-[A-Za-z0-9]{20,}\|AKIA[0-9A-Z]{16}\|-----BEGIN [A-Z ]*PRIVATE KEY)"` không ra gì |
| 4 | tay (sau khi bạn merge) | Vercel | có deployment production từ `main`; Instant Rollback về bản trước rồi promote lại |
| Kỳ vọng < 5 phút | tay | PR | đo từ lúc push đến lúc có link preview |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
```

Mong đợi: 6 dòng `ĐẠT` (lint, types, test, schema, pipeline, build). Trong sandbox Codex, `pipeline` có thể lỗi quyền như ghi ở bước 7; ghi vào báo cáo.

## 10. Không được làm

- Không sửa `src/**`, `next.config.ts`, `package-lock.json`, `pipeline/pyproject.toml`, `pipeline/uv.lock`, `pipeline/.python-version`, `docs/plan/**`, `docs/work/**` (trừ đánh dấu `[x]` trong file này).
- Không sửa tay `packages/lesson-schema/src/lesson.generated.ts`.
- Không thêm thư viện ngoài mục 2; không dùng `ajv-formats`, Zod, ruff, mypy.
- Không thêm biến môi trường, secret, token Vercel; không thêm bước deploy vào CI.
- Không đổi khối đầu `AGENTS.md` do `next dev` sinh.
- Không đổi script `dev`, `build`, `start`, `lint` hiện có.

## 11. Câu hỏi còn mở

(không có)
