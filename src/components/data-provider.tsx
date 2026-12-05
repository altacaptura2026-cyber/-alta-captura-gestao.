"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { emptyData, validateData, type Data } from "@/lib/model";
import { readLocal, saveLocal } from "@/lib/local";
import { demoData } from "@/lib/demo";
type Store = {
  data: Data;
  ready: boolean;
  busy: boolean;
  demo: boolean;
  backend: "local" | "cloud";
  configured: boolean;
  email: string;
  role: "admin" | "editor" | "viewer" | "employee" | "";
  /** Nível por módulo vindo do servidor (no modo local, acesso total). */
  permissions: Permissions;
  roleName: string;
  workspaceId: string;
  revision: number;
  error: string;
  filter: string;
  setFilter: (value: string) => void;
  commit: (next: Data) => Promise<boolean>;
  toggleDemo: () => void;
  notify: (message: string) => void;
  reload: () => Promise<void>;
  connect: (email: string, password: string, mode?: "owner" | "employee") => Promise<void>;
  createWorkspace: () => Promise<void>;
  disconnect: () => Promise<void>;
};
type Permissions = import("@/lib/cloud").Permissions;
const LOCAL_ACCESS: Permissions = { clientes: "edit", demandas: "edit", financeiro: "edit", equipe: "edit" };
const Context = createContext<Store | null>(null);
export function useData() {
  const value = useContext(Context);
  if (!value) throw new Error("Provider required");
  return value;
}
export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState(emptyData),
    [sample, setSample] = useState<Data | null>(null),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [backend, setBackend] = useState<"local" | "cloud">("local"),
    [email, setEmail] = useState(""),
    [role, setRole] = useState<"admin" | "editor" | "viewer" | "employee" | "">(""),
    [permissions, setPermissions] = useState<Permissions>(LOCAL_ACCESS),
    [roleName, setRoleName] = useState(""),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0),
    [notice, setNotice] = useState(""),
    [filter, setFilter] = useState("all");
  const version = useRef(0),
    workspace = useRef(""),
    saving = useRef(false);
  const configured = process.env.NEXT_PUBLIC_SERVER_DATA === "true";
  const notify = useCallback((message: string) => setNotice(message), []);
  const installCloud = useCallback(async (id?: string, mode?: "owner" | "employee") => {
    const cloud = await import("@/lib/cloud");
    const accessMode = mode || (localStorage.getItem("alta-access-mode") === "employee" ? "employee" : "owner");
    const doc = accessMode === "employee" ? await cloud.readCloud(id) : await cloud.ensureCloud(id);
    workspace.current = doc.workspaceId;
    version.current = doc.version;
    setRevision(doc.version);
    setData(doc.data);
    setSample(null);
    setBackend("cloud");
    setRole(doc.role);
    setPermissions(doc.permissions);
    setRoleName(doc.roleName);
    setError("");
    setReady(true);
  }, []);
  const reload = useCallback(async () => {
    setReady(false);
    try {
      if (workspace.current || (configured && email)) {
        await installCloud(workspace.current);
      } else {
        const doc = await readLocal();
        version.current = doc.version;
        setData(doc.data);
        setBackend("local");
        setError("");
        setReady(true);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao carregar dados.");
    }
  }, [installCloud, configured, email]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (configured) {
          const cloud = await import("@/lib/cloud");
          const session = await cloud.getSession();
          if (session.email) {
            if (cancelled) return;
            setEmail(session.email);
            await installCloud();
            return;
          }
        }
        const doc = await readLocal();
        if (cancelled) return;
        version.current = doc.version;
        setData(doc.data);
        setReady(true);
      } catch (e) {
        if (!cancelled)
          setError(
            e instanceof Error
              ? e.message
              : "Não foi possível carregar os dados.",
          );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [configured, installCloud]);
  const commit = useCallback(
    async (next: Data) => {
      if (saving.current) return false;
      if (backend === "cloud" && (role === "viewer" || role === "employee") && !sample) {
        notify(
          "Seu acesso é de consulta. Um administrador pode liberar a edição.",
        );
        return false;
      }
      if (!ready && !sample) {
        notify("Os dados ainda não estão disponíveis. Tente recarregar.");
        return false;
      }
      saving.current = true;
      setBusy(true);
      try {
        const validated = validateData(next);
        if (sample) {
          setSample(validated);
          notify("Exemplo atualizado. Nenhum dado real foi alterado.");
        } else {
          version.current =
            backend === "cloud"
              ? await (
                  await import("@/lib/cloud")
                ).saveCloud(validated, version.current, workspace.current)
              : await saveLocal(validated, version.current);
          setData(validated);
          notify("Alteração salva.");
        }
        return true;
      } catch (e) {
        notify(e instanceof Error ? e.message : "Não foi possível salvar.");
        return false;
      } finally {
        saving.current = false;
        setBusy(false);
      }
    },
    [backend, ready, sample, notify, role],
  );
  const connect = async (mail: string, password: string, mode?: "owner" | "employee") => {
    localStorage.setItem("alta-access-mode", mode || "owner");
    setBusy(true);
    try {
      const cloud = await import("@/lib/cloud");
      await cloud.signIn(mail, password);
      setData(emptyData());
      setSample(null);
      setRole("");
      setEmail(mail);
      setReady(false);
      setError("");
      await installCloud(undefined, mode);
      notify("Sua gestão está conectada. Dados salvos no servidor.");
    } catch (e) {
      const message = e instanceof Error ? e.message : "Falha na conexão.";
      setError(message);
      notify(message);
      throw e;
    } finally {
      setBusy(false);
    }
  };
  const createWorkspace = async () => {
    setBusy(true);
    setReady(false);
    setError("");
    try {
      await installCloud(workspace.current || undefined);
      notify("Seu acesso foi preparado. A gestão está conectada.");
    } catch (e) {
      const message =
        e instanceof Error
          ? e.message
          : "Não foi possível preparar seu acesso.";
      setError(message);
      notify(message);
    } finally {
      setBusy(false);
    }
  };
  const disconnect = async () => {
    setBusy(true);
    try {
      const cloud = await import("@/lib/cloud");
      await cloud.signOut();
      workspace.current = "";
      setEmail("");
      setRole("");
      setSample(null);
      const doc = await readLocal();
      version.current = doc.version;
      setData(doc.data);
      setBackend("local");
      setError("");
      setReady(true);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Falha ao sair.");
    } finally {
      setBusy(false);
    }
  };
  const toggleDemo = () => {
    if (saving.current) return;
    setSample((s) => (s ? null : demoData()));
    setFilter("all");
    setNotice("");
  };
  return (
    <Context.Provider
      value={{
        data: sample || data,
        ready: ready || Boolean(sample),
        busy,
        demo: Boolean(sample),
        backend,
        configured,
        email,
        role,
        permissions: backend === "cloud" ? permissions : LOCAL_ACCESS,
        roleName,
        workspaceId: workspace.current,
        revision,
        error,
        filter,
        setFilter,
        commit,
        toggleDemo,
        notify,
        reload,
        connect,
        createWorkspace,
        disconnect,
      }}
    >
      {children}
      {notice ? (
        <div className="toast" role="status">
          <span>{notice}</span>
          <button aria-label="Fechar aviso" onClick={() => setNotice("")}>
            ×
          </button>
        </div>
      ) : null}
    </Context.Provider>
  );
}
