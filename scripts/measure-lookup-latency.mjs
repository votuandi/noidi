#!/usr/bin/env node
/**
 * Đo độ trễ POST /api/vocab/lookup cho 3 nhánh (30 mẫu/nhánh):
 *   1. approved  — từ có sẵn trong vocab đã duyệt
 *   2. cache_hit — từ ngoài vocab đã có trong vocab_lookup_cache
 *   3. cache_miss — từ ngoài vocab chưa có cache (cần bật NOIDI_LOOKUP_ENABLED=1 + OPENAI_API_KEY)
 *
 * Cách dùng:
 *   APP_URL=http://localhost:8050 LOOKUP_COOKIE="noidi_session=..." node scripts/measure-lookup-latency.mjs
 *
 * Tuỳ chọn env:
 *   LOOKUP_SLUG=standup-delay-b1
 *   LOOKUP_VERSION=1
 *   LOOKUP_SAMPLES=30
 *   LOOKUP_THRESHOLD_MS=2000
 */

import crypto from "node:crypto";

const APP_URL = (process.env.APP_URL || "http://localhost:8050").replace(/\/$/, "");
const COOKIE = process.env.LOOKUP_COOKIE || "";
const SLUG = process.env.LOOKUP_SLUG || "standup-delay-b1";
const VERSION = Number(process.env.LOOKUP_VERSION || "1");
const SAMPLES = Number(process.env.LOOKUP_SAMPLES || "30");
const THRESHOLD_MS = Number(process.env.LOOKUP_THRESHOLD_MS || "2000");

if (!COOKIE) {
  console.error("Thiếu LOOKUP_COOKIE (ví dụ: LOOKUP_COOKIE='noidi_session=...').");
  process.exit(2);
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

async function callLookup(segmentId, fromWord, toWord) {
  const started = performance.now();
  const res = await fetch(`${APP_URL}/api/vocab/lookup`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: APP_URL,
      Cookie: COOKIE,
    },
    body: JSON.stringify({
      slug: SLUG,
      version: VERSION,
      segmentId,
      fromWord,
      toWord,
      requestId: crypto.randomUUID(),
    }),
  });
  const elapsed = performance.now() - started;
  const body = res.ok ? await res.json() : await res.text();
  return { status: res.status, elapsed, body };
}

async function measureBranch(name, pickWord) {
  const timings = [];
  let failures = 0;

  for (let i = 0; i < SAMPLES; i++) {
    const { segmentId, fromWord, toWord } = pickWord(i);
    const res = await callLookup(segmentId, fromWord, toWord);
    if (res.status !== 200) {
      failures += 1;
      console.error(`  [${name}] mẫu #${i + 1} lỗi HTTP ${res.status}:`, res.body);
      continue;
    }
    timings.push(res.elapsed);
  }

  timings.sort((a, b) => a - b);
  const p50 = percentile(timings, 50);
  const p95 = percentile(timings, 95);
  const max = timings[timings.length - 1] ?? 0;
  const pass = failures === 0 && timings.length === SAMPLES && p95 < THRESHOLD_MS;

  console.log(
    `${pass ? "ĐẠT" : "LỖI"}  ${name.padEnd(12)} | n=${timings.length}/${SAMPLES} | p50=${p50.toFixed(1)}ms | p95=${p95.toFixed(1)}ms | max=${max.toFixed(1)}ms | ngưỡng<${THRESHOLD_MS}ms`,
  );
  return pass;
}

async function main() {
  console.log(`Đo độ trễ /api/vocab/lookup tại ${APP_URL} (slug=${SLUG}, v${VERSION}, n=${SAMPLES}/nhánh)`);

  // 1. Nhánh từ đã duyệt: "finished" ở s1 word 2 (standup-delay-b1)
  const okApproved = await measureBranch("approved", () => ({
    segmentId: "s1",
    fromWord: 2,
    toWord: 2,
  }));

  // 2. Nhánh cache hit: gọi làm ấm 1 lần rồi đo 30 mẫu
  await callLookup("s1", 0, 0);
  const okCacheHit = await measureBranch("cache_hit", () => ({
    segmentId: "s1",
    fromWord: 0,
    toWord: 0,
  }));

  // 3. Nhánh cache miss: xoay vòng các từ/cụm khác nhau (chỉ chạy nếu LOOKUP_MEASURE_MISS=1)
  let okCacheMiss = true;
  if (process.env.LOOKUP_MEASURE_MISS === "1") {
    const missTargets = [
      { segmentId: "s1", fromWord: 0, toWord: 1 },
      { segmentId: "s1", fromWord: 1, toWord: 2 },
      { segmentId: "s2", fromWord: 0, toWord: 0 },
      { segmentId: "s2", fromWord: 0, toWord: 1 },
      { segmentId: "s3", fromWord: 0, toWord: 0 },
      { segmentId: "s3", fromWord: 0, toWord: 1 },
    ];
    okCacheMiss = await measureBranch("cache_miss", (i) => missTargets[i % missTargets.length]);
  } else {
    console.log("BỎ QUA cache_miss (đặt LOOKUP_MEASURE_MISS=1 với NOIDI_LOOKUP_ENABLED=1 để đo miss thật)");
  }

  if (!okApproved || !okCacheHit || !okCacheMiss) {
    process.exit(1);
  }
}

await main();
