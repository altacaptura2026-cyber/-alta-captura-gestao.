import type { Metadata } from "next";
import { DataProvider } from "@/components/data-provider";
import "./globals.css";
import { AccessBoundary } from "@/components/access-boundary";
export const metadata: Metadata = {
  title: "Alta Captura · Gestão",
  description:
    "Gestão da operação, clientes, recebimentos, custos e equipe da Alta Captura.",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <DataProvider><AccessBoundary>{children}</AccessBoundary></DataProvider>
      </body>
    </html>
  );
}
