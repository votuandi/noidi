export type CaptionMode = "off" | "en" | "bi";
export const CAPTION_MODES: readonly CaptionMode[] = ["off", "en", "bi"];
export const nextCaptionMode = (mode: CaptionMode): CaptionMode => CAPTION_MODES[(CAPTION_MODES.indexOf(mode) + 1) % CAPTION_MODES.length];
export const parseCaptionMode = (raw: string | null, fallback: CaptionMode): CaptionMode => CAPTION_MODES.includes(raw as CaptionMode) ? raw as CaptionMode : fallback;
export const captionStorageKey = (scope: string) => `noidi.player.captions.${scope}`;
export const MARKS_STORAGE_KEY = "noidi.player.marks";
export const wordIndexAt = (words: { s: number; e: number }[], ms: number): number => words.findIndex(word => word.s <= ms && ms < word.e);
export const startsTurn = (segments: { speaker: string }[], index: number): boolean => index === 0 || segments[index]?.speaker !== segments[index - 1]?.speaker;
