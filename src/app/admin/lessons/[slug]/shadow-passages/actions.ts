"use server";

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { refresh } from "next/cache";
import { validateLesson } from "@noidi/lesson-schema";
import { adminCopy } from "../../../../../content/admin";
import { parseAudioTranscript } from "../../../../../features/admin/audio-state";
import { isValidSlug } from "../../../../../features/admin/content-dir";
import { pipelineEnabled } from "../../../../../features/admin/pipeline/flag";
import { contentRoot } from "../../../../../features/admin/pipeline/run";
import { localSegments } from "../../../../../features/admin/preview";
import { segmentsFromPayload } from "../../../../../features/player/controls";
import { validateShadowPassageIds } from "../../../../../features/shadowing/passages";
import { requireAdmin } from "../../../../../lib/auth/session";
import { pgError, withUser } from "../../../../../lib/db";

export type SaveShadowPassagesResult =
  | { ok: true; source: "local" }
  | { ok: true; source: "db"; version: number }
  | { ok: false; error: string };

type ParsedInput = {
  slug: string;
  source: "local" | "db";
  base: string;
  passages: string[][];
};

function parseInput(input: unknown): ParsedInput | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  if (typeof raw.slug !== "string" || !isValidSlug(raw.slug)) return null;
  if (raw.source !== "local" && raw.source !== "db") return null;
  if (typeof raw.base !== "string" || !raw.base.trim()) return null;
  if (!Array.isArray(raw.passages) || raw.passages.length === 0) return null;

  const passages: string[][] = [];
  for (const group of raw.passages) {
    if (!Array.isArray(group) || group.length === 0) return null;
    const ids: string[] = [];
    for (const id of group) {
      if (typeof id !== "string" || !/^s[1-9][0-9]*$/.test(id)) return null;
      ids.push(id);
    }
    passages.push(ids);
  }

  return {
    slug: raw.slug,
    source: raw.source,
    base: raw.base.trim(),
    passages,
  };
}

export async function saveShadowPassages(input: unknown): Promise<SaveShadowPassagesResult> {
  const user = await requireAdmin("/admin/lessons");
  const errors = adminCopy.shadowPassages.errors;

  const parsed = parseInput(input);
  if (!parsed) return { ok: false, error: errors.invalid };

  const { slug, source, base, passages } = parsed;

  if (source === "local") {
    if (!pipelineEnabled()) return { ok: false, error: errors.localOff };
    const folder = path.join(contentRoot(), slug);
    let rawTranscript: Record<string, unknown>;
    try {
      const text = await readFile(path.join(folder, "audio", "transcript.json"), "utf8");
      const json: unknown = JSON.parse(text);
      if (!json || typeof json !== "object" || Array.isArray(json)) {
        return { ok: false, error: errors.invalid };
      }
      rawTranscript = json as Record<string, unknown>;
    } catch {
      return { ok: false, error: errors.notFound };
    }

    const transcript = parseAudioTranscript(rawTranscript);
    if (!transcript) return { ok: false, error: errors.invalid };
    if (transcript.createdAt !== base) return { ok: false, error: errors.stale };

    const segments = localSegments(transcript.lines, []);
    const validPassages = validateShadowPassageIds(segments, passages);
    if (!validPassages) return { ok: false, error: errors.invalid };

    try {
      await writeFile(
        path.join(folder, "shadow-passages.json"),
        `${JSON.stringify({ version: 1, passages: validPassages }, null, 2)}\n`,
        "utf8",
      );
    } catch {
      return { ok: false, error: errors.unknown };
    }

    refresh();
    return { ok: true, source: "local" };
  }

  const version = Number(base);
  if (!/^[1-9][0-9]*$/.test(base) || !Number.isSafeInteger(version)) {
    return { ok: false, error: errors.invalid };
  }

  try {
    const result = await withUser(user, async (db) => {
      const lesson = await db.one<{ id: string }>(
        "select id from public.lesson where slug = $1",
        [slug],
      );
      if (!lesson) return { ok: false as const, error: errors.notFound };

      const content = await db.one<{ payload: unknown }>(
        "select payload from public.lesson_content where lesson_id = $1 and version = $2",
        [lesson.id, version],
      );
      if (!content || !content.payload || typeof content.payload !== "object" || Array.isArray(content.payload)) {
        return { ok: false as const, error: errors.stale };
      }

      const parsedSegments = segmentsFromPayload(content.payload);
      if (!parsedSegments) return { ok: false as const, error: errors.invalid };

      const validPassages = validateShadowPassageIds(parsedSegments.segments, passages);
      if (!validPassages) return { ok: false as const, error: errors.invalid };

      const nextPayload = {
        ...(content.payload as Record<string, unknown>),
        shadowPassages: validPassages,
      };
      if (!validateLesson(nextPayload).ok) {
        return { ok: false as const, error: errors.invalid };
      }

      const saved = await db.one<{ version: number }>(
        "select public.save_lesson_content($1, $2, $3::jsonb) as version",
        [lesson.id, version, JSON.stringify(nextPayload)],
      );
      return saved
        ? { ok: true as const, source: "db" as const, version: saved.version }
        : { ok: false as const, error: errors.unknown };
    });

    if (result.ok) refresh();
    return result;
  } catch (error) {
    const pg = pgError(error);
    return {
      ok: false,
      error:
        pg.code === "P0001"
          ? pg.message === "stale_version"
            ? errors.stale
            : errors.invalid
          : adminCopy.databaseError,
    };
  }
}
