import {
  authorize,
  graph,
  config,
  isConfigured,
  botReady,
  apiError,
} from "@/lib/instagram/server";
import { emptySettings, validateSettings } from "@/lib/instagram/rules";
export const runtime = "nodejs";
export async function GET(request: Request) {
  if (!isConfigured())
    return Response.json(
      {
        configured: false,
        botReady: false,
        enabled: false,
        settings: emptySettings,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  try {
    const db = await authorize(request);
    const { data, error } = await db
      .from("agency_instagram_settings")
      .select("settings,version")
      .eq("workspace_id", config().workspace)
      .maybeSingle();
    const { data: events } = await db
      .from("agency_instagram_events")
      .select("event_id,channel,rule_name,status,created_at")
      .eq("workspace_id", config().workspace)
      .order("created_at", { ascending: false })
      .limit(15);
    return Response.json(
      {
        configured: true,
        botReady: botReady(),
        setupRequired: Boolean(error),
        settings: data?.settings || emptySettings,
        version: data?.version || 0,
        events: events || [],
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return apiError(e);
  }
}
export async function PUT(request: Request) {
  try {
    const db = await authorize(request, true);
    if (Number(request.headers.get("content-length") || 0) > 50000)
      return Response.json(
        { error: "Configuração muito grande." },
        { status: 413 },
      );
    const body = await request.json(),
      settings = validateSettings(body.settings),
      version = Number(body.version);
    if (!Number.isSafeInteger(version) || version < 0)
      return Response.json({ error: "Versão inválida." }, { status: 400 });
    if (settings.enabled && !botReady())
      return Response.json(
        {
          error: "Configure o webhook e o armazenamento antes de ativar o bot.",
        },
        { status: 503 },
      );
    const query = db.from("agency_instagram_settings");
    const result =
      version === 0
        ? await query
            .insert({ workspace_id: config().workspace, settings, version: 1 })
            .select("version")
            .single()
        : await query
            .update({ settings, version: version + 1 })
            .eq("workspace_id", config().workspace)
            .eq("version", version)
            .select("version")
            .maybeSingle();
    if (result.error || !result.data)
      return Response.json(
        {
          error:
            "Não foi possível salvar. Recarregue as regras e confira a instalação.",
        },
        { status: 409 },
      );
    return Response.json(
      { settings, version: result.data.version },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return apiError(e);
  }
}
