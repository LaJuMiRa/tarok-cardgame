import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './server.js';

const here = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT ?? 8787);
const staticDir = process.env.STATIC_DIR ?? resolve(here, '../../web/dist');

startServer({ port, staticDir });
console.log(`Tarok-Server läuft auf http://localhost:${port}`);
