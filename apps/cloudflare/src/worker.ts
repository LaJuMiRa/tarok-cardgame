import { DurableObject } from 'cloudflare:workers';
import { PING, PONG } from '../../server/src/protocol.js';
import { codeFromQuery, Conn, ConnInfo, EMPTY_TABLE_MS, newCode, Room, RoomSnapshot } from '../../server/src/room.js';

interface Env {
  TISCH: DurableObjectNamespace<Tisch>;
  /** nur am eigenen Rechner: dort gibt es keine Einschränkung auf die EU */
  LOCAL?: string;
  /** nur für Tests: kürzere Zeiten */
  BOT_DELAY_MS?: string;
  EMPTY_MS?: string;
}

/** Was Cloudflare pro Verbindung aufhebt, während der Tisch schläft */
interface Attachment {
  code: string;
  info: ConnInfo | null;
}

const KEY = 'tisch';

/**
 * Ein Tisch. Er schläft, solange niemand etwas tut (das kostet nichts vom Gratis-Kontingent),
 * deshalb liegt sein Stand im Speicher des Objekts und die Verbindungsdaten hängen an der Verbindung.
 */
export class Tisch extends DurableObject<Env> {
  private room: Room | null = null;
  private emptyMs = Number(this.env.EMPTY_MS ?? EMPTY_TABLE_MS);
  private wrapped = new WeakMap<WebSocket, Conn>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<RoomSnapshot>(KEY);
      if (saved) this.roomFor(saved.table.code).restore(saved);
    });
  }

  /** Ist dieser Code noch für einen neuen Tisch zu haben? */
  isFree(): boolean {
    return !this.room?.table && this.ctx.getWebSockets().length === 0;
  }

  async fetch(req: Request): Promise<Response> {
    const code = codeFromQuery(new URL(req.url).searchParams)!;
    const { 0: browser, 1: ws } = new WebSocketPair();
    this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment({ code, info: null } satisfies Attachment);
    return new Response(null, { status: 101, webSocket: browser });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (typeof raw !== 'string') return;
    const room = this.roomFor((ws.deserializeAttachment() as Attachment).code);
    const isNew = !room.table;
    room.receive(this.conn(ws), raw);
    if (isNew && room.table) await this.ctx.storage.setAlarm(Date.now() + this.emptyMs);
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    await this.gone(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.gone(ws);
  }

  /** Läuft spätestens alle 30 Minuten, auch wenn der Tisch schläft. Ist niemand mehr da, wird alles gelöscht. */
  async alarm(): Promise<void> {
    if (this.room && !this.room.isEmpty()) {
      await this.ctx.storage.setAlarm(Date.now() + this.emptyMs);
      return;
    }
    this.room?.dispose();
    this.room = null;
    await this.ctx.storage.deleteAll();
  }

  private async gone(ws: WebSocket): Promise<void> {
    if (!this.room) return;
    const conn = this.conn(ws);
    this.room.closed(conn);
    if (this.room.table && this.room.isEmpty(conn)) await this.ctx.storage.setAlarm(Date.now() + this.emptyMs);
  }

  private roomFor(code: string): Room {
    this.room ??= new Room(code, {
      conns: () => this.ctx.getWebSockets().map((ws) => this.conn(ws)),
      changed: () => {
        const snap = this.room?.snapshot();
        if (snap) void this.ctx.storage.put(KEY, snap);
      },
    }, { botDelayMs: this.env.BOT_DELAY_MS ? Number(this.env.BOT_DELAY_MS) : undefined });
    return this.room;
  }

  private conn(ws: WebSocket): Conn {
    let c = this.wrapped.get(ws);
    if (!c) {
      c = {
        get info() {
          return (ws.deserializeAttachment() as Attachment).info;
        },
        set info(info) {
          ws.serializeAttachment({ ...(ws.deserializeAttachment() as Attachment), info } satisfies Attachment);
        },
        send(msg) {
          if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
        },
      };
      this.wrapped.set(ws, c);
    }
    return c;
  }
}

export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname !== '/ws') return new Response('Tarok-Spielserver läuft.');
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Nur WebSocket', { status: 426 });

    // Die Tische laufen und speichern nur in der EU, so steht es auch in der Datenschutzerklärung
    const eu = env.LOCAL ? env.TISCH : env.TISCH.jurisdiction('eu');
    const table = (code: string) => eu.get(eu.idFromName(code));

    let code = codeFromQuery(url.searchParams);
    while (!code) {
      const candidate = newCode();
      if (await table(candidate).isFree()) code = candidate;
    }
    url.searchParams.set('tisch', code);
    return table(code).fetch(new Request(url, req));
  },
} satisfies ExportedHandler<Env>;
