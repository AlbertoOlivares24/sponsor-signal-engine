import { Pool } from "pg";
import { loadEnvFile } from "./env.js";

const DEFAULT_DATABASE_URL = "postgres://postgres:postgres@localhost:5432/sponsor_signals";

export function createPool(databaseUrl?: string): Pool {
  loadEnvFile();

  const url = databaseUrl || process.env.DATABASE_URL || DEFAULT_DATABASE_URL;
  return new Pool({ connectionString: url });
}
