import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { DataProvider } from "@/components/data-provider";
import "./globals.css";
import { AccessBoundary } from "@/components/access-boundary";
import { themeBootScript } from "@/components/brand";


export const metadata: Metadata = {
  title: "Alta OS · Alta Captura",
  description: "O sistema da agência: missões do dia, clientes, conteúdo, dinheiro e equipe.",
  applicationName: "Alta OS",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = {
  themeColor: "#ffffff",
  colorScheme: "light dark",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={GeistSans.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body>
        <DataProvider><AccessBoundary>{children}</AccessBoundary></DataProvider>
      </body>
    </html>
  );
}
