import { NextResponse, type NextRequest } from "next/server";
import { listEvents } from "@/application/events";
import { statusEnum } from "@/db/schema";
import { getDb } from "@/db/client";

/** Últimos 50 eventos, com filtro opcional por status. */
export async function GET(request: NextRequest) {
  const param = request.nextUrl.searchParams.get("status");
  const status = statusEnum.enumValues.find((value) => value === param);
  if (param && !status) {
    return NextResponse.json({ erro: { codigo: "status_invalido", mensagem: "Status desconhecido." } }, { status: 400 });
  }
  return NextResponse.json({ dados: await listEvents(await getDb(), status) });
}
