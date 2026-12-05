"use client";
import { useEffect, useRef, useState } from "react";
import {
  X,
  Instagram,
  MessageCircle,
  Plus,
  Trash2,
  CalendarDays,
} from "lucide-react";
import { useData } from "./data-provider";
import type { Client } from "@/lib/model";
import {
  emptyChannels,
  validateChannels,
  instagramHandle,
  planPost,
  previewFlow,
  plannedDate,
  postDate,
  type ClientChannels,
  type PlannedPost,
} from "@/lib/client-channels";
const emptyPost = () => ({
  id: "",
  title: "",
  caption: "",
  mediaUrl: "",
  format: "image" as PlannedPost["format"],
  plannedAt: "",
  status: "draft" as PlannedPost["status"],
});
export function ClientChannelsPanel({
  client,
  onClose,
}: {
  client: Client;
  onClose: () => void;
}) {
  const store = useData(),
    ref = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState("instagram"),
    [value, setValue] = useState<ClientChannels>(() =>
      structuredClone(client.channels || emptyChannels()),
    ),
    [post, setPost] = useState(emptyPost),
    [date, setDate] = useState(""),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [sample, setSample] = useState(""),
    [answer, setAnswer] = useState(""),
    [dirty, setDirty] = useState(false),
    [postDirty, setPostDirty] = useState(false);
  const readOnly =
    store.role === "viewer" ||
    store.role === "employee" ||
    Boolean(client.archived);
  const locked = readOnly || store.busy;
  useEffect(() => {
    const dialog = ref.current;
    const bodyOverflow = document.body.style.overflow;
    const rootOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    dialog?.showModal();
    return () => {
      dialog?.close();
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = rootOverflow;
    };
  }, []);
  function close() {
    if (
      (dirty || postDirty) &&
      !window.confirm("Há alterações não salvas. Deseja sair sem salvar?")
    )
      return;
    onClose();
  }
  function change(patch: Partial<ClientChannels>) {
    setValue((v) => ({ ...v, ...patch }));
    setDirty(true);
    setMessage("");
    setAnswer("");
  }
  async function save(next: ClientChannels, notice: string) {
    setError("");
    setMessage("");
    if (locked) return false;
    try {
      const channels = validateChannels({
        ...next,
        instagramHandle: instagramHandle(next.instagramHandle),
        whatsappNumber: next.whatsappNumber.replace(/[ ()-]/g, ""),
      });
      const exists = store.data.clients.find((c) => c.id === client.id);
      if (!exists || exists.archived)
        throw Error("Este cliente não está disponível para edição.");
      const ok = await store.commit({
        ...store.data,
        clients: store.data.clients.map((c) =>
          c.id === client.id ? { ...c, channels } : c,
        ),
      });
      if (!ok) {
        setError(
          "Não foi possível salvar. Suas alterações continuam abertas; confira a mensagem do sistema.",
        );
        return false;
      }
      setValue(structuredClone(channels));
      setDirty(false);
      setMessage(notice);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
      return false;
    }
  }
  return (
    <dialog
      ref={ref}
      className="client-channel-dialog"
      aria-labelledby="client-channel-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <header className="client-channel-header">
        <div>
          <small>CANAIS DO CLIENTE</small>
          <h2 id="client-channel-title">{client.name}</h2>
          <p>Conteúdo e atendimento, organizados por empresa.</p>
        </div>
        <button
          className="icon-button"
          aria-label="Fechar canais do cliente"
          onClick={close}
        >
          <X size={20} />
        </button>
      </header>
      <div className="channel-tabs" role="group" aria-label="Área do cliente">
        <button
          aria-pressed={tab === "instagram"}
          onClick={() => setTab("instagram")}
        >
          <Instagram size={18} />
          Instagram
        </button>
        <button
          aria-pressed={tab === "whatsapp"}
          onClick={() => setTab("whatsapp")}
        >
          <MessageCircle size={18} />
          WhatsApp
        </button>
      </div>
      <div className="channel-status">
        <strong>Conexão com a Meta pendente</strong>
        <p>
          Você pode salvar o planejamento e as preferências agora. Nenhuma
          postagem ou mensagem será enviada até conectar e autorizar a conta
          deste cliente.
        </p>
      </div>
      {readOnly ? (
        <p>
          Modo de consulta. Apenas gestores com edição podem alterar estas
          configurações.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="channel-error">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="channel-notice">
          {message}
        </p>
      ) : null}
      {tab === "instagram" ? (
        <>
          <form
            className="channel-form"
            onSubmit={(e) => {
              e.preventDefault();
              void save(
                value,
                "Perfil salvo. Conexão com a Meta ainda pendente.",
              );
            }}
          >
            <label className="field">
              Instagram do cliente
              <input
                value={value.instagramHandle}
                onChange={(e) => change({ instagramHandle: e.target.value })}
                placeholder="@cliente"
                maxLength={31}
                disabled={locked}
              />
            </label>
            <button className="quiet" disabled={locked}>
              Salvar perfil
            </button>
          </form>
          <section aria-labelledby="post-planning-title">
            <h3 id="post-planning-title">
              <CalendarDays size={19} /> Planejamento de publicações
            </h3>
            <p>
              Horários de Brasília (UTC−3). Itens no calendário aguardam
              conexão; ainda não têm publicação automática agendada.
            </p>
            <form
              className="channel-form"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  const item = planPost({
                    ...post,
                    id: post.id || crypto.randomUUID(),
                    plannedAt: plannedDate(date),
                  });
                  const posts = post.id
                    ? value.posts.map((p) => (p.id === item.id ? item : p))
                    : [...value.posts, item];
                  if (
                    await save(
                      { ...value, posts },
                      "Planejamento salvo. A publicação automática permanece pendente de conexão.",
                    )
                  ) {
                    setPost(emptyPost());
                    setDate("");
                    setPostDirty(false);
                  }
                } catch (err) {
                  setError(
                    err instanceof Error
                      ? err.message
                      : "Confira a publicação.",
                  );
                }
              }}
            >
              <label className="field">
                Título da publicação
                <input
                  required
                  maxLength={120}
                  value={post.title}
                  onChange={(e) => {
                    setPost({ ...post, title: e.target.value });
                    setPostDirty(true);
                  }}
                  disabled={locked}
                />
              </label>
              <div className="channel-columns">
                <label className="field">
                  Formato
                  <select
                    value={post.format}
                    onChange={(e) => {
                      setPost({
                        ...post,
                        format: e.target.value as PlannedPost["format"],
                      });
                      setPostDirty(true);
                    }}
                    disabled={locked}
                  >
                    <option value="image">Imagem</option>
                    <option value="reel">Reel</option>
                  </select>
                </label>
                <label className="field">
                  Salvar como
                  <select
                    value={post.status}
                    onChange={(e) => {
                      setPost({
                        ...post,
                        status: e.target.value as PlannedPost["status"],
                      });
                      setPostDirty(true);
                    }}
                    disabled={locked}
                  >
                    <option value="draft">Rascunho</option>
                    <option value="planned">
                      No calendário · conexão pendente
                    </option>
                    <option value="cancelled">Cancelado</option>
                  </select>
                </label>
              </div>
              <label className="field">
                Legenda
                <textarea
                  maxLength={2200}
                  rows={4}
                  value={post.caption}
                  onChange={(e) => {
                    setPost({ ...post, caption: e.target.value });
                    setPostDirty(true);
                  }}
                  disabled={locked}
                />
              </label>
              <label className="field">
                Link HTTPS da mídia (opcional)
                <input
                  type="url"
                  maxLength={2000}
                  value={post.mediaUrl}
                  placeholder="https://…"
                  onChange={(e) => {
                    setPost({ ...post, mediaUrl: e.target.value });
                    setPostDirty(true);
                  }}
                  disabled={locked}
                />
              </label>
              <label className="field">
                Data e horário de Brasília
                <input
                  type="datetime-local"
                  required={post.status === "planned"}
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setPostDirty(true);
                  }}
                  disabled={locked}
                />
              </label>
              <div className="channel-actions">
                <button className="primary" disabled={locked}>
                  {post.id
                    ? "Salvar alterações da publicação"
                    : "Salvar planejamento"}
                </button>
                {post.id ? (
                  <button
                    type="button"
                    className="quiet"
                    onClick={() => {
                      setPost(emptyPost());
                      setDate("");
                    }}
                  >
                    Nova publicação
                  </button>
                ) : null}
              </div>
            </form>
            <ul className="channel-posts" aria-label="Publicações planejadas">
              {[...value.posts]
                .sort((a, b) =>
                  (a.plannedAt || "9999").localeCompare(b.plannedAt || "9999"),
                )
                .map((p) => (
                  <li key={p.id}>
                    <div>
                      <strong>{p.title}</strong>
                      <p>
                        {postDate(p.plannedAt)} ·{" "}
                        {p.format === "reel" ? "Reel" : "Imagem"}
                      </p>
                      <span className="badge">
                        {p.status === "draft"
                          ? "Rascunho"
                          : p.status === "cancelled"
                            ? "Cancelado"
                            : "No calendário · conexão pendente"}
                      </span>
                    </div>
                    <div className="channel-actions">
                      <button
                        className="quiet"
                        disabled={locked}
                        aria-label={"Editar publicação " + p.title}
                        onClick={() => {
                          setPost({ ...p });
                          setDate(
                            p.plannedAt
                              ? new Date(Date.parse(p.plannedAt) - 3 * 3600000)
                                  .toISOString()
                                  .slice(0, 16)
                              : "",
                          );
                          setMessage("");
                        }}
                      >
                        Editar
                      </button>
                      {p.status !== "cancelled" ? (
                        <button
                          className="quiet"
                          disabled={locked}
                          aria-label={"Cancelar publicação " + p.title}
                          onClick={() =>
                            void save(
                              {
                                ...value,
                                posts: value.posts.map((item) =>
                                  item.id === p.id
                                    ? { ...item, status: "cancelled" }
                                    : item,
                                ),
                              },
                              "Planejamento cancelado. Nada foi enviado à Meta.",
                            )
                          }
                        >
                          Cancelar
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
            </ul>
            {!value.posts.length ? (
              <p>Nenhuma publicação planejada para este cliente.</p>
            ) : null}
          </section>
        </>
      ) : (
        <>
          <form
            className="channel-form"
            onSubmit={(e) => {
              e.preventDefault();
              void save(
                value,
                "Preferências do WhatsApp salvas. Automação ainda não ativada.",
              );
            }}
          >
            <label className="field">
              WhatsApp do cliente com DDI
              <input
                type="tel"
                autoComplete="tel"
                value={value.whatsappNumber}
                onChange={(e) => change({ whatsappNumber: e.target.value })}
                placeholder="+55…"
                maxLength={24}
                disabled={locked}
              />
            </label>
            <label className="field">
              Preferência de atendimento do cliente
              <select
                value={value.whatsappMode}
                onChange={(e) =>
                  change({
                    whatsappMode: e.target
                      .value as ClientChannels["whatsappMode"],
                  })
                }
                disabled={locked}
              >
                <option value="off">Sem automação</option>
                <option value="flow">Fluxo por palavras-chave</option>
                <option value="ai">Inteligência artificial</option>
              </select>
            </label>
            {value.whatsappMode === "flow" ? (
              <section>
                <h3>Fluxo de respostas</h3>
                <p>
                  As regras são avaliadas de cima para baixo. A primeira
                  correspondência responde. Pedidos como “atendente” e “parar”
                  encaminham para uma pessoa.
                </p>
                {value.rules.map((rule, index) => (
                  <fieldset key={rule.id} className="channel-rule">
                    <legend>Resposta {index + 1}</legend>
                    <label className="field">
                      Nome da regra {index + 1}
                      <input
                        required
                        maxLength={100}
                        disabled={locked}
                        value={rule.name}
                        onChange={(e) =>
                          change({
                            rules: value.rules.map((r) =>
                              r.id === rule.id
                                ? { ...r, name: e.target.value }
                                : r,
                            ),
                          })
                        }
                      />
                    </label>
                    <label className="field">
                      Palavras-chave da regra {index + 1}
                      <input
                        required
                        maxLength={500}
                        disabled={locked}
                        value={rule.keywords}
                        placeholder="preço, orçamento, 1"
                        onChange={(e) =>
                          change({
                            rules: value.rules.map((r) =>
                              r.id === rule.id
                                ? { ...r, keywords: e.target.value }
                                : r,
                            ),
                          })
                        }
                      />
                    </label>
                    <label className="field">
                      Resposta da regra {index + 1}
                      <textarea
                        required
                        maxLength={900}
                        rows={3}
                        disabled={locked}
                        value={rule.reply}
                        onChange={(e) =>
                          change({
                            rules: value.rules.map((r) =>
                              r.id === rule.id
                                ? { ...r, reply: e.target.value }
                                : r,
                            ),
                          })
                        }
                      />
                    </label>
                    <label className="channel-check">
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        disabled={locked}
                        onChange={(e) =>
                          change({
                            rules: value.rules.map((r) =>
                              r.id === rule.id
                                ? { ...r, enabled: e.target.checked }
                                : r,
                            ),
                          })
                        }
                      />
                      Usar regra {index + 1} no fluxo
                    </label>
                    <button
                      type="button"
                      className="quiet"
                      disabled={locked}
                      aria-label={"Excluir regra " + (index + 1)}
                      onClick={() =>
                        change({
                          rules: value.rules.filter((r) => r.id !== rule.id),
                        })
                      }
                    >
                      <Trash2 size={16} />
                      Excluir regra
                    </button>
                  </fieldset>
                ))}
                <button
                  type="button"
                  className="quiet"
                  disabled={locked || value.rules.length >= 30}
                  onClick={() =>
                    change({
                      rules: [
                        ...value.rules,
                        {
                          id: crypto.randomUUID(),
                          name: "Nova resposta",
                          channel: "direct",
                          keywords: "",
                          reply: "",
                          enabled: true,
                        },
                      ],
                    })
                  }
                >
                  <Plus size={16} />
                  Adicionar resposta
                </button>
              </section>
            ) : null}
            {value.whatsappMode === "ai" ? (
              <section className="channel-ai">
                <h3>Orientações para a IA</h3>
                <p>
                  A escolha fica registrada; nenhuma IA está conectada. A
                  ativação dependerá de provedor, autorização para o uso dos
                  dados e controle de consumo.
                </p>
                <label className="field">
                  Informações e orientações do cliente
                  <textarea
                    rows={5}
                    maxLength={4000}
                    value={value.aiInstructions}
                    onChange={(e) => change({ aiInstructions: e.target.value })}
                    disabled={locked}
                    placeholder="Serviços, horários, tom de voz e quando chamar um atendente. Não inclua senhas ou dados sensíveis."
                  />
                </label>
                <label className="field">
                  Orçamento mensal de referência em reais
                  <input
                    type="number"
                    min="0"
                    max="1000000"
                    step="0.01"
                    value={(value.aiBudgetCents / 100).toString()}
                    onChange={(e) =>
                      change({
                        aiBudgetCents: Math.round(Number(e.target.value) * 100),
                      })
                    }
                    disabled={locked}
                  />
                </label>
                <p>
                  Este valor registra sua preferência. Ainda não é um limite de
                  cobrança aplicado por um provedor.
                </p>
              </section>
            ) : null}
            <button className="primary" disabled={locked}>
              Salvar preferências do WhatsApp
            </button>
          </form>
          {value.whatsappMode === "flow" ? (
            <form
              className="channel-form channel-preview"
              onSubmit={(e) => {
                e.preventDefault();
                try {
                  setAnswer(previewFlow(value.rules, sample));
                  setError("");
                } catch (err) {
                  setError(
                    err instanceof Error ? err.message : "Confira as regras.",
                  );
                }
              }}
            >
              <h3>Testar fluxo sem enviar mensagens</h3>
              <label className="field">
                Mensagem de teste
                <input
                  required
                  maxLength={1000}
                  value={sample}
                  onChange={(e) => setSample(e.target.value)}
                />
              </label>
              <button className="quiet">Testar resposta</button>
              {answer ? (
                <p role="status" className="channel-answer">
                  {answer}
                </p>
              ) : null}
              <p>Prévia local. Não envia WhatsApp e não usa IA.</p>
            </form>
          ) : null}
        </>
      )}
    </dialog>
  );
}
