#!/usr/bin/env node
/**
 * Đo độ trễ POST /api/vocab/lookup cho 3 nhánh (30 mẫu/nhánh):
 *   1. approved   — từ có sẵn trong vocab đã duyệt
 *   2. cache_hit  — từ ngoài vocab đã có trong vocab_lookup_cache
 *   3. cache_miss — 30 tổ hợp từ/cụm khác nhau chưa có cache (cần bật NOIDI_LOOKUP_ENABLED=1 + OPENAI_API_KEY)
 *
 * Cách dùng:
 *   APP_URL=http://localhost:8050 LOOKUP_COOKIE="noidi_session=..." node scripts/measure-lookup-latency.mjs
 *
 * Tuỳ chọn env:
 *   LOOKUP_COOKIE_2="noidi_session=..." (tuỳ chọn: dùng 2 tài khoản để chia đều 30 miss mà không phải chờ qua phút mới)
 *   LOOKUP_SLUG=standup-delay-b1
 *   LOOKUP_VERSION=1
 *   LOOKUP_SAMPLES=30
 *   LOOKUP_THRESHOLD_MS=2000
 *   LOOKUP_MEASURE_MISS=1
 */

import crypto from "node:crypto";

const APP_URL = (process.env.APP_URL || "http://localhost:8050").replace(/\/$/, "");
const COOKIE_1 = process.env.LOOKUP_COOKIE || "";
const COOKIE_2 = process.env.LOOKUP_COOKIE_2 || "";
const SLUG = process.env.LOOKUP_SLUG || "standup-delay-b1";
const VERSION = Number(process.env.LOOKUP_VERSION || "1");
const SAMPLES = Number(process.env.LOOKUP_SAMPLES || "30");
const THRESHOLD_MS = Number(process.env.LOOKUP_THRESHOLD_MS || "2000");
const QUOTA_PER_MINUTE = 18;

if (!COOKIE_1) {
  console.error("Thiếu LOOKUP_COOKIE (ví dụ: LOOKUP_COOKIE='noidi_session=...').");
  process.exit(2);
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

/**
 * Sinh >= 30 tổ hợp (segmentId, fromWord, toWord) phân biệt trên 6 câu của bài mẫu
 * (mỗi câu có >= 5 từ), tránh trùng với (s1, 0, 0) dùng cho cache_hit.
 */
function buildDistinctMissTargets(count) {
  const segments = ["s1", "s2", "s3", "s4", "s5", "s6"];
  const spans = [
    [0, 1],
    [1, 2],
    [2, 3],
    [0, 2],
    [1, 3],
    [0, 3],
  ];
  const targets = [];
  for (const [fromWord, toWord] of spans) {
    for (const segmentId of segments) {
      targets.push({ segmentId, fromWord, toWord });
      if (targets.length >= count) return targets;
    }
  }
  return targets;
}

async function waitForNextMinute() {
  const ms = 60_000 - (Date.now() % 60_000) + 1500;
  console.log(`  [cache_miss] tạm nghỉ ${(ms / 1000).toFixed(1)}s để sang phút mới (tránh chạm quota 20 miss/phút)...`);
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function callLookup(segmentId, fromWord, toWord, cookie = COOKIE_1) {
  const started = performance.now();
  const res = await fetch(`${APP_URL}/api/vocab/lookup`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: APP_URL,
      Cookie: cookie,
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

async function measureBranch(name, pickWord, options = {}) {
  const timings = [];
  let failures = 0;

  for (let i = 0; i < SAMPLES; i++) {
    if (options.respectQuota && !COOKIE_2 && i > 0 && i % QUOTA_PER_MINUTE === 0) {
      await waitForNextMinute();
    }
    const cookie = options.respectQuota && COOKIE_2 && i % 2 === 1 ? COOKIE_2 : COOKIE_1;
    const { segmentId, fromWord, toWord } = pickWord(i);
    const res = await callLookup(segmentId, fromWord, toWord, cookie);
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

  // 3. Nhánh cache miss: 30 tổ hợp phân biệt (chỉ chạy nếu LOOKUP_MEASURE_MISS=1)
  let okCacheMiss = true;
  if (process.env.LOOKUP_MEASURE_MISS === "1") {
    const missTargets = buildDistinctMissTargets(SAMPLES);
    okCacheMiss = await measureBranch(
      "cache_miss",
      (i) => missTargets[i],
      { respectQuota: true },
    );
  } else {
    console.log("BỎ QUA cache_miss (đặt LOOKUP_MEASURE_MISS=1 với NOIDI_LOOKUP_ENABLED=1 để đo miss thật)");
  }

  if (!okApproved || !okCacheHit || !okCacheMiss) {
    process.exit(1);
  }
}

await main();
