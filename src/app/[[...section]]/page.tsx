import { notFound } from "next/navigation";
import { Workspace } from "@/components/workspace";
const sections = [
  "entrar",
  "clientes",
  "prospeccao",
  "recebimentos",
  "despesas",
  "assinaturas",
  "equipe",
  "demandas",
  "configuracoes",
  "instagram",
  "whatsapp",
];
export function generateStaticParams() {
  return [{ section: [] }, ...sections.map((s) => ({ section: [s] }))];
}
export default async function Page({
  params,
}: {
  params: Promise<{ section?: string[] }>;
}) {
  const { section } = await params;
  if (
    section &&
    (section.length > 1 ||
      (section.length === 1 && !sections.includes(section[0])))
  )
    notFound();
  return <Workspace />;
}
