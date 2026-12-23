import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { unstable_startWorker } from 'wrangler';
import { connect, serverScenarios } from '../../server/test/scenarios.js';

type Worker = Awaited<ReturnType<typeof unstable_startWorker>>;
const text = (value: string) => ({ type: 'plain_text' as const, value });
const dir = mkdtempSync(join(tmpdir(), 'tarok-'));
let worker: Worker;
let base = '';

/** Echter Cloudflare-Server am eigenen Rechner. Der Speicher bleibt über einen Neustart erhalten. */
async function start(emptyMs: number) {
  worker = await unstable_startWorker({
    config: resolve(import.meta.dirname, '../wrangler.jsonc'),
    bindings: { LOCAL: text('1'), BOT_DELAY_MS: text('1'), EMPTY_MS: text(String(emptyMs)) },
    dev: { server: { port: 0 }, inspector: false, persist: dir, logLevel: 'error', watch: false },
  });
  await worker.ready;
  base = (await worker.url).origin.replace('http', 'ws');
}

beforeAll(() => start(60_000), 60_000);
afterAll(async () => {
  await worker.dispose();
  rmSync(dir, { recursive: true, force: true });
});

serverScenarios(() => base);

describe('Tisch im Speicher', () => {
  it('überlebt einen Neustart und wird gelöscht, wenn niemand mehr da ist', async () => {
    const id = 'neustart-aaaa-0001';
    const a = connect(base, 'Laurenz', id);
    await a.ready;
    a.send({ t: 'create' });
    const { code } = await a.waitFor((t) => t.mySeat === 0);
    for (const seat of [1, 2, 3]) a.send({ t: 'bot', seat, level: 'mittel' });
    a.send({ t: 'start' });
    const before = await a.waitFor((t) => t.started && t.game!.turn === 0);

    await worker.dispose();
    await start(300);
    const again = connect(base, 'Laurenz', id, { code });
    await again.ready;
    again.send({ t: 'join', code });
    const after = await again.waitFor((t) => t.mySeat === 0);
    expect(after.game!.hand).toEqual(before.game!.hand);
    expect(after.isHost).toBe(true);

    again.ws.close();
    await new Promise((r) => setTimeout(r, 1500));
    const late = connect(base, 'Laurenz', id, { code });
    await late.ready;
    late.send({ t: 'join', code });
    await new Promise((r) => setTimeout(r, 500));
    expect(late.msgs.some((m) => m.t === 'error' && m.gone)).toBe(true);
    late.ws.close();
  }, 60_000);
});
