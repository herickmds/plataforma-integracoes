import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Hub de Integrações", template: "%s · Hub de Integrações" },
  description:
    "Projeto autoral de Herick Marçal: recebimento de webhooks assinados, fila no Redis, retentativas com backoff, fila de falhas e reprocessamento.",
};

const repoUrl = "https://github.com/herickmds/plataforma-integracoes";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <header className="border-b border-line bg-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-3.5">
            <Link href="/" className="text-[15px] font-semibold tracking-tight">
              Hub de <span className="text-brand">Integrações</span>
            </Link>
            <nav className="flex gap-4 text-sm text-muted">
              <Link href="/" className="hover:text-ink">
                Painel
              </Link>
              <Link href="/docs" className="hover:text-ink">
                Webhooks
              </Link>
              <a href={repoUrl} target="_blank" rel="noopener noreferrer" className="hover:text-ink">
                Código
              </a>
            </nav>
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-8">{children}</main>
        <footer className="mx-auto w-full max-w-5xl px-5 pb-8 text-[13px] text-muted">
          Projeto autoral de{" "}
          <a href="https://herick-marcal.vercel.app" className="text-brand hover:underline">
            Herick Marçal
          </a>
          . Pedidos e pagamentos são fictícios.
        </footer>
      </body>
    </html>
  );
}
