import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";
import { getEvent } from "@/application/events";
import { getDb } from "@/db/client";
import { reprocessAction } from "../../actions";
import { AutoProcess } from "../../auto-process";
import { StatusBadge, dateTime } from "../../ui";

export const metadata: Metadata = { title: "Evento" };

const levelStyles = { info: "border-line", aviso: "border-amber-400", erro: "border-danger" };

function Json({ title, value }: { title: string; value: unknown }) {
  return (
    <section className="min-w-0">
      <h2 className="mb-2 text-[15px] font-semibold">{title}</h2>
      <pre className="overflow-x-auto rounded-lg bg-ink p-4 text-[13px] leading-relaxed text-white">{JSON.stringify(value, null, 2)}</pre>
    </section>
  );
}

export default async function EventPage({ params }: PageProps<"/eventos/[id]">) {
  await connection();
  const { id } = await params;
  const result = z.uuid().safeParse(id).success ? await getEvent(await getDb(), id) : null;
  if (!result) notFound();
  const { event, logs, record } = result;
  const pending = !["processado", "falhou"].includes(event.status);

  return (
    <>
      <AutoProcess active={pending} />
      <Link href="/" className="text-sm text-muted hover:text-ink">
        ← Painel
      </Link>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-mono text-xl font-semibold">{event.type}</h1>
          <p className="text-sm text-muted">
            Origem {event.source} · chave {event.key} · recebido em {dateTime(event.receivedAt)}
          </p>
        </div>
        <StatusBadge status={event.status} />
      </div>

      {event.status === "falhou" && (
        <form action={reprocessAction} className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-white p-4 ring-1 ring-danger/30">
          <input type="hidden" name="id" value={event.id} />
          <p className="text-sm text-danger">{event.lastError}</p>
          <button type="submit" className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white">
            Reprocessar
          </button>
        </form>
      )}
      {event.nextAttemptAt && <p className="mt-4 text-sm text-amber-800">Próxima tentativa: {dateTime(event.nextAttemptAt)}</p>}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="min-w-0">
          <h2 className="mb-2 text-[15px] font-semibold">Histórico</h2>
          <ol className="grid gap-3 rounded-lg bg-white p-4 ring-1 ring-line">
            {logs.map((entry) => (
              <li key={entry.id} className={`border-l-2 pl-3 ${levelStyles[entry.level]}`}>
                <p className="text-sm">{entry.message}</p>
                <p className="text-[12px] text-muted">{dateTime(entry.createdAt)}</p>
              </li>
            ))}
          </ol>
        </section>
        <div className="grid min-w-0 content-start gap-6">
          <Json title="Payload recebido" value={event.payload} />
          {record && <Json title="Registro gerado no destino" value={record.data} />}
        </div>
      </div>
    </>
  );
}
