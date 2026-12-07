import { NextResponse, type NextRequest } from "next/server";
import { resetDemo } from "@/application/demo";
import { getDeps } from "@/lib/deps";

/** Restaura os dados de demonstração. Chamado diariamente pelo Vercel Cron com o CRON_SECRET. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ erro: { codigo: "nao_autorizado", mensagem: "Não autorizado." } }, { status: 401 });
  }
  await resetDemo(await getDeps());
  return NextResponse.json({ dados: { restaurado: true } });
}
