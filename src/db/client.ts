import path from "node:path";
import * as schema from "./schema";
import type { PgDatabase } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";

// DATABASE_URL varsa gerçek PostgreSQL, yoksa gömülü PostgreSQL (PGlite) kullanılır.
export type Db = PgDatabase<any, typeof schema>;
type Handle = { db: Db; migrate: () => Promise<void>; close: () => Promise<void> };

const migrationsFolder = path.join(process.cwd(), "drizzle");

async function open(): Promise<Handle> {
  if (process.env.DATABASE_URL) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const client = postgres(process.env.DATABASE_URL);
    const db = drizzle(client, { schema });
    return { db: db as unknown as Db, migrate: () => migrate(db, { migrationsFolder }), close: () => client.end() };
  }
  const { mkdirSync } = await import("node:fs");
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = path.join(process.cwd(), ".data", "pglite");
  mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  return { db: db as unknown as Db, migrate: () => migrate(db, { migrationsFolder }), close: () => client.close() };
}

const g = globalThis as unknown as { __mfDb?: Promise<Handle> };
export const getHandle = () => (g.__mfDb ??= open());
export const getDb = async () => (await getHandle()).db;

/** Ham SQL; iki sürücünün farklı sonuç biçimini tekilleştirir. */
export async function rows<T>(query: SQL): Promise<T[]> {
  const res = (await (await getDb()).execute(query)) as unknown as T[] | { rows: T[] };
  return Array.isArray(res) ? [...res] : res.rows;
}

/** Verilen bağlantı/işlem (transaction) üzerinde ham SQL çalıştırır. İşlem içindeki okumalar için kullanılır. */
export async function rowsOn<T>(db: { execute: (q: SQL) => Promise<unknown> }, query: SQL): Promise<T[]> {
  const res = (await db.execute(query)) as unknown as T[] | { rows: T[] };
  return Array.isArray(res) ? [...res] : res.rows;
}
