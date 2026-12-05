"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  MessageCircle,
  Plus,
  Send,
  Pause,
  Play,
  Check,
  Trash2,
  RefreshCw,
  ArrowUpRight,
} from "lucide-react";
import {
  emptySettings,
  validateSettings,
  chooseRule,
  handoff,
  type Settings,
  type Rule,
} from "@/lib/whatsapp/rules";
type Activity = {
  event_id: string;
  rule_name: string;
  status: string;
  created_at: string;
};
export function WhatsAppArea() {
  const [settings, setSettings] = useState<Settings>(emptySettings),
    [configured, setConfigured] = useState(false),
    [ready, setReady] = useState(false),
    [version, setVersion] = useState(0),
    [tab, setTab] = useState("overview"),
    [busy, setBusy] = useState(false),
    [loaded, setLoaded] = useState(false),
    [dirty, setDirty] = useState(false),
    [notice, setNotice] = useState(""),
    [text, setText] = useState(""),
    [answer, setAnswer] = useState(""),
    [events, setEvents] = useState<Activity[]>([]),
    [phone, setPhone] = useState<{ number: string; name: string } | null>(null);
  async function api(path: string, init?: RequestInit) {
    const response = await fetch(path, {
      ...init,
      cache: "no-store",
      headers: {
        ...(init?.headers || {}),
      },
    });
    const data = await response.json();
    if (!response.ok)
      throw Error(data.error || "Não foi possível concluir a operação.");
    return data;
  }
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const draft = localStorage.getItem("alta-captura-whatsapp-draft-v1");
        if (draft && alive)
          setSettings({
            ...validateSettings(JSON.parse(draft)),
            enabled: false,
          });
        const info = await api("/api/whatsapp");
        if (!alive) return;
        setConfigured(info.configured);
        setReady(Boolean(info.botReady) && !info.setupRequired);
        setVersion(info.version || 0);
        setEvents(info.events || []);
        if (info.configured) {
          setSettings(validateSettings(info.settings));
          if (info.setupRequired)
            setNotice(
              "A instalação das tabelas do WhatsApp ainda está pendente.",
            );
        }
      } catch (e) {
        if (alive)
          setNotice(e instanceof Error ? e.message : "Falha ao carregar.");
      } finally {
        if (alive) setLoaded(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);
  function change(next: Settings) {
    setSettings(next);
    setDirty(true);
    setAnswer("");
  }
  function update(id: string, patch: Partial<Rule>) {
    change({
      ...settings,
      rules: settings.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  }
  function useStarter() {
    if (settings.rules.length) return;
    const entries = [
      ["Boas-vindas", "oi, olá, bom dia, boa tarde, boa noite, menu", "Olá! Como podemos ajudar?\n1 — Conhecer os serviços\n2 — Solicitar orçamento\n3 — Financeiro\nPara falar com uma pessoa, escreva atendente."],
      ["Serviços", "1, serviços", "Trabalhamos com estratégia de marketing, audiovisual, drone, redes sociais e websites. Qual serviço sua empresa procura? Para continuar com nossa equipe, escreva atendente."],
      ["Orçamento", "2, orçamento", "Conte o nome da sua empresa, o serviço desejado e o prazo que você tem em mente. Nossa equipe continuará o atendimento. Para pausar o bot e falar com a equipe, escreva atendente."],
      ["Financeiro", "3, financeiro", "Informe o nome da empresa e o assunto financeiro. Não envie senhas ou dados de cartão. Para falar com a equipe, escreva atendente."]
    ];
    change({ enabled: false, rules: entries.map(([name, keywords, reply]) => ({id: crypto.randomUUID(), name, keywords, reply, channel: "direct", enabled: true})) });
    setTab("rules");
    setNotice("Modelo adicionado. Revise as respostas, teste e salve. O bot continua pausado; não há coleta automática das respostas.");
  }
  async function refreshConnection() {
    setBusy(true);
    setNotice("");
    try {
      const info = await api("/api/whatsapp");
      setConfigured(Boolean(info.configured));
      setReady(Boolean(info.botReady) && !info.setupRequired);
      setEvents(info.events || []);
      setNotice(info.setupRequired ? "Armazenamento pendente. Solicite a configuração à administração." : "Estado da conexão atualizado. Isso não comprova recebimento ou envio de mensagens.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Falha ao verificar conexão.");
    } finally { setBusy(false); }
  }
  function add() {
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
    setNotice("");
    try {
      const valid = validateSettings(next);
      if (configured) {
        const result = await api("/api/whatsapp", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ settings: valid, version }),
        });
        setSettings(result.settings);
        setVersion(result.version);
        setNotice("Regras salvas no espaço da empresa.");
      } else {
        localStorage.setItem(
          "alta-captura-whatsapp-draft-v1",
          JSON.stringify({ ...valid, enabled: false }),
        );
        setSettings({ ...valid, enabled: false });
        setNotice(
          "Rascunho salvo neste navegador. Nenhuma mensagem será enviada.",
        );
      }
      setDirty(false);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Falha ao salvar.");
    } finally {
      setBusy(false);
    }
  }
  async function check() {
    setBusy(true);
    setNotice("");
    try {
      const data = await api("/api/whatsapp/account");
      setPhone(data);
      setNotice("Número consultado na API oficial. Isso não ativa o bot.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Falha ao verificar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="instagram-area whatsapp-area">
      <div className="ig-connection">
        <span className="ig-symbol">
          <MessageCircle size={25} />
        </span>
        <div>
          <strong>{phone?.number || "WhatsApp da empresa"}</strong>
          <p>
            {phone
              ? phone.name
              : configured
                ? "Conector configurado. Verifique o número antes de ativar."
                : "Ferramenta opcional. Configure somente se sua empresa quiser usar."}
          </p>
        </div>
        <span className="badge">
          {configured ? "Conector configurado" : "Não configurado"}
        </span>
      </div>
      <nav className="ig-tabs" aria-label="Áreas do WhatsApp">
        {[
          ["overview", "Visão geral"],
          ["rules", "Respostas automáticas"],
          ["setup", "Conexão"],
        ].map(([id, label]) => (
          <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>
      {notice ? (
        <p className="ig-notice" role="status">
          {notice}
        </p>
      ) : null}
      {!loaded ? <p role="status">Carregando WhatsApp…</p> : null}
      {tab === "overview" ? (
        <>
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>Atendimento no seu ritmo</h2>
                <p>
                  A gestão funciona normalmente mesmo sem configurar o WhatsApp.
                </p>
              </div>
            </div>
            <div className="ig-panel-body">
              <p>
                Crie respostas para orçamento, serviços, suporte ou financeiro.
                Quem escreve uma palavra-chave recebe a mensagem que você
                definiu.
              </p>
              <div className="wa-overview-actions">
                <button className="primary" onClick={() => setTab("rules")}>
                  <MessageCircle size={17} />
                  Preparar respostas
                </button>
                <button
                  className="quiet"
                  disabled={!configured || busy}
                  onClick={() => void check()}
                >
                  <RefreshCw size={16} />
                  Verificar número
                </button>
                <button className="quiet" onClick={() => setTab("setup")}>
                  Como conectar
                  <ArrowUpRight size={16} />
                </button>
              </div>
              <p className="ig-footnote">
                Sem IA. O bot começa pausado, e você decide quando ativar. A
                conexão real usa a API oficial do WhatsApp Business; seu
                WhatsApp pessoal não foi conectado.
              </p>
            </div>
          </section>
          <section className="panel ig-activity">
            <div className="panel-head">
              <div>
                <h2>Atividade da automação</h2>
                <p>
                  Últimas respostas registradas. Aceitação pela API não comprova
                  entrega ou leitura.
                </p>
              </div>
            </div>
            {events.length ? (
              <ul>
                {events.map((e) => (
                  <li key={e.event_id}>
                    <span>{e.rule_name}</span>
                    <strong>
                      {{
                        sent: "Aceita pela API",
                        processing: "Processando",
                        failed: "Falhou",
                        limited: "Limite de frequência",
                      }[e.status] || e.status}
                    </strong>
                    <time>
                      {new Date(e.created_at).toLocaleString("pt-BR")}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="ig-panel-body">
                <p>
                  Nenhuma atividade disponível. Registros reais aparecem após a
                  conexão e a ativação.
                </p>
              </div>
            )}
          </section>
        </>
      ) : null}
      {tab === "rules" ? (
        <>
          <div className="ig-toolbar">
            <div>
              <h2>Respostas por fluxo</h2>
              <p>
                Palavra-chave → resposta pronta. Vale a primeira regra
                compatível.
              </p>
            </div>
            <div>
              <button
                className="quiet"
                disabled={busy || settings.rules.length >= 30}
                onClick={add}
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
              disabled={busy || dirty || (!settings.enabled && (!ready || !settings.rules.some((rule) => rule.enabled)))}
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
                Exemplo: “orçamento” leva a uma pergunta sobre a empresa e o
                serviço.
              </p>
              <button className="primary" disabled={!loaded || busy} onClick={useStarter}>Usar modelo de atendimento</button>
              <button className="quiet" onClick={add}>
                Criar primeira regra
                <Plus size={16} />
              </button>
            </div>
          ) : null}
          <fieldset
            className="ig-rule-grid"
            aria-label="Regras do WhatsApp"
            disabled={busy}
          >
            {settings.rules.map((r, i) => (
              <article className="ig-rule-card" key={r.id}>
                <div className="ig-rule-top">
                  <span>REGRA {String(i + 1).padStart(2, "0")}</span>
                  <label>
                    <input
                      type="checkbox"
                      checked={r.enabled}
                      onChange={(e) =>
                        update(r.id, { enabled: e.target.checked })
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
                        rules: settings.rules.filter(
                          (item) => item.id !== r.id,
                        ),
                      })
                    }
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                <label className="field">
                  Nome da regra
                  <input
                    maxLength={100}
                    value={r.name}
                    onChange={(e) => update(r.id, { name: e.target.value })}
                  />
                </label>
                <label className="field">
                  Palavras-chave
                  <input
                    placeholder="Ex.: orçamento, preço, 1"
                    maxLength={500}
                    value={r.keywords}
                    onChange={(e) => update(r.id, { keywords: e.target.value })}
                  />
                  <small>
                    Separe opções por vírgulas. Você também pode usar números
                    para um menu simples.
                  </small>
                </label>
                <label className="field">
                  Resposta
                  <textarea
                    rows={4}
                    maxLength={900}
                    placeholder="Escreva a mensagem que será enviada."
                    value={r.reply}
                    onChange={(e) => update(r.id, { reply: e.target.value })}
                  />
                </label>
              </article>
            ))}
          </fieldset>
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>Teste antes de ativar</h2>
                <p>Simulação local, sem enviar mensagens ao WhatsApp.</p>
              </div>
            </div>
            <form
              className="ig-panel-body wa-simulator"
              onSubmit={(e) => {
                e.preventDefault();
                const rule = chooseRule(settings, "direct", text);
                setAnswer(
                  handoff(text)
                    ? "Atendimento humano solicitado. O bot pausa para esta pessoa."
                    : rule
                      ? rule.reply
                      : "Nenhuma regra compatível. O bot fica em silêncio.",
                );
              }}
            >
              <label className="field">
                Mensagem para testar
                <input
                  required
                  maxLength={1000}
                  placeholder="Ex.: quero um orçamento"
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    setAnswer("");
                  }}
                />
              </label>
              <button className="primary">
                <Send size={16} />
                Testar resposta
              </button>
              {answer ? (
                <div className="ig-preview" role="status">
                  <strong>Resposta prevista</strong>
                  <p>{answer}</p>
                </div>
              ) : null}
            </form>
          </section>
          <p className="ig-footnote">
            “Humano”, “atendente”, “pessoa”, “parar” e “cancelar” pausam o bot
            para aquela pessoa por 24 horas. A ferramenta responde a mensagens
            recebidas; não faz disparos em massa.
          </p>
        </>
      ) : null}
      {tab === "setup" ? (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Conexão opcional do WhatsApp</h2>
              <p>
                Instagram e WhatsApp são configurados e ativados separadamente.
              </p>
            </div>
          </div>
          <div className="ig-panel-body">
            <h3>Prontidão da conexão</h3>
            <ul aria-label="Verificações da conexão">
              <li>{configured ? "✓" : "○"} Credenciais do conector: {configured ? "configuradas" : "pendentes"}</li>
              <li>{ready ? "✓" : "○"} Pré-requisitos do bot: {ready ? "disponíveis" : "pendentes"}</li>
              <li>{phone ? "✓" : "○"} Consulta do número na Meta: {phone ? "confirmada nesta sessão" : "não realizada"}</li>
              <li>{settings.rules.some(rule => rule.enabled) && !dirty ? "✓" : "○"} Respostas: {dirty ? "alterações não salvas" : settings.rules.some(rule => rule.enabled) ? "preparadas" : "pendentes"}</li>
              <li>○ Recebimento e resposta reais: exigem teste após publicação e configuração do webhook.</li>
            </ul>
            <button className="quiet" disabled={busy || !loaded} onClick={() => void refreshConnection()}><RefreshCw size={16} />Atualizar conexão</button>
            <p>As verificações acima não certificam permissões de envio nem assinatura do webhook na Meta. A administração prepara a infraestrutura uma vez; a empresa revisa as mensagens e escolhe quando ativar.</p>
            <ol className="ig-steps">
              <li>
                <strong>Escolher o número comercial</strong>
                <p>
                  A empresa decide se quer integrar um número habilitado na
                  Plataforma WhatsApp Business. Não transferimos nem alteramos
                  seu número pessoal.
                </p>
              </li>
              <li>
                <strong>Autorizar a conta Meta</strong>
                <p>
                  Configurar o aplicativo Meta, o número, as permissões e o
                  token. O app WhatsApp Business, sozinho, não habilita esta
                  integração.
                </p>
              </li>
              <li>
                <strong>Concluir a conexão segura</strong>
                <p>
                  As credenciais ficam no servidor. Após publicação autorizada,
                  registrar o webhook HTTPS e testar com o número de
                  desenvolvimento.
                </p>
              </li>
              <li>
                <strong>Salvar e ativar quando quiser</strong>
                <p>
                  Testar as respostas, salvar as regras e ativar explicitamente
                  o bot. Você pode pausar quando precisar.
                </p>
              </li>
            </ol>
            <Link className="quiet" href="/configuracoes">
              Entrar na gestão
              <ArrowUpRight size={16} />
            </Link>
            <p className="ig-footnote">
              Esta versão conecta um número por instalação. Respostas
              automáticas de texto ficam dentro da janela de atendimento de 24
              horas. Templates e campanhas não fazem parte desta etapa. Podem
              existir custos da Meta, do provedor e da hospedagem, mesmo sem IA.
            </p>
          </div>
        </section>
      ) : null}
    </div>
  );
}
