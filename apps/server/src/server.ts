import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, IncomingMessage, Server, ServerResponse } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import { PING, PONG } from './protocol.js';
import { codeFromQuery, Conn, EMPTY_TABLE_MS, newCode, Room } from './room.js';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

export interface ServerOptions {
  port: number;
  staticDir?: string;
  botDelayMs?: number;
}

interface NodeRoom {
  room: Room;
  conns: Set<Conn>;
}

/** Server zum Entwickeln und für den eigenen Rechner. Online läuft dieselbe Room-Klasse bei Cloudflare (apps/cloudflare). */
export function startServer(opts: ServerOptions): { server: Server; rooms: Map<string, NodeRoom>; close(): Promise<void> } {
  const rooms = new Map<string, NodeRoom>();

  const http = createServer((req, res) => serveStatic(req, res, opts.staticDir));
  const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 128 * 1024 });

  const open = (code: string): NodeRoom => {
    const conns = new Set<Conn>();
    const r = { room: new Room(code, { conns: () => conns }, { botDelayMs: opts.botDelayMs }), conns };
    rooms.set(code, r);
    return r;
  };
  const freeCode = () => {
    let code = newCode();
    while (rooms.has(code)) code = newCode();
    return code;
  };
  const drop = (r: NodeRoom) => {
    if (!r.room.isEmpty() || rooms.get(r.room.code) !== r) return;
    r.room.dispose();
    rooms.delete(r.room.code);
  };

  wss.on('connection', (ws, req) => {
    const code = codeFromQuery(new URL(req.url ?? '/', 'http://x').searchParams) ?? freeCode();
    const r = rooms.get(code) ?? open(code);
    const conn: Conn = {
      info: null,
      send: (msg) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
      },
    };
    r.conns.add(conn);

    ws.on('message', (raw) => {
      const text = String(raw);
      if (text === PING) return ws.send(PONG);
      r.room.receive(conn, text);
    });
    // Ohne eigene Behandlung würde eine kaputte Verbindung den ganzen Server beenden
    ws.on('error', () => ws.terminate());
    ws.on('close', () => {
      r.conns.delete(conn);
      r.room.closed(conn);
      if (r.conns.size > 0) return;
      if (r.room.table) setTimeout(() => drop(r), EMPTY_TABLE_MS).unref();
      else drop(r);
    });
  });

  http.listen(opts.port);
  return {
    server: http,
    rooms,
    close: () =>
      new Promise((resolve) => {
        for (const r of rooms.values()) r.room.dispose();
        for (const ws of wss.clients) ws.terminate();
        wss.close();
        http.close(() => resolve());
      }),
  };
}

function serveStatic(req: IncomingMessage, res: ServerResponse, dir?: string) {
  if (!dir) {
    res.writeHead(404).end('Kein Frontend gebaut');
    return;
  }
  let path: string;
  try {
    path = normalize(join(dir, decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)));
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (!path.startsWith(dir)) {
    res.writeHead(403).end();
    return;
  }
  // Single-Page-App: unbekannte Pfade (z. B. /t/ABCDE) liefern index.html
  if (!existsSync(path) || statSync(path).isDirectory()) path = join(dir, 'index.html');
  if (!existsSync(path)) {
    res.writeHead(404).end();
    return;
  }
  const ext = extname(path);
  res.writeHead(200, {
    'Content-Type': MIME[ext] ?? 'application/octet-stream',
    'Cache-Control': path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  createReadStream(path).pipe(res);
}
