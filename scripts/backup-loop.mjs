// Backup diário do banco da gestão (SQLite) dentro do volume /data/backups.
// Usa VACUUM INTO (cópia consistente com o sistema rodando) e mantém os últimos 14 dias.
import { mkdirSync, readdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";
const dir = process.env.DATA_DIR || "/data";
const file = join(dir, "gestao.db");
const target = join(dir, "backups");
const keep = Number(process.env.BACKUP_KEEP || 14);
function backup() {
  try {
    mkdirSync(target, { recursive: true });
    const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
    const db = new DatabaseSync(file);
    const day = new Date().toISOString().slice(0, 10);
    const out = join(target, `gestao-${day}.db`);
    try { unlinkSync(out); } catch {}
    db.exec(`VACUUM INTO '${out.replace(/'/g, "''")}'`);
    db.close();
    const files = readdirSync(target).filter((f) => /^gestao-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort();
    for (const old of files.slice(0, Math.max(0, files.length - keep))) unlinkSync(join(target, old));
    console.log(`[backup] ok ${out} (${files.length} arquivos antes da limpeza)`);
  } catch (e) {
    console.error("[backup] falhou:", e instanceof Error ? e.message : e);
  }
}
setTimeout(backup, 60_000);
setInterval(backup, 24 * 60 * 60_000);
