export function pipelineEnabled(value = process.env.NOIDI_ADMIN_PIPELINE): boolean {
  return value === "1";
}
