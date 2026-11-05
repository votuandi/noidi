import { buildInsights, DASHBOARD_NAME } from "./dashboard-spec.mjs";

async function main() {
  const apiKey = process.env.POSTHOG_PERSONAL_API_KEY;
  const projectId = process.env.POSTHOG_PROJECT_ID;
  if (!apiKey || !projectId) {
    console.error("Thiếu POSTHOG_PERSONAL_API_KEY hoặc POSTHOG_PROJECT_ID (xem docs/context/analytics.md)");
    process.exitCode = 1;
    return;
  }

  const host = (process.env.POSTHOG_API_HOST || "https://eu.posthog.com").replace(/\/+$/, "");
  const basePath = `/api/projects/${encodeURIComponent(projectId)}`;

  async function request(method, path, body) {
    const response = await fetch(`${host}${path}`, {
      method,
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      throw new Error(`${method} ${path} ${response.status}: ${(await response.text()).slice(0, 300)}`);
    }
    return response.json();
  }

  try {
    const dashboards = await request("GET", `${basePath}/dashboards/?limit=200`);
    const dashboard = dashboards.results.find((item) => !item.deleted && item.name === DASHBOARD_NAME)
      ?? await request("POST", `${basePath}/dashboards/`, { name: DASHBOARD_NAME });
    const detail = await request("GET", `${basePath}/dashboards/${dashboard.id}/`);
    const existing = (detail.tiles ?? []).map((tile) => tile.insight).filter((insight) => insight && !insight.deleted);

    for (const { name, description, query } of buildInsights()) {
      const insight = existing.find((item) => item.name === name);
      if (insight) {
        await request("PATCH", `${basePath}/insights/${insight.id}/`, { query, description });
      } else {
        await request("POST", `${basePath}/insights/`, { name, description, query, dashboards: [dashboard.id] });
      }
    }
    console.log(`Dashboard: ${host}/project/${projectId}/dashboard/${dashboard.id}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Không tạo được dashboard PostHog";
    console.error(message.replaceAll(apiKey, "[redacted]"));
    process.exitCode = 1;
  }
}

await main();
