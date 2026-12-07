import Link from "next/link";
import { connection } from "next/server";
import { scenarios } from "@/application/demo";
import { countByStatus, listEvents } from "@/application/events";
import { getDb } from "@/db/client";
import { statusEnum } from "@/db/schema";
import { isSource, sources } from "@/domain/sources";
import { AutoProcess } from "./auto-process";
import { ScenarioButtons } from "./scenario-buttons";
import { StatusBadge, dateTime, statusLabels } from "./ui";

export default async function DashboardPage({ searchParams }: PageProps<"/">) {
  await connection();
  const { status: param } = await searchParams;
  const status = statusEnum.enumValues.find((value) => value === param);
  const db = await getDb();
  const [rows, counts] = await Promise.all([listEvents(db, status), countByStatus(db)]);
  const pending = (counts.recebido ?? 0) + (counts.processando ?? 0) + (counts.aguardando_retentativa ?? 0);

  return (
    <>
      <AutoProcess active={pending > 0} />
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Eventos recebidos por webhook</h1>
      <p className="mt-2 max-w-2xl text-[15px] text-muted">
        Cada evento é validado, gravado e enfileirado no Redis; o processamento acontece depois da resposta, com novas tentativas e
        fila de falhas. Envie um cenário e acompanhe.
      </p>

      <section className="mt-6" aria-label="Enviar evento de teste">
        <ScenarioButtons scenarios={Object.entries(scenarios).map(([id, s]) => ({ id, ...s }))} />
      </section>

      <ul className="mt-8 flex flex-wrap gap-1.5" aria-label="Filtrar por status">
        {[undefined, ...statusEnum.enumValues].map((value) => (
          <li key={value ?? "todos"}>
            <Link
              href={value ? `/?status=${value}` : "/"}
              aria-current={value === status ? "page" : undefined}
              className={`inline-block rounded-full px-3 py-1.5 text-sm ring-1 ring-inset ${
                value === status ? "bg-ink text-white ring-ink" : "bg-white text-muted ring-line hover:text-ink"
              }`}
            >
              {value ? `${statusLabels[value]} (${counts[value] ?? 0})` : "Todos"}
            </Link>
          </li>
        ))}
      </ul>

      {rows.length === 0 ? (
        <p className="mt-4 rounded-lg bg-white px-5 py-10 text-center text-muted ring-1 ring-line">Nenhum evento. Envie um cenário acima.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line overflow-hidden rounded-lg bg-white ring-1 ring-line">
          {rows.map((event) => (
            <li key={event.id}>
              <Link href={`/eventos/${event.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-paper">
                <span className="min-w-0">
                  <span className="block font-mono text-[13px] text-ink">{event.type}</span>
                  <span className="block text-[13px] text-muted">
                    {isSource(event.source) ? sources[event.source].label : event.source} · {dateTime(event.receivedAt)} ·{" "}
                    {event.attempts} tentativa(s)
                  </span>
                  {event.lastError && <span className="block text-[13px] text-danger">{event.lastError}</span>}
                </span>
                <StatusBadge status={event.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
