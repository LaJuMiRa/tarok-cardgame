import { describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { PING, PONG, ServerMessage, TableView } from '../src/protocol.js';

/** Wie der Browser: der Tisch-Code steht in der Adresse, ohne Code entsteht ein neuer Tisch. */
export function connect(base: string, name: string, id: string, opts: { code?: string; friendId?: string } = {}) {
  const ws = new WebSocket(`${base}/ws${opts.code ? `?tisch=${opts.code}` : ''}`);
  const tables: TableView[] = [];
  const errors: string[] = [];
  const msgs: ServerMessage[] = [];
  const other: string[] = [];
  let resolveNext: ((t: TableView) => void) | null = null;
  ws.on('message', (raw) => {
    if (String(raw) === PONG) return void other.push(PONG);
    const m = JSON.parse(String(raw)) as ServerMessage;
    msgs.push(m);
    if (m.t === 'table') {
      tables.push(m.table);
      resolveNext?.(m.table);
    }
    if (m.t === 'error') errors.push(m.message);
  });
  const ready = new Promise<void>((r) => ws.on('open', () => {
    ws.send(JSON.stringify({ t: 'hello', playerId: id, name, friendId: opts.friendId }));
    r();
  }));
  const send = (msg: object) => ws.send(JSON.stringify(msg));
  const waitFor = (pred: (t: TableView) => boolean, ms = 5000) =>
    new Promise<TableView>((resolve, reject) => {
      const last = tables[tables.length - 1];
      if (last && pred(last)) return resolve(last);
      const timer = setTimeout(() => reject(new Error('Timeout; Fehler: ' + errors.join(', '))), ms);
      resolveNext = (t) => {
        if (pred(t)) {
          clearTimeout(timer);
          resolveNext = null;
          resolve(t);
        }
      };
    });
  return { ws, ready, send, waitFor, errors, tables, msgs, other };
}

const until = async (cond: () => boolean, ms = 5000) => {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error('Timeout');
    await new Promise((r) => setTimeout(r, 10));
  }
};

/** Muss auf jedem Server gleich laufen: Node (hier) und Cloudflare (apps/cloudflare). */
export function serverScenarios(base: () => string) {
describe('Server', () => {
  it('Tisch eröffnen, Freund tritt per Code bei, Bots füllen auf, ein Spiel läuft durch', async () => {
    const a = connect(base(), 'Laurenz', 'spieler-aaaa-0001');
    await a.ready;
    a.send({ t: 'create' });
    const t1 = await a.waitFor((t) => t.seats[0]?.kind === 'mensch');
    expect(t1.code).toMatch(/^[A-Z2-9]{5}$/);

    const b = connect(base(), 'Mia', 'spieler-bbbb-0002', { code: t1.code.toLowerCase() });
    await b.ready;
    b.send({ t: 'join', code: t1.code });
    await b.waitFor((t) => t.mySeat === 1);
    a.send({ t: 'bot', seat: 2, level: 'mittel' });
    a.send({ t: 'bot', seat: 3, level: 'leicht' });
    await a.waitFor((t) => t.seats.every((s) => s.kind !== 'frei'));
    // Nur der Host darf starten
    b.send({ t: 'start' });
    a.send({ t: 'start' });
    await a.waitFor((t) => t.started);

    // Beide Menschen spielen immer die erste erlaubte Aktion
    const drive = async (c: ReturnType<typeof connect>) => {
      for (;;) {
        const t = await c.waitFor((x) => {
          const g = x.game;
          return !!g && ((g.turn === x.mySeat && g.legal.length > 0) || g.phase === 'ende' || g.phase === 'neugeben');
        }, 10000);
        const g = t.game!;
        if (g.phase === 'ende' || g.phase === 'neugeben') return t;
        // Ansage: weiter, sonst erste Karte
        const action = g.legal.find((l) => l.type === 'weiter') ?? g.legal[0]!;
        c.send({ t: 'action', action });
        await c.waitFor((x) => x.game!.log.length > g.log.length || x.game!.phase !== g.phase);
      }
    };
    const [ta] = await Promise.all([drive(a), drive(b)]);
    if (ta.game!.phase === 'ende') {
      expect(ta.game!.result!.deltas.reduce((x, y) => x + y, 0)).toBe(0);
      a.send({ t: 'next' });
      b.send({ t: 'next' });
      const t2 = await a.waitFor((t) => t.gameNumber === 1);
      expect(t2.history).toHaveLength(1);
      expect(t2.scores).toEqual(ta.game!.result!.deltas);
    }
    expect(b.errors).toContain('Nur wer den Tisch eröffnet hat, darf das');
    a.ws.close();
    b.ws.close();
  }, 30000);
});

describe('Geheimnisse', () => {
  it('verrät weder die playerId des Gastgebers noch die der anderen, nur die Freundes-Kennung', async () => {
    const a = connect(base(), 'Laurenz', 'geheim-aaaa-0001', { friendId: 'freund-aaaa-0001' });
    await a.ready;
    a.send({ t: 'create' });
    const t1 = await a.waitFor((t) => t.seats[0]?.kind === 'mensch');
    const b = connect(base(), 'Mia', 'geheim-bbbb-0002', { code: t1.code, friendId: 'freund-bbbb-0002' });
    await b.ready;
    b.send({ t: 'join', code: t1.code });
    const tb = await b.waitFor((t) => t.mySeat === 1);
    const raw = JSON.stringify(tb);
    expect(raw).not.toContain('geheim-aaaa-0001');
    expect(tb.isHost).toBe(false);
    expect((await a.waitFor((t) => t.seats[1]?.kind === 'mensch')).isHost).toBe(true);
    expect(tb.seats[0]).toMatchObject({ kind: 'mensch', playerId: '', friendId: 'freund-aaaa-0001' });
    a.ws.close();
    b.ws.close();
  });
});

describe('Verbindung', () => {
  it('bringt nach einem Abbruch auf den alten Platz zurück', async () => {
    const a = connect(base(), 'Laurenz', 'wieder-aaaa-0001');
    await a.ready;
    a.send({ t: 'create' });
    const { code } = await a.waitFor((t) => t.mySeat === 0);
    const b = connect(base(), 'Mia', 'wieder-bbbb-0002', { code });
    await b.ready;
    b.send({ t: 'join', code });
    await b.waitFor((t) => t.mySeat === 1);
    b.ws.terminate();
    await a.waitFor((t) => t.seats[1]?.kind === 'mensch' && !t.seats[1].connected);
    const b2 = connect(base(), 'Mia', 'wieder-bbbb-0002', { code });
    await b2.ready;
    b2.send({ t: 'join', code });
    expect((await b2.waitFor((t) => t.mySeat !== null)).mySeat).toBe(1);
    await a.waitFor((t) => t.seats[1]?.kind === 'mensch' && t.seats[1].connected);
    b2.send({ t: 'leave' });
    await until(() => b2.msgs.some((m) => m.t === 'left'));
    await a.waitFor((t) => t.seats[1]?.kind === 'frei');
    a.ws.close();
    b2.ws.close();
  });

  it('meldet einen unbekannten Tisch und beantwortet Lebenszeichen', async () => {
    const a = connect(base(), 'Laurenz', 'niemand-aaaa-0001', { code: 'ZZZZZ' });
    await a.ready;
    a.send({ t: 'join', code: 'ZZZZZ' });
    await until(() => a.msgs.some((m) => m.t === 'error' && m.gone === true));
    a.ws.send(PING);
    await until(() => a.other.includes(PONG));
    a.ws.close();
  });
});
}
