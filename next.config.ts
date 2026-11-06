import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { buildRelease, resolveAppEnv } from "./src/lib/analytics/release.mjs";

const { version } = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
) as { version: string };
let sha = process.env.VERCEL_GIT_COMMIT_SHA;
if (!sha) {
  try {
    sha = execSync("git rev-parse HEAD", {
      stdio: ["ignore", "pipe", "ignore"],
    }).toString().trim();
  } catch {
    sha = undefined;
  }
}
const release = buildRelease(version, sha);

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_APP_RELEASE: release,
    NEXT_PUBLIC_APP_ENV: resolveAppEnv(process.env.VERCEL_ENV),
  },
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return [
      {
        source: "/ingest/static/:path*",
        destination: "https://eu-assets.i.posthog.com/static/:path*",
      },
      {
        source: "/ingest/:path*",
        destination: "https://eu.i.posthog.com/:path*",
      },
    ];
  },
  cacheComponents: true,
  outputFileTracingExcludes: { "/**": ["./content/**/*"] },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
  tunnelRoute: "/monitoring",
  release: { name: release, create: Boolean(process.env.SENTRY_AUTH_TOKEN) },
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
});
