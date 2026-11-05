/** @param {string} version @param {string | undefined} sha */
export function buildRelease(version, sha) {
  return `noidi@${version}+${sha ? sha.slice(0, 7) : "local"}`;
}

/**
 * @param {string | undefined} vercelEnv
 * @returns {"production" | "preview" | "development" | "local"}
 */
export function resolveAppEnv(vercelEnv) {
  switch (vercelEnv) {
    case "production":
    case "preview":
    case "development":
      return vercelEnv;
    default:
      return "local";
  }
}
