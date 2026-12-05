import { emptyData, validateData, type Data } from "./model";
export type Document = { data: Data; version: number };
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("alta-captura-gestao", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("documents");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(
        new Error(
          "Não foi possível abrir os dados deste navegador. Verifique as permissões de armazenamento.",
        ),
      );
  });
}
export async function readLocal(): Promise<Document> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("documents", "readonly");
    const req = tx.objectStore("documents").get("workspace");
    req.onsuccess = () => {
      try {
        const doc = req.result;
        resolve(
          doc
            ? { data: validateData(doc.data), version: doc.version }
            : { data: emptyData(), version: 0 },
        );
      } catch (e) {
        reject(e);
      }
    };
    req.onerror = () => reject(new Error("Falha ao ler dados locais."));
    tx.oncomplete = () => db.close();
  });
}
export async function saveLocal(data: Data, expected: number): Promise<number> {
  const db = await open();
  return new Promise((resolve, reject) => {
    let error = "Não foi possível salvar. Nenhuma alteração foi confirmada.";
    const tx = db.transaction("documents", "readwrite");
    const store = tx.objectStore("documents");
    const get = store.get("workspace");
    get.onsuccess = () => {
      if ((get.result?.version || 0) !== expected) {
        error =
          "Outra aba alterou estes dados. Recarregue antes de salvar para evitar perda de informações.";
        tx.abort();
        return;
      }
      store.put({ data, version: expected + 1 }, "workspace");
    };
    tx.oncomplete = () => {
      db.close();
      resolve(expected + 1);
    };
    tx.onabort = () => {
      db.close();
      reject(new Error(error));
    };
    tx.onerror = () => {
      db.close();
      reject(new Error(error));
    };
  });
}
