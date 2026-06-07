import { fileURLToPath } from 'node:url';
import { crearApp } from './api/app.ts';
import { config } from './config.ts';
import { conectar } from './db/conexion.ts';
import { migrar } from './db/migrar.ts';

const pool = conectar();
await migrar(pool);
const servidor = crearApp(pool, fileURLToPath(new URL('../../client/dist', import.meta.url))).listen(config.puerto, () => {
  console.log(`Servidor listo en http://localhost:${config.puerto}`);
});
process.on('SIGTERM', () => servidor.close(() => pool.end()));
