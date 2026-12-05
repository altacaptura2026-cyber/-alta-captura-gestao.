import { ApprovalPage } from "@/components/approval-page";
export const dynamic = "force-dynamic";
export const metadata = { title: "Aprovação de conteúdo", robots: { index: false, follow: false } };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ApprovalPage token={token} />;
}
