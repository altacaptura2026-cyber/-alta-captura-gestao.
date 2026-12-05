import Link from "next/link";
export default function NotFound() {
  return (
    <main className="not-found">
      <h1>Página não encontrada</h1>
      <p>Continue pela visão geral da agência.</p>
      <Link href="/">Ir para o painel</Link>
    </main>
  );
}
