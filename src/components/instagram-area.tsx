"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { brand } from "@/lib/brand";
import {
  Instagram,
  Plus,
  MessageCircle,
  Send,
  RefreshCw,
  Pause,
  Play,
  Trash2,
  Check,
  ArrowUpRight,
} from "lucide-react";
import {
  chooseRule,
  handoff,
  validateSettings,
  emptySettings,
  type Rule,
  type Settings,
} from "@/lib/instagram/rules";
type Insight = {
  profile: { username: string; followers: number | null; media: number | null };
  metrics: Record<string, number | null>;
  unavailable: string[];
  days: number;
  updatedAt: string;
};
type Activity = {
  event_id: string;
  channel: string;
  rule_name: string;
  status: string;
  created_at: string;
};
export function InstagramArea() {
  const [settings, setSettings] = useState<Settings>(emptySettings),
    [configured, setConfigured] = useState(false),
    [botReady, setBotReady] = useState(false),
    [version, setVersion] = useState(0),
    [tab, setTab] = useState("metrics"),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [insight, setInsight] = useState<Insight | null>(null),
    [events, setEvents] = useState<Activity[]>([]),
    [days, setDays] = useState(7),
    [testText, setTestText] = useState(""),
    [testChannel, setTestChannel] = useState<Rule["channel"]>("direct"),
    [preview, setPreview] = useState(""),
    [dirty, setDirty] = useState(false),
    [loaded, setLoaded] = useState(false);
  async function api(path: string, init?: RequestInit) {
    const response = await fetch(path, {
      ...init,
      headers: {
        ...(init?.headers || {}),
      },
      cache: "no-store",
    });
    const result = await response.json();
    if (!response.ok)
      throw Error(result.error || "Não foi possível consultar o Instagram.");
    return result;
  }
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const draft = localStorage.getItem("alta-captura-instagram-draft-v1");
        if (draft && active)
          setSettings({
            ...validateSettings(JSON.parse(draft)),
            enabled: false,
          });
        const info = await api("/api/instagram");
        if (!active) return;
        setConfigured(info.configured);
        setBotReady(Boolean(info.botReady));
        setVersion(info.version || 0);
        setEvents(info.events || []);
        if (info.configured) {
          setSettings(validateSettings(info.settings));
          if (info.setupRequired)
            setMessage(
              "Instale as tabelas do Instagram antes de salvar ou ativar.",
            );
        }
      } catch (e) {
        if (active)
          setMessage(e instanceof Error ? e.message : "Falha ao carregar.");
      } finally {
        if (active) setLoaded(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  function change(next: Settings) {
    setSettings(next);
    setDirty(true);
    setPreview("");
  }
  function update(id: string, patch: Partial<Rule>) {
    change({
      ...settings,
      rules: settings.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  }
  function addRule() {
    change({
      ...settings,
      rules: [
        ...settings.rules,
        {
          id: crypto.randomUUID(),
          name: "Nova regra",
          channel: "direct",
          keywords: "",
          reply: "",
          enabled: true,
        },
      ],
    });
    setTab("rules");
  }
  async function save(next = settings) {
    setBusy(true);
    setMessage("");
    try {
      const valid = validateSettings(next);
      if (configured) {
        const result = await api("/api/instagram", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ settings: valid, version }),
        });
        setVersion(result.version);
        setSettings(result.settings);
        setMessage("Regras salvas no espaço da agência.");
      } else {
        localStorage.setItem(
          "alta-captura-instagram-draft-v1",
          JSON.stringify({ ...valid, enabled: false }),
        );
        setSettings({ ...valid, enabled: false });
        setMessage(
          "Rascunho salvo neste navegador. Nenhuma resposta será enviada.",
        );
      }
      setDirty(false);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Falha ao salvar.");
    } finally {
      setBusy(false);
    }
  }
  async function metrics() {
    setBusy(true);
    setMessage("");
    try {
      setInsight(await api("/api/instagram/insights?days=" + days));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Falha ao consultar.");
    } finally {
      setBusy(false);
    }
  }
  const display = (n: number | null | undefined) =>
    typeof n === "number" ? new Intl.NumberFormat("pt-BR").format(n) : "—";
  return (
    <div className="instagram-area">
      <div className="ig-connection">
        <span className="ig-symbol">
          <Instagram size={25} />
        </span>
        <div>
          <strong>
            {insight?.profile.username
              ? "@" + insight.profile.username
              : "@" + brand.instagramHandle}
          </strong>
          <p>
            {configured
              ? "Conector configurado. Consulte as métricas para validar token e permissões."
              : "Conta ainda não conectada. Prepare suas regras e teste sem enviar mensagens."}
          </p>
        </div>
        <span className="badge">
          {configured ? "Conector configurado" : "Aguardando conexão"}
        </span>
      </div>
      <nav className="ig-tabs" aria-label="Áreas do Instagram">
        {[
          ["metrics", "Métricas"],
          ["rules", "Respostas automáticas"],
          ["setup", "Conexão"],
        ].map(([value, label]) => (
          <button
            key={value}
            aria-pressed={tab === value}
            onClick={() => setTab(value)}
          >
            {label}
          </button>
        ))}
      </nav>
      {message ? (
        <p className="ig-notice" role="status">
          {message}
        </p>
      ) : null}
      {!loaded ? <p role="status">Carregando Instagram…</p> : null}
      {tab === "metrics" ? (
        <>
          <div className="ig-toolbar">
            <div>
              <h2>O desempenho da sua conta</h2>
              <p>
                Dados reais da Meta. Indicadores indisponíveis aparecem como
                “—”.
              </p>
            </div>
            <div>
              <label className="sr-only" htmlFor="ig-period">
                Período das métricas
              </label>
              <select
                id="ig-period"
                disabled={busy}
                value={days}
                onChange={(e) => {
                  setDays(Number(e.target.value));
                  setInsight(null);
                }}
              >
                <option value={7}>Últimos 7 dias</option>
                <option value={30}>Últimos 30 dias</option>
              </select>
              <button
                className="primary"
                onClick={() => void metrics()}
                disabled={!configured || busy}
              >
                <RefreshCw size={16} />
                Atualizar métricas
              </button>
            </div>
          </div>
          <div className="metric-grid">
            {[
              [
                "Seguidores",
                insight?.profile.followers,
                "Total atual da conta",
              ],
              [
                "Alcance",
                insight?.metrics.reach,
                "Contas alcançadas no período",
              ],
              [
                "Visualizações",
                insight?.metrics.views,
                "Visualizações no período",
              ],
              [
                "Interações",
                insight?.metrics.total_interactions,
                "Interações no período",
              ],
            ].map(([label, value, note], i) => (
              <article
                key={String(label)}
                className={"metric-card " + (i === 0 || i === 3 ? "ink" : "")}
              >
                <div className="metric-head">
                  <span>{label}</span>
                  <Instagram size={17} />
                </div>
                <strong>{display(value as number | null | undefined)}</strong>
                <div className="metric-note">{note}</div>
              </article>
            ))}
          </div>
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>
                  {insight ? "Última consulta" : "Vamos conectar sua conta"}
                </h2>
                <p>
                  {insight
                    ? "Atualizado em " +
                      new Date(insight.updatedAt).toLocaleString("pt-BR") +
                      " · " +
                      insight.days +
                      " dias"
                    : "A conexão oficial exige uma conta profissional de Empresa ou Criador."}
                </p>
              </div>
            </div>
            <div className="ig-panel-body">
              {insight ? (
                <>
                  <p>
                    {insight.unavailable.length
                      ? "Algumas métricas não foram disponibilizadas pela Meta. Confira as permissões e o período."
                      : "Métricas consultadas na API oficial."}
                  </p>
                  <p>
                    Publicações na conta: {display(insight.profile.media)}. Não
                    há histórico de crescimento até começarmos a coletar dados.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    As métricas aparecerão depois da autorização da conta.
                    Nenhum número foi inventado.
                  </p>
                  <button className="quiet" onClick={() => setTab("setup")}>
                    Ver como conectar <ArrowUpRight size={16} />
                  </button>
                </>
              )}
            </div>
          </section>
        </>
      ) : null}
      {tab === "rules" ? (
        <>
          <div className="ig-toolbar">
            <div>
              <h2>Respostas por fluxo</h2>
              <p>
                Palavra-chave → resposta pronta. A primeira regra compatível
                responde.
              </p>
            </div>
            <div>
              <button
                className="quiet"
                disabled={busy || settings.rules.length >= 30}
                onClick={addRule}
              >
                <Plus size={16} />
                Nova regra
              </button>
              <button
                className="primary"
                disabled={busy || !loaded}
                onClick={() => void save()}
              >
                <Check size={16} />
                {configured ? "Salvar regras" : "Salvar rascunho"}
              </button>
            </div>
          </div>
          <div className="ig-bot-state">
            <span>
              {settings.enabled ? "Bot ativado" : "Bot pausado"}
              {dirty ? " · Alterações não salvas" : ""}
            </span>
            <button
              className="quiet"
              disabled={!botReady || busy || dirty || !settings.rules.length}
              onClick={() =>
                void save({ ...settings, enabled: !settings.enabled })
              }
            >
              {settings.enabled ? <Pause size={16} /> : <Play size={16} />}{" "}
              {settings.enabled ? "Pausar bot" : "Ativar bot"}
            </button>
          </div>
          {!settings.rules.length ? (
            <div className="ig-empty">
              <MessageCircle size={30} />
              <h3>Sua primeira resposta automática</h3>
              <p>
                Exemplo: quando alguém escrever “orçamento”, responda como
                funciona o diagnóstico.
              </p>
              <button className="primary" onClick={addRule}>
                <Plus size={16} />
                Criar primeira regra
              </button>
            </div>
          ) : null}
          <fieldset
            className="ig-rule-grid"
            aria-label="Regras de resposta"
            disabled={busy}
          >
            {settings.rules.map((rule, i) => (
              <article className="ig-rule-card" key={rule.id}>
                <div className="ig-rule-top">
                  <span>REGRA {String(i + 1).padStart(2, "0")}</span>
                  <label>
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={(e) =>
                        update(rule.id, { enabled: e.target.checked })
                      }
                    />
                    Usar regra
                  </label>
                  <button
                    className="icon-button"
                    aria-label={"Excluir regra " + (i + 1)}
                    onClick={() =>
                      change({
                        ...settings,
                        rules: settings.rules.filter((r) => r.id !== rule.id),
                      })
                    }
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                <label className="field">
                  Nome da regra
                  <input
                    value={rule.name}
                    maxLength={100}
                    onChange={(e) => update(rule.id, { name: e.target.value })}
                  />
                </label>
                <label className="field">
                  Onde responder
                  <select
                    value={rule.channel}
                    onChange={(e) =>
                      update(rule.id, {
                        channel: e.target.value as Rule["channel"],
                      })
                    }
                  >
                    <option value="direct">Direct</option>
                    <option value="comment">Comentário público</option>
                  </select>
                </label>
                <label className="field">
                  Palavras-chave
                  <input
                    placeholder="Ex.: orçamento, preço, diagnóstico"
                    value={rule.keywords}
                    maxLength={500}
                    onChange={(e) =>
                      update(rule.id, { keywords: e.target.value })
                    }
                  />
                  <small>
                    Separe opções por vírgulas. Letras maiúsculas e acentos não
                    mudam a regra.
                  </small>
                </label>
                <label className="field">
                  Resposta
                  <textarea
                    rows={4}
                    value={rule.reply}
                    maxLength={900}
                    placeholder="Escreva a resposta que será enviada."
                    onChange={(e) => update(rule.id, { reply: e.target.value })}
                  />
                </label>
              </article>
            ))}
          </fieldset>
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>Teste antes de ativar</h2>
                <p>Simulação local. Não envia comentários ou mensagens.</p>
              </div>
            </div>
            <form
              className="ig-panel-body ig-simulator"
              onSubmit={(e) => {
                e.preventDefault();
                const rule = chooseRule(settings, testChannel, testText);
                setPreview(
                  testChannel === "direct" && handoff(testText)
                    ? "Atendimento humano solicitado. O bot pausa para esta pessoa."
                    : rule
                      ? rule.reply
                      : "Nenhuma regra compatível. O bot fica em silêncio.",
                );
              }}
            >
              <label className="field">
                Canal do teste
                <select
                  value={testChannel}
                  onChange={(e) => {
                    setTestChannel(e.target.value as Rule["channel"]);
                    setPreview("");
                  }}
                >
                  <option value="direct">Direct</option>
                  <option value="comment">Comentário público</option>
                </select>
              </label>
              <label className="field">
                Mensagem para testar
                <input
                  required
                  value={testText}
                  maxLength={1000}
                  onChange={(e) => {
                    setTestText(e.target.value);
                    setPreview("");
                  }}
                  placeholder="Ex.: quero um orçamento"
                />
              </label>
              <button className="primary">
                <Send size={16} />
                Testar resposta
              </button>
              {preview ? (
                <div className="ig-preview" role="status">
                  <strong>Resposta prevista</strong>
                  <p>{preview}</p>
                </div>
              ) : null}
            </form>
          </section>
          <p className="ig-footnote">
            No Direct, pedidos como “humano”, “atendente” e “parar” pausam o bot
            por 24 horas para a pessoa. Comentários recebem respostas públicas;
            não iniciam Direct. Sem IA.
          </p>
        </>
      ) : null}
      {tab === "setup" ? (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Conexão oficial do Instagram</h2>
              <p>
                As credenciais ficam no servidor. Nunca informe sua senha do
                Instagram aqui.
              </p>
            </div>
          </div>
          <div className="ig-panel-body">
            <ol className="ig-steps">
              <li>
                <strong>Conta profissional</strong>
                <p>Usar uma conta de Empresa ou Criador da Alta Captura.</p>
              </li>
              <li>
                <strong>Autorizar pelo aplicativo Meta</strong>
                <p>
                  Configurar o aplicativo e as permissões para perfil, métricas,
                  comentários e mensagens. Contas de outras agências podem
                  exigir análise da Meta.
                </p>
              </li>
              <li>
                <strong>Configurar o servidor</strong>
                <p>
                  A conta, o token e o espaço da agência são configurados no
                  ambiente seguro. Sem essa etapa, as regras ficam apenas como
                  rascunho.
                </p>
              </li>
              <li>
                <strong>Receber eventos e validar</strong>
                <p>
                  Após publicação autorizada, registrar o endereço HTTPS do
                  webhook e testar com a conta de desenvolvimento antes de
                  ativar o bot.
                </p>
              </li>
            </ol>
            <Link className="quiet" href="/configuracoes">
              Entrar na gestão <ArrowUpRight size={16} />
            </Link>
            <p className="ig-footnote">
              Esta versão conecta uma conta por instalação. O acesso exige login
              na gestão e vínculo ao espaço configurado. A conexão automática
              por OAuth e o gerenciamento de várias contas ficam para uma
              próxima etapa.
            </p>
          </div>
        </section>
      ) : null}
      {configured && events.length ? (
        <section className="panel ig-activity">
          <div className="panel-head">
            <div>
              <h2>Atividade do bot</h2>
              <p>
                Últimos eventos registrados. “Enviado” exige confirmação da API.
              </p>
            </div>
          </div>
          <ul>
            {events.map((e) => (
              <li key={e.event_id}>
                <span>
                  {e.rule_name} ·{" "}
                  {e.channel === "direct" ? "Direct" : "Comentário"}
                </span>
                <strong>
                  {{
                    sent: "Enviado",
                    failed: "Falhou",
                    processing: "Em processamento",
                    limited: "Limite de frequência",
                  }[e.status] || e.status}
                </strong>
                <time>{new Date(e.created_at).toLocaleString("pt-BR")}</time>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
