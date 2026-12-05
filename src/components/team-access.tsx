"use client";
import { useEffect, useState } from "react";
import { useData } from "./data-provider";
import {
  grantEmployee,
  listEmployees,
  resetEmployeePassword,
  revokeEmployee,
  type EmployeeAccess,
} from "@/lib/cloud";
type Member = EmployeeAccess;
export function TeamAccess() {
  const store = useData();
  const [members, setMembers] = useState<Member[]>([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [registrationLink, setRegistrationLink] = useState(""),
    [shareMessage, setShareMessage] = useState("");
  useEffect(() => {
    setRegistrationLink(window.location.origin + "/entrar?perfil=funcionario");
  }, []);
  async function load() {
    setMembers(await listEmployees(store.workspaceId));
  }
  useEffect(() => {
    if (store.role === "admin" && store.backend === "cloud")
      void load().catch((e) => setMessage(e.message));
  }, [store.role, store.backend, store.workspaceId]);
  if (store.role !== "admin" || store.backend !== "cloud") return null;
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Acessos dos funcionários</h2>
          <p>Somente o dono pode liberar ou remover o acesso à empresa.</p>
        </div>
      </div>
      <div className="settings-content">
        <div className="team-registration">
          <h3>Traga sua equipe para a operação</h3>
          <p>
            Compartilhe o link. A pessoa cria a própria conta e você libera o
            acesso abaixo.
          </p>
          <label className="field">
            Link de cadastro da equipe
            <input
              value={registrationLink}
              readOnly
              onFocus={(event) => event.currentTarget.select()}
            />
          </label>
          <button
            className="quiet"
            type="button"
            disabled={!registrationLink}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(registrationLink);
                setShareMessage(
                  "Link copiado. Agora você pode enviar para seu colaborador.",
                );
              } catch {
                setShareMessage(
                  "Não foi possível copiar automaticamente. Selecione e copie o link no campo acima.",
                );
              }
            }}
          >
            Copiar link de cadastro
          </button>
          {shareMessage ? <p role="status">{shareMessage}</p> : null}
          <p>
            O link não libera acesso: cada funcionário vê somente suas demandas
            e os clientes associados após sua confirmação.
          </p>
        </div>
        <p>
          Peça ao funcionário para abrir{" "}
          <a href="/entrar?perfil=funcionario">a página de login</a>, escolher
          Sou funcionário e criar a própria conta. Depois vincule abaixo.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget);
            setBusy(true);
            setMessage("");
            try {
              await grantEmployee(
                store.workspaceId,
                String(fields.get("email")),
                String(fields.get("team")),
              );
              await load();
              setMessage(
                "Acesso liberado. O funcionário pode entrar com a própria senha.",
              );
            } catch (err) {
              setMessage(
                err instanceof Error ? err.message : "Falha ao liberar.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="field">
            E-mail do funcionário
            <input type="email" name="email" required />
          </label>
          <label className="field">
            Pessoa da equipe
            <select aria-label="Pessoa da equipe" name="team" required>
              <option value="">Selecione</option>
              {store.data.team
                .filter((p) => !p.archived)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
          <button className="primary" disabled={busy}>
            Liberar acesso de funcionário
          </button>
        </form>
        {!store.data.team.some((person) => !person.archived) ? (
          <p>
            Primeiro, adicione uma pessoa na aba Equipe para poder vincular o
            acesso.
          </p>
        ) : null}
        <ul className="team-access-list">
          {members.map((m) => (
            <li key={m.user_id}>
              {store.data.team.find((p) => p.id === m.team_member_id)?.name ||
                "Pessoa arquivada ou removida"}{" "}
              <small>{m.email}</small>{" "}
              <button
                className="quiet"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setMessage("");
                  try {
                    await revokeEmployee(store.workspaceId, m.user_id);
                    await load();
                    setMessage(
                      "Acesso removido. Novas consultas e alterações serão negadas.",
                    );
                  } catch (err) {
                    setMessage(
                      err instanceof Error ? err.message : "Falha ao remover.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Remover acesso
              </button>
              <form
                className="inline-form"
                onSubmit={async (event) => {
                  event.preventDefault();
                  const form = event.currentTarget;
                  const password = String(
                    new FormData(form).get("password") || "",
                  );
                  setBusy(true);
                  setMessage("");
                  try {
                    await resetEmployeePassword(
                      store.workspaceId,
                      m.user_id,
                      password,
                    );
                    form.reset();
                    setMessage(
                      "Senha redefinida. Passe a nova senha para a pessoa por um canal seguro.",
                    );
                  } catch (err) {
                    setMessage(
                      err instanceof Error
                        ? err.message
                        : "Falha ao redefinir a senha.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <label className="field">
                  Nova senha para {m.email}
                  <input
                    name="password"
                    type="password"
                    minLength={8}
                    autoComplete="new-password"
                    required
                  />
                </label>
                <button className="quiet" disabled={busy}>
                  Redefinir senha
                </button>
              </form>
            </li>
          ))}
        </ul>
        {message ? <p role="status">{message}</p> : null}
      </div>
    </section>
  );
}
