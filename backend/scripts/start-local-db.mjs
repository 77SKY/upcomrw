import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const databaseDir = path.join(projectRoot, '.postgres-data');
const password = 'menya_local_2026';

const isPortOpen = (port) => new Promise((resolve) => {
  const socket = net.connect({ host: '127.0.0.1', port });
  socket.once('connect', () => { socket.destroy(); resolve(true); });
  socket.once('error', () => resolve(false));
  socket.setTimeout(1000, () => { socket.destroy(); resolve(false); });
});

const embedded = new EmbeddedPostgres({
  databaseDir,
  user: 'postgres',
  password,
  port: 5432,
  persistent: true,
  autoRehydrateSymlinks: true,
  onLog: () => {},
  onError: (message) => console.error(message),
});

const alreadyRunning = await isPortOpen(5432);

if (!alreadyRunning) {
  if (!fs.existsSync(path.join(databaseDir, 'PG_VERSION'))) {
    await embedded.initialise();
  }
  await embedded.start();
}

const client = new pg.Client({
  host: '127.0.0.1',
  port: 5432,
  user: 'postgres',
  password,
  database: 'postgres',
});
await client.connect();
const existing = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', ['tutoring_db']);
if (existing.rowCount === 0) {
  await client.query('CREATE DATABASE tutoring_db');
}
await client.end();

console.log(`Local PostgreSQL ${alreadyRunning ? 'already running' : 'ready'} on localhost:5432 (database: tutoring_db, user: postgres)`);

if (!alreadyRunning) {
  setInterval(() => {}, 2147483647);
}
