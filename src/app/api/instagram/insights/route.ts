import { authorize, graph, config, apiError } from "@/lib/instagram/server";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    await authorize(request);
    const days = Number(new URL(request.url).searchParams.get("days") || 7);
    if (![7, 30].includes(days))
      return Response.json({ error: "Período inválido." }, { status: 400 });
    const until = Math.floor(Date.now() / 1000),
      since = until - days * 86400,
      id = config().accountId;
    const profile = await graph(id, {
      fields: "id,username,followers_count,media_count",
    });
    const metrics: Record<string, number | null> = {
      reach: null,
      views: null,
      total_interactions: null,
    };
    const unavailable: string[] = [];
    await Promise.all(
      Object.keys(metrics).map(async (metric) => {
        try {
          const result = await graph(id + "/insights", {
            metric,
            period: "day",
            metric_type: "total_value",
            since: String(since),
            until: String(until),
          });
          const value = result.data?.[0]?.total_value?.value;
          metrics[metric] = typeof value === "number" ? value : null;
          if (metrics[metric] === null) unavailable.push(metric);
        } catch {
          unavailable.push(metric);
        }
      }),
    );
    return Response.json(
      {
        profile: {
          id: profile.id,
          username: profile.username,
          followers:
            typeof profile.followers_count === "number"
              ? profile.followers_count
              : null,
          media:
            typeof profile.media_count === "number"
              ? profile.media_count
              : null,
        },
        metrics,
        unavailable,
        days,
        updatedAt: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return apiError(e);
  }
}
