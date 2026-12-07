import type { EventStatus } from "@/db/schema";

export const statusLabels: Record<EventStatus, string> = {
  recebido: "Na fila",
  processando: "Processando",
  aguardando_retentativa: "Aguardando retentativa",
  processado: "Processado",
  falhou: "Falhou",
};

const statusStyles: Record<EventStatus, string> = {
  recebido: "bg-paper text-muted ring-line",
  processando: "bg-brand/8 text-brand ring-brand/25",
  aguardando_retentativa: "bg-amber-50 text-amber-800 ring-amber-200",
  processado: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  falhou: "bg-danger/5 text-danger ring-danger/25",
};

export function StatusBadge({ status }: { status: EventStatus }) {
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-medium ring-1 ring-inset ${statusStyles[status]}`}>
      {statusLabels[status]}
    </span>
  );
}

export function dateTime(value: Date): string {
  return value.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "medium", timeZone: "America/Sao_Paulo" });
}
