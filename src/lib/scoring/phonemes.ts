const ASCII_TO_IPA: Record<string, string> = {
  // ARPAbet & SAPI vowels
  aa: "ɑ",
  ae: "æ",
  ah: "ʌ",
  ao: "ɔ",
  aw: "aʊ",
  ax: "ə",
  axr: "ɚ",
  ay: "aɪ",
  eh: "ɛ",
  er: "ɝ",
  ey: "eɪ",
  ih: "ɪ",
  ix: "ᵻ",
  iy: "i",
  ow: "oʊ",
  oy: "ɔɪ",
  uh: "ʊ",
  uw: "u",
  // ARPAbet & SAPI consonants
  b: "b",
  ch: "tʃ",
  d: "d",
  dh: "ð",
  dx: "ɾ",
  el: "əl",
  em: "əm",
  en: "ən",
  f: "f",
  g: "ɡ",
  hh: "h",
  h: "h",
  jh: "dʒ",
  k: "k",
  l: "l",
  m: "m",
  n: "n",
  ng: "ŋ",
  p: "p",
  q: "ʔ",
  r: "ɹ",
  s: "s",
  sh: "ʃ",
  t: "t",
  th: "θ",
  v: "v",
  w: "w",
  y: "j",
  z: "z",
  zh: "ʒ",
};

/**
 * Chuẩn hóa ký hiệu âm vị từ ARPAbet / SAPI của Azure về IPA.
 * Nếu chuỗi đầu vào đã là IPA (hoặc chưa có trong bảng ánh xạ), giữ nguyên.
 */
export function normalizePhonemeToIpa(symbol: string): string {
  const trimmed = symbol.trim().replace(/^[/[]+|[/\]]+$/g, "");
  if (!trimmed) return "";

  if (/^[a-zA-Z]+[012]?$/.test(trimmed)) {
    const key = trimmed.replace(/[012]$/, "").toLowerCase();
    const mapped = ASCII_TO_IPA[key];
    if (mapped) return mapped;
  }

  return trimmed;
}
