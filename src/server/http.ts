// Camada HTTP do backend próprio: banco único por processo, sessão em cookie httpOnly,
// conferência de origem nas escritas e limite de tentativas de login.
import { join } from "node:path";
import { openDatabase, sessionUser, StoreError, type SessionUser } from "./store";

export const SESSION_COOKIE = "ac_session";
type Db = ReturnType<typeof openDatabase>;
const holder = globalThis as unknown as { __gestaoDb?: Db };

export function db(): Db {
  if (!holder.__gestaoDb) {
    const dir = process.env.DATA_DIR || join(process.cwd(), ".data");
    holder.__gestaoDb = openDatabase(join(dir, "gestao.db"));
  }
  return holder.__gestaoDb;
}

export function readCookie(request: Request, name = SESSION_COOKIE) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

export function sessionCookie(token: string, expires: string) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Expires=${new Date(expires).toUTCString()}${secure}`;
}
export function clearCookie() {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

export function fail(e: unknown) {
  if (e instanceof StoreError) return json({ error: e.message }, e.status);
  console.error("[gestao] erro inesperado", e instanceof Error ? e.message : e);
  return json({ error: "Não foi possível concluir. Tente novamente." }, 500);
}

/** Escritas só aceitam JSON vindo do próprio site (proteção contra CSRF além do SameSite). */
export async function readBody(request: Request): Promise<Record<string, unknown>> {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (origin && host && new URL(origin).host !== host) throw new StoreError("Origem não permitida.", 403);
  if (!(request.headers.get("content-type") || "").includes("application/json"))
    throw new StoreError("Formato inválido.", 415);
  const text = await request.text();
  if (text.length > 5_000_000) throw new StoreError("Conteúdo grande demais.", 413);
  try {
    const value = JSON.parse(text || "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch {
    throw new StoreError("JSON inválido.");
  }
}

export function requireUser(request: Request): SessionUser {
  const user = sessionUser(db(), readCookie(request));
  if (!user) throw new StoreError("Sua sessão expirou. Entre novamente.", 401);
  return user;
}

// Limite simples em memória: 10 tentativas por IP+e-mail a cada 15 minutos.
const attempts = new Map<string, { count: number; until: number }>();
export function rateLimit(request: Request, key: string, max = 10, windowMs = 15 * 60_000) {
  const ip = (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "local";
  const id = ip + "|" + key.toLowerCase();
  const now = Date.now();
  const current = attempts.get(id);
  if (!current || current.until < now) {
    attempts.set(id, { count: 1, until: now + windowMs });
    return;
  }
  current.count++;
  if (current.count > max) throw new StoreError("Muitas tentativas. Aguarde alguns minutos.", 429);
}
