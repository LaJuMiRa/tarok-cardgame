import { ClientMessage, Look, ServerMessage } from './protocol.js';
import { Table, TableSnapshot } from './table.js';

/** Wer an einer Verbindung hängt. Bewusst klein und ohne Bild: Cloudflare hebt das für schlafende Verbindungen auf. */
export interface ConnInfo {
  playerId: string;
  name: string;
  friendId?: string;
  atTable: boolean;
}

/** Eine WebSocket-Verbindung, egal ob Node oder Cloudflare. */
export interface Conn {
  info: ConnInfo | null;
  send(msg: ServerMessage): void;
}

export interface RoomHost {
  /** alle offenen Verbindungen dieses Tisches */
  conns(): Iterable<Conn>;
  /** nach jeder Änderung am Tisch, z. B. zum Sichern */
  changed?(): void;
}

export interface RoomSnapshot {
  table: TableSnapshot;
  looks: [string, Look][];
}

// Ohne 0/O und 1/I/L, damit man Codes gut vorlesen kann
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function newCode(): string {
  return Array.from({ length: 5 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('');
}

/** Tisch-Code aus der Adresse /ws?tisch=ABCDE, null = neuer Tisch oder ungültig */
export function codeFromQuery(params: { get(key: string): string | null }): string | null {
  const code = (params.get('tisch') ?? '').toUpperCase();
  return /^[A-Z0-9]{4,8}$/.test(code) ? code : null;
}

/** Leere Tische nach 30 Minuten löschen */
export const EMPTY_TABLE_MS = 30 * 60 * 1000;

const HEX = /^#[0-9a-fA-F]{6}$/;
const ID = /^[a-zA-Z0-9-]{8,64}$/;

/** Nur Farben und ein kleines JPEG durchlassen, alles andere verwerfen. */
export function cleanLook(l: unknown): Look | undefined {
  if (!l || typeof l !== 'object') return undefined;
  const { bg, fg, photo } = l as Record<string, unknown>;
  if (typeof bg !== 'string' || typeof fg !== 'string' || !HEX.test(bg) || !HEX.test(fg)) return undefined;
  const okPhoto = typeof photo === 'string' && photo.length <= 60_000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo);
  return okPhoto ? { bg, fg, photo } : { bg, fg };
}

/** Ein Tisch mit seinen Verbindungen. Läuft gleich im Node-Server und bei Cloudflare. */
export class Room {
  table: Table | null = null;
  /** Bilder der Spieler am Tisch, nach playerId */
  private looks = new Map<string, Look>();

  constructor(readonly code: string, private host: RoomHost, private opts: { botDelayMs?: number } = {}) {}

  snapshot(): RoomSnapshot | null {
    return this.table && { table: this.table.snapshot(), looks: [...this.looks] };
  }

  /** Gespeicherten Tisch wieder aufnehmen und wartende Bots weiterspielen lassen. */
  restore(s: RoomSnapshot): void {
    this.looks = new Map(s.looks);
    this.table = Table.restore(s.table, { changed: this.broadcast });
    this.table.syncConnected(new Set(this.present()));
    this.table.resume();
  }

  /** Sitzt gerade jemand mit offener Verbindung am Tisch? */
  isEmpty(except?: Conn): boolean {
    return this.present(except).length === 0;
  }

  dispose(): void {
    this.table?.dispose();
    this.table = null;
    this.looks.clear();
  }

  receive(c: Conn, raw: string): void {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw);
    } catch {
      return c.send({ t: 'error', message: 'Ungültige Nachricht' });
    }
    try {
      this.handle(c, msg);
    } catch (e) {
      c.send({ t: 'error', message: e instanceof Error ? e.message : 'Fehler' });
    }
  }

  /** Verbindung ist weg (die Verbindung selbst kann in host.conns() noch vorkommen). */
  closed(c: Conn): void {
    const info = c.info;
    if (!info?.atTable || !this.table) return;
    if (!this.present(c).includes(info.playerId)) this.table.disconnect(info.playerId);
  }

  private present(except?: Conn): string[] {
    return [...this.host.conns()].flatMap((c) => (c !== except && c.info?.atTable ? [c.info.playerId] : []));
  }

  private broadcast = (table: Table): void => {
    for (const c of this.host.conns()) {
      if (c.info?.atTable) c.send({ t: 'table', table: table.view(c.info.playerId) });
    }
    this.host.changed?.();
  };

  private handle(c: Conn, msg: ClientMessage): void {
    if (msg.t === 'hello') return this.hello(c, msg);
    const info = c.info;
    if (!info) throw new Error('Erst anmelden');
    const pid = info.playerId;
    const look = this.looks.get(pid);

    if (msg.t === 'create') {
      if (this.table) throw new Error('Diesen Tisch gibt es schon');
      this.table = new Table(this.code, pid, { changed: this.broadcast }, { rules: msg.rules, botDelayMs: this.opts.botDelayMs });
    }
    const table = this.table;
    if (msg.t === 'create' || msg.t === 'join') {
      if (!table) return c.send({ t: 'error', message: 'Diesen Tisch gibt es nicht (mehr)', gone: true });
      c.info = { ...info, atTable: true };
      return table.join(pid, info.name, look, info.friendId);
    }

    if (!table || !info.atTable) throw new Error('Du bist an keinem Tisch');
    switch (msg.t) {
      case 'sit':
        return table.sit(pid, info.name, msg.seat, look, info.friendId);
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
        for (const o of this.host.conns()) if (o.info?.atTable) o.send({ t: 'emote', seat, text });
        return;
      }
      case 'leave':
        c.info = { ...info, atTable: false };
        this.looks.delete(pid);
        table.leave(pid);
        c.send({ t: 'left' });
        return;
    }
  }

  private hello(c: Conn, msg: Extract<ClientMessage, { t: 'hello' }>): void {
    const name = String(msg.name ?? '').trim().slice(0, 20);
    if (!name) throw new Error('Bitte einen Namen eingeben');
    const playerId = ID.test(msg.playerId) ? msg.playerId : crypto.randomUUID();
    const friendId = typeof msg.friendId === 'string' && ID.test(msg.friendId) && msg.friendId !== playerId ? msg.friendId : undefined;
    const look = cleanLook(msg.look);
    if (look) this.looks.set(playerId, look);
    else this.looks.delete(playerId);
    c.info = { playerId, name, friendId, atTable: c.info?.playerId === playerId && c.info.atTable };
    c.send({ t: 'welcome', playerId });
    // Profil geändert, während man am Tisch sitzt
    if (c.info.atTable && this.table && this.table.seatOf(playerId) !== null) this.table.join(playerId, name, look, friendId);
  }
}
