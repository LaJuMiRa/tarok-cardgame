import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, IncomingMessage, Server, ServerResponse } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import { ClientMessage, Look, ServerMessage } from './protocol.js';
import { Table } from './table.js';

interface Client {
  ws: WebSocket;
  playerId: string | null;
  name: string;
  look?: Look;
  friendId?: string;
  table: Table | null;
}

const HEX = /^#[0-9a-fA-F]{6}$/;
/** Nur Farben und ein kleines JPEG durchlassen, alles andere verwerfen. */
export function cleanLook(l: unknown): Look | undefined {
  if (!l || typeof l !== 'object') return undefined;
  const { bg, fg, photo } = l as Record<string, unknown>;
  if (typeof bg !== 'string' || typeof fg !== 'string' || !HEX.test(bg) || !HEX.test(fg)) return undefined;
  const okPhoto = typeof photo === 'string' && photo.length <= 60_000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo);
  return okPhoto ? { bg, fg, photo } : { bg, fg };
}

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

// Ohne 0/O und 1/I/L, damit man Codes gut vorlesen kann
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export interface ServerOptions {
  port: number;
  staticDir?: string;
  botDelayMs?: number;
}

export function startServer(opts: ServerOptions): { server: Server; tables: Map<string, Table>; close(): Promise<void> } {
  const tables = new Map<string, Table>();
  const clients = new Set<Client>();

  const send = (c: Client, msg: ServerMessage) => {
    if (c.ws.readyState === WebSocket.OPEN) c.ws.send(JSON.stringify(msg));
  };

  const broadcast = (table: Table) => {
    for (const c of clients) {
      if (c.table === table && c.playerId) send(c, { t: 'table', table: table.view(c.playerId) });
    }
  };

  const newCode = () => {
    let code = '';
    do {
      code = Array.from({ length: 5 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('');
    } while (tables.has(code));
    return code;
  };

  const http = createServer((req, res) => serveStatic(req, res, opts.staticDir));
  const wss = new WebSocketServer({ server: http, path: '/ws' });

  wss.on('connection', (ws) => {
    const client: Client = { ws, playerId: null, name: '', table: null };
    clients.add(client);

    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return send(client, { t: 'error', message: 'Ungültige Nachricht' });
      }
      try {
        handle(client, msg);
      } catch (e) {
        send(client, { t: 'error', message: e instanceof Error ? e.message : 'Fehler' });
      }
    });

    ws.on('close', () => {
      clients.delete(client);
      if (client.table && client.playerId) {
        const stillHere = [...clients].some((c) => c.table === client.table && c.playerId === client.playerId);
        if (!stillHere) client.table.disconnect(client.playerId);
        cleanup(client.table);
      }
    });
  });

  function cleanup(table: Table) {
    // Leere Tische nach 30 Minuten aufräumen
    setTimeout(() => {
      const anyone = [...clients].some((c) => c.table === table);
      if (!anyone && tables.get(table.code) === table) {
        table.dispose();
        tables.delete(table.code);
      }
    }, 30 * 60 * 1000).unref();
  }

  function handle(c: Client, msg: ClientMessage) {
    if (msg.t === 'hello') {
      const name = String(msg.name ?? '').trim().slice(0, 20);
      if (!name) throw new Error('Bitte einen Namen eingeben');
      c.playerId = /^[a-zA-Z0-9-]{8,64}$/.test(msg.playerId) ? msg.playerId : crypto.randomUUID();
      c.name = name;
      c.look = cleanLook(msg.look);
      c.friendId = typeof msg.friendId === 'string' && /^[a-zA-Z0-9-]{8,64}$/.test(msg.friendId) && msg.friendId !== c.playerId ? msg.friendId : undefined;
      send(c, { t: 'welcome', playerId: c.playerId });
      // Profil geändert, während man am Tisch sitzt
      if (c.table && c.table.seatOf(c.playerId) !== null) c.table.join(c.playerId, c.name, c.look, c.friendId);
      return;
    }
    if (!c.playerId) throw new Error('Erst anmelden');
    const pid = c.playerId;

    switch (msg.t) {
      case 'create': {
        const table = new Table(newCode(), pid, { changed: broadcast }, { rules: msg.rules, botDelayMs: opts.botDelayMs });
        tables.set(table.code, table);
        c.table = table;
        table.join(pid, c.name, c.look, c.friendId);
        return;
      }
      case 'join': {
        const table = tables.get(String(msg.code).toUpperCase());
        if (!table) throw new Error('Diesen Tisch gibt es nicht (mehr)');
        c.table = table;
        table.join(pid, c.name, c.look, c.friendId);
        return;
      }
    }

    const table = c.table;
    if (!table) throw new Error('Du bist an keinem Tisch');
    switch (msg.t) {
      case 'sit':
        return table.sit(pid, c.name, msg.seat, c.look, c.friendId);
      case 'bot':
        return table.setBot(pid, msg.seat, msg.level);
      case 'rules':
        return table.setRules(pid, msg.rules);
      case 'start':
        return table.start(pid);
      case 'action':
        return table.act(pid, msg.action);
      case 'next':
        return table.next(pid);
      case 'emote': {
        const seat = table.seatOf(pid);
        if (seat === null) return;
        const text = String(msg.text).slice(0, 40);
        for (const o of clients) if (o.table === table) send(o, { t: 'emote', seat, text });
        return;
      }
      case 'leave':
        table.leave(pid);
        c.table = null;
        send(c, { t: 'left' });
        cleanup(table);
        return;
    }
  }

  http.listen(opts.port);
  return {
    server: http,
    tables,
    close: () =>
      new Promise((resolve) => {
        for (const t of tables.values()) t.dispose();
        for (const c of clients) c.ws.terminate();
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
  const url = new URL(req.url ?? '/', 'http://x');
  let path = normalize(join(dir, decodeURIComponent(url.pathname)));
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
