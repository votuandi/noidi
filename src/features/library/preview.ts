export const previewLimitSeconds = (previewMs: number): number => Math.min(10_000, previewMs) / 1000;
export const shouldStopPreview = (currentTime: number, limitSeconds: number): boolean => currentTime >= limitSeconds - 0.05;
