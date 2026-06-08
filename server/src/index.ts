import { fileURLToPath } from 'node:url';
import { createApp } from './api/app.ts';
import { config } from './config.ts';
import { connect } from './db/connection.ts';
import { migrar } from './db/migrate.ts';

const pool = connect();
await migrar(pool);
const server = createApp(pool, fileURLToPath(new URL('../../client/dist', import.meta.url))).listen(config.port, () => {
  console.log(`Server ready at http://localhost:${config.port}`);
});
process.on('SIGTERM', () => server.close(() => pool.end()));
