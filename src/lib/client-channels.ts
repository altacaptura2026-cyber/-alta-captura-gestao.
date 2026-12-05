import {
  validateSettings,
  chooseRule,
  handoff,
  type Rule,
} from "./whatsapp/rules";
export type PlannedPost = {
  id: string;
  title: string;
  caption: string;
  mediaUrl: string;
  format: "image" | "reel";
  plannedAt: string;
  status: "draft" | "planned" | "cancelled";
};
export type ClientChannels = {
  instagramHandle: string;
  whatsappNumber: string;
  whatsappMode: "off" | "flow" | "ai";
  aiInstructions: string;
  aiBudgetCents: number;
  rules: Rule[];
  posts: PlannedPost[];
};
export const emptyChannels = (): ClientChannels => ({
  instagramHandle: "",
  whatsappNumber: "",
  whatsappMode: "off",
  aiInstructions: "",
  aiBudgetCents: 0,
  rules: [],
  posts: [],
});
export function instagramHandle(input: string) {
  const handle = input.trim().replace(/^@/, "");
  if (handle && !/^[a-zA-Z0-9._]{1,30}$/.test(handle))
    throw Error("Informe somente o usuário do Instagram, como @cliente.");
  return handle;
}
export function validateChannels(input: unknown): ClientChannels {
  if (!input || typeof input !== "object")
    throw Error("Canais do cliente inválidos.");
  const c = input as ClientChannels;
  if (
    typeof c.instagramHandle !== "string" ||
    instagramHandle(c.instagramHandle) !== c.instagramHandle ||
    typeof c.whatsappNumber !== "string" ||
    (c.whatsappNumber !== "" && !/^\+?[1-9]\d{7,14}$/.test(c.whatsappNumber)) ||
    !["off", "flow", "ai"].includes(c.whatsappMode) ||
    typeof c.aiInstructions !== "string" ||
    c.aiInstructions.length > 4000 ||
    !Number.isSafeInteger(c.aiBudgetCents) ||
    c.aiBudgetCents < 0 ||
    c.aiBudgetCents > 100000000
  )
    throw Error("Confira perfil, telefone com DDI e preferências do WhatsApp.");
  validateSettings({ enabled: false, rules: c.rules });
  if (!Array.isArray(c.posts) || c.posts.length > 300)
    throw Error("Use até 300 publicações por cliente.");
  const ids = new Set<string>();
  for (const p of c.posts) {
    if (
      !p ||
      typeof p.id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,80}$/.test(p.id) ||
      ids.has(p.id) ||
      typeof p.title !== "string" ||
      !p.title.trim() ||
      p.title.length > 120 ||
      typeof p.caption !== "string" ||
      p.caption.length > 2200 ||
      typeof p.mediaUrl !== "string" ||
      p.mediaUrl.length > 2000 ||
      !["image", "reel"].includes(p.format) ||
      !["draft", "planned", "cancelled"].includes(p.status) ||
      typeof p.plannedAt !== "string" ||
      (p.plannedAt !== "" &&
        (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(p.plannedAt) ||
          !Number.isFinite(Date.parse(p.plannedAt)) ||
          new Date(p.plannedAt).toISOString() !== p.plannedAt)) ||
      (p.status === "planned" && !p.plannedAt)
    )
      throw Error("Publicação inválida. Confira título, legenda e horário.");
    if (p.mediaUrl) {
      let url: URL;
      try {
        url = new URL(p.mediaUrl);
      } catch {
        throw Error("Use um endereço HTTPS válido para a mídia.");
      }
      if (url.protocol !== "https:" || url.username || url.password)
        throw Error("Use um endereço HTTPS válido para a mídia.");
    }
    ids.add(p.id);
  }
  return c;
}
export function planPost(post: PlannedPost, now = Date.now()) {
  validateChannels({ ...emptyChannels(), posts: [post] });
  if (post.status === "planned" && Date.parse(post.plannedAt) <= now)
    throw Error("Escolha uma data e um horário futuros para o planejamento.");
  return post;
}
export function previewFlow(rules: Rule[], text: string) {
  const settings = validateSettings({ enabled: false, rules });
  if (handoff(text))
    return "Encaminhar para atendimento humano. Nenhuma resposta automática.";
  return (
    chooseRule(settings, "direct", text)?.reply ||
    "Nenhuma regra corresponde a essa mensagem. Atendimento humano necessário."
  );
}
export function plannedDate(value: string) {
  if (!value) return "";
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value))
    throw Error("Data ou horário inválido.");
  const date = new Date(value + ":00-03:00");
  if (
    !Number.isFinite(date.getTime()) ||
    new Date(date.getTime() - 3 * 3600000).toISOString().slice(0, 16) !== value
  )
    throw Error("Data ou horário inválido.");
  return date.toISOString();
}
export function postDate(value: string) {
  return value
    ? new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "America/Fortaleza",
      }).format(new Date(value))
    : "Sem data";
}
