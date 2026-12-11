"use client";
import { createContext, useContext } from "react";
import type { PlayerSegment } from "../controls";
import type { CaptionMode } from "../captions";
export type PlayerApi = {
  segments: PlayerSegment[]; annotated: boolean; currentMs: number; index: number; playing: boolean;
  captionMode: CaptionMode; setCaptionMode(m: CaptionMode): void;
  marks: boolean; setMarks(v: boolean): void;
  seek(ms: number): void; play(): void; pause(): void; playSegment(i: number): void; playRange(startMs: number, endMs: number): void;
};
export const PlayerContext = createContext<PlayerApi | null>(null);
export function usePlayer(): PlayerApi {
  const value = useContext(PlayerContext);
  if (!value) throw new Error("usePlayer must be inside PlayerContext");
  return value;
}
