import pg from 'pg';

const client = new pg.Client({
  host: '127.0.0.1',
  port: 5432,
  user: 'postgres',
  password: 'menya_local_2026',
  database: 'postgres',
});

await client.connect();
const user = await client.query('SELECT current_user');
console.log(`connected as ${user.rows[0].current_user}`);
const exists = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', ['tutoring_db']);
if (exists.rowCount === 0) {
  await client.query('CREATE DATABASE tutoring_db');
  console.log('created tutoring_db');
} else {
  console.log('tutoring_db exists');
}
await client.end();
