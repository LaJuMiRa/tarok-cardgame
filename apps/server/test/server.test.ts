import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { ServerMessage, TableView } from '../src/protocol.js';
import { cleanLook, startServer } from '../src/server.js';

const PORT = 18787;
let srv: ReturnType<typeof startServer>;

beforeAll(() => {
  srv = startServer({ port: PORT, botDelayMs: 1 });
});
afterAll(() => srv.close());

function connect(name: string, id: string, friendId?: string) {
  const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
  const tables: TableView[] = [];
  const errors: string[] = [];
  let resolveNext: ((t: TableView) => void) | null = null;
  ws.on('message', (raw) => {
    const m = JSON.parse(String(raw)) as ServerMessage;
    if (m.t === 'table') {
      tables.push(m.table);
      resolveNext?.(m.table);
    }
    if (m.t === 'error') errors.push(m.message);
  });
  const ready = new Promise<void>((r) => ws.on('open', () => {
    ws.send(JSON.stringify({ t: 'hello', playerId: id, name, friendId }));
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
  return { ws, ready, send, waitFor, errors, tables };
}

describe('Server', () => {
  it('Tisch eröffnen, Freund tritt per Code bei, Bots füllen auf, ein Spiel läuft durch', async () => {
    const a = connect('Laurenz', 'spieler-aaaa-0001');
    const b = connect('Mia', 'spieler-bbbb-0002');
    await Promise.all([a.ready, b.ready]);
    a.send({ t: 'create' });
    const t1 = await a.waitFor((t) => t.seats[0]?.kind === 'mensch');
    expect(t1.code).toMatch(/^[A-Z2-9]{5}$/);

    b.send({ t: 'join', code: t1.code.toLowerCase() });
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
    const a = connect('Laurenz', 'geheim-aaaa-0001', 'freund-aaaa-0001');
    const b = connect('Mia', 'geheim-bbbb-0002', 'freund-bbbb-0002');
    await Promise.all([a.ready, b.ready]);
    a.send({ t: 'create' });
    const t1 = await a.waitFor((t) => t.seats[0]?.kind === 'mensch');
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

describe('Profilbild', () => {
  it('lässt nur Farben und kleine JPEGs durch', () => {
    expect(cleanLook({ bg: '#3f6ea6', fg: '#ffffff' })).toEqual({ bg: '#3f6ea6', fg: '#ffffff' });
    expect(cleanLook({ bg: 'red', fg: '#fff' })).toBeUndefined();
    expect(cleanLook({ bg: '#111111', fg: '#ffffff', photo: 'data:image/jpeg;base64,QUJD' })).toEqual({ bg: '#111111', fg: '#ffffff', photo: 'data:image/jpeg;base64,QUJD' });
    expect(cleanLook({ bg: '#111111', fg: '#ffffff', photo: 'javascript:alert(1)' })).toEqual({ bg: '#111111', fg: '#ffffff' });
    expect(cleanLook({ bg: '#111111', fg: '#ffffff', photo: 'data:image/jpeg;base64,' + 'A'.repeat(70000) })).toEqual({ bg: '#111111', fg: '#ffffff' });
  });
});
