import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getEvent } from "@/application/events";
import { getDb } from "@/db/client";

/** Evento com histórico e registro gerado. */
export async function GET(_: NextRequest, context: RouteContext<"/api/eventos/[id]">) {
  const { id } = await context.params;
  const result = z.uuid().safeParse(id).success ? await getEvent(await getDb(), id) : null;
  if (!result) return NextResponse.json({ erro: { codigo: "nao_encontrado", mensagem: "Evento não encontrado." } }, { status: 404 });
  return NextResponse.json({ dados: result });
}
