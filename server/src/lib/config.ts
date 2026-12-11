import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
export const serverRoot = path.resolve(here, '..', '..');
export const repoRoot = path.resolve(serverRoot, '..');

// Load .env from the repo root if present (Node's built-in loader, no dependency).
const envFile = path.join(repoRoot, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

export const isTest = process.env.NODE_ENV === 'test';

export function databaseUrl(): string {
  const url = isTest ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      `${isTest ? 'TEST_DATABASE_URL' : 'DATABASE_URL'} is not set. Create .env as described under "Local files" in README.md.`,
    );
  }
  return url;
}

export const config = {
  port: Number(process.env.PORT ?? 4000),
  sessionTtlHours: Number(process.env.SESSION_TTL_HOURS ?? 12),
  metadataDir: path.join(serverRoot, 'metadata'),
  migrationsDir: path.join(serverRoot, 'migrations'),
  seedDir: path.join(serverRoot, 'seed'),
};
