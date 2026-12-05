import { authorize, graph, config, apiError } from "@/lib/whatsapp/server";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    await authorize(request);
    const profile = await graph(config().accountId, {
      fields: "id,display_phone_number,verified_name,quality_rating",
    });
    return Response.json(
      {
        number: profile.display_phone_number || "",
        name: profile.verified_name || "Número comercial",
        quality: profile.quality_rating || null,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return apiError(e);
  }
}
