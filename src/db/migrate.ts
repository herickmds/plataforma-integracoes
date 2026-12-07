/**
 * Aplica as migrações versionadas (pasta drizzle/).
 * Roda no build da Vercel antes do `next build`. Sem URL de banco, não faz nada.
 */
import path from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

async function main() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) {
    console.log("DATABASE_URL/POSTGRES_URL ausente: migrações ignoradas (desenvolvimento usa PGlite).");
    return;
  }
  const client = postgres(url, { prepare: false, max: 1 });
  await migrate(drizzle(client), { migrationsFolder: path.join(process.cwd(), "drizzle") });
  await client.end();
  console.log("Migrações aplicadas.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
