"use client";
import { useState } from "react";
import { readLocal } from "@/lib/local";
import type { Data } from "@/lib/model";
import { useData } from "./data-provider";
export function LocalRecovery() {
  const store = useData();
  const [found, setFound] = useState<Data | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  if (store.role !== "admin" || store.backend !== "cloud") return null;
  return <section className="panel local-recovery" aria-labelledby="local-recovery-title">
    <h2 id="local-recovery-title">Recuperar registros deste navegador</h2>
    <p>Procure clientes e assinaturas cadastrados antes de conectar a conta. A busca apenas lê os dados deste navegador e endereço; não altera o servidor.</p>
    <button className="quiet" disabled={busy} onClick={async () => {
      setBusy(true); setFound(null); setMessage("");
      try {
        const { data } = await readLocal();
        const total = data.clients.length + data.entries.length + data.subscriptions.length + data.team.length + data.tasks.length;
        if (total) { setFound(data); setMessage(data.clients.length + " clientes, " + data.subscriptions.length + " assinaturas e " + data.entries.length + " lançamentos encontrados. Exporte uma cópia antes de importar."); }
        else setMessage("Nenhum registro local encontrado neste navegador e endereço. Se usou outro link ou outro navegador, abra-o no mesmo celular. Nenhum dado foi alterado.");
      } catch { setMessage("Não foi possível ler os registros locais. Não limpe os dados do navegador; tente novamente."); }
      finally { setBusy(false); }
    }}>{busy ? "Procurando…" : "Procurar registros neste navegador"}</button>
    {message ? <p role="status">{message}</p> : null}
    {found ? <><button className="primary" onClick={() => {
      const blob = new Blob([JSON.stringify({ application: "alta-captura-gestao", exportedAt: new Date().toISOString(), example: false, data: found }, null, 2)], {type:"application/json"});
      const url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = "alta-captura-recuperacao-" + new Date().toISOString().slice(0,10) + ".json"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    }}>Exportar registros encontrados</button><p>Depois de conferir o arquivo, use Importar backup acima. A importação pede confirmação e substitui os dados atuais do servidor; exporte também o backup atual antes de confirmar.</p></> : null}
  </section>;
}
