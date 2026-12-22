import { db, fail, json, rateLimit, readBody, requireUser } from "@/server/http";
import { aiCredentials, getProspectingSettings, saveProspectingSettings } from "@/server/store";
import { suggestMessage, validateAiRequest } from "@/server/ai";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Prospecção: mensagens padrão, chave da IA e sugestões. Só o dono (validado no servidor).
export async function GET(request: Request) {
  try {
    const user = requireUser(request);
    const workspace = new URL(request.url).searchParams.get("workspace") || "";
    return json(getProspectingSettings(db(), user, workspace));
  } catch (e) {
    return fail(e);
  }
}
export async function POST(request: Request) {
  try {
    const user = requireUser(request);
    const body = await readBody(request);
    const workspace = String(body.workspaceId || "");
    if (body.action === "suggest") {
      const creds = aiCredentials(db(), user, workspace);
      rateLimit(request, "ai-suggest", 120);
      return json(await suggestMessage(creds, validateAiRequest(body)));
    }
    return json(
      saveProspectingSettings(db(), user, workspace, {
        templates: body.templates,
        openings: body.openings,
        about: body.about,
        aiKey: body.aiKey,
        aiModel: body.aiModel,
      }),
    );
  } catch (e) {
    return fail(e);
  }
}
