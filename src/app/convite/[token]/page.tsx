import { InvitePage } from "@/components/invite-page";
export const dynamic = "force-dynamic";
export const metadata = { title: "Convite · Alta OS", robots: { index: false, follow: false } };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <InvitePage token={token} />;
}
