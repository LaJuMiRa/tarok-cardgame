import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cleanLook } from '../src/room.js';
import { startServer } from '../src/server.js';
import { serverScenarios } from './scenarios.js';

const PORT = 18787;
let srv: ReturnType<typeof startServer>;

beforeAll(() => {
  srv = startServer({ port: PORT, botDelayMs: 1 });
});
afterAll(() => srv.close());

serverScenarios(() => `ws://localhost:${PORT}`);

describe('Statische Dateien', () => {
  it('kaputte Adressen beenden den Server nicht', async () => {
    expect((await fetch(`http://localhost:${PORT}/%E0%A4%A`)).status).toBeGreaterThanOrEqual(400);
    expect((await fetch(`http://localhost:${PORT}/`)).status).toBe(404);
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
