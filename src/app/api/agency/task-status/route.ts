import { db, fail, json, readBody, requireUser } from "@/server/http";
import { employeeUpdate } from "@/server/store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Funcionário atualiza a própria demanda: andamento, etapa do conteúdo ou item do checklist.
export async function POST(request: Request) {
  try {
    const user = requireUser(request);
    const body = await readBody(request);
    const checklist = body.checklist as { id?: unknown; done?: unknown } | undefined;
    const version = employeeUpdate(
      db(),
      user,
      String(body.workspaceId || ""),
      String(body.taskId || ""),
      {
        status: body.status === undefined ? undefined : String(body.status),
        stage: body.stage === undefined ? undefined : String(body.stage),
        checklist: checklist && typeof checklist === "object" ? { id: String(checklist.id || ""), done: Boolean(checklist.done) } : undefined,
      },
      Number(body.version),
    );
    return json({ version });
  } catch (e) {
    return fail(e);
  }
}
