CREATE TYPE "public"."nivel_log" AS ENUM('info', 'aviso', 'erro');--> statement-breakpoint
CREATE TYPE "public"."status_evento" AS ENUM('recebido', 'processando', 'aguardando_retentativa', 'processado', 'falhou');--> statement-breakpoint
CREATE TABLE "logs_evento" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" uuid NOT NULL,
	"nivel" "nivel_log" NOT NULL,
	"mensagem" text NOT NULL,
	"dados" jsonb,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "eventos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"origem" text NOT NULL,
	"tipo" text NOT NULL,
	"chave" text NOT NULL,
	"payload" jsonb NOT NULL,
	"status" "status_evento" DEFAULT 'recebido' NOT NULL,
	"tentativas" integer DEFAULT 0 NOT NULL,
	"ultimo_erro" text,
	"proxima_tentativa_em" timestamp with time zone,
	"recebido_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"processado_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "registros" (
	"id" serial PRIMARY KEY NOT NULL,
	"origem" text NOT NULL,
	"chave" text NOT NULL,
	"tipo" text NOT NULL,
	"dados" jsonb NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "logs_evento" ADD CONSTRAINT "logs_evento_evento_id_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "logs_evento_id" ON "logs_evento" USING btree ("evento_id");--> statement-breakpoint
CREATE UNIQUE INDEX "eventos_origem_chave" ON "eventos" USING btree ("origem","chave");--> statement-breakpoint
CREATE INDEX "eventos_status" ON "eventos" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "registros_origem_chave" ON "registros" USING btree ("origem","chave");