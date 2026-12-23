import { useSyncExternalStore } from 'react';
import { ClientMessage, PING, PONG, ServerMessage, TableView } from '../../server/src/protocol';
import type { Seat } from '@tarok/engine';
import { friendId, getProfile } from './profile';

export interface Emote {
  seat: Seat;
  text: string;
  at: number;
}

export interface NetState {
  connected: boolean;
  welcomed: boolean;
  table: TableView | null;
  error: string | null;
  emotes: Emote[];
}

const ID_KEY = 'tarok.playerId';

function playerId(): string {
  let id = localStorage.getItem(ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(ID_KEY, id);
  }
  return id;
}

let state: NetState = { connected: false, welcomed: false, table: null, error: null, emotes: [] };
const listeners = new Set<() => void>();
let ws: WebSocket | null = null;
/** Tisch, zu dem die Verbindung gehört; null, solange ein neuer Tisch entsteht */
let code: string | null = null;
let queue: ClientMessage[] = [];
let retry = 0;
let retryTimer: ReturnType<typeof setTimeout> | undefined;

/** Online liegt der Spielserver woanders als die Seite, sonst auf derselben Adresse. */
const SERVER = (import.meta.env.VITE_SPIELSERVER as string | undefined)?.replace(/\/+$/, '').replace(/^http/, 'ws')
  ?? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;

const PING_MS = 30_000;
const PONG_MS = 10_000;

function set(patch: Partial<NetState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function hello(): ClientMessage {
  const { name, look } = getProfile();
  return { t: 'hello', playerId: playerId(), name, look, friendId: friendId() };
}

/** Jeder Tisch hat seine eigene Verbindung, der Code steht deshalb schon in der Adresse. */
function open() {
  clearTimeout(retryTimer);
  const sock = new WebSocket(`${SERVER}/ws${code ? `?tisch=${code}` : ''}`);
  ws = sock;
  let pingTimer: ReturnType<typeof setTimeout> | undefined;

  // Am Handy reißen Verbindungen oft lautlos ab. Kommt keine Antwort, neu verbinden.
  const ping = () => {
    pingTimer = setTimeout(() => {
      sock.send(PING);
      pingTimer = setTimeout(lost, PONG_MS);
    }, PING_MS);
  };
  const lost = () => {
    clearTimeout(pingTimer);
    sock.close();
    if (ws !== sock) return;
    ws = null;
    set({ connected: false, welcomed: false });
    retry = Math.min(retry + 1, 6);
    retryTimer = setTimeout(open, 300 * 2 ** retry);
  };

  sock.onopen = () => {
    if (ws !== sock) return;
    set({ connected: true });
    ping();
    raw(hello());
  };
  sock.onclose = lost;
  sock.onmessage = (ev) => {
    if (ws !== sock) return;
    if (ev.data === PONG) {
      clearTimeout(pingTimer);
      return ping();
    }
    const msg = JSON.parse(ev.data) as ServerMessage;
    switch (msg.t) {
      case 'welcome':
        // Schon verbunden heißt: nur das Profil wurde geändert
        if (state.welcomed) break;
        retry = 0;
        set({ welcomed: true });
        if (code) raw({ t: 'join', code });
        queue.forEach(raw);
        queue = [];
        break;
      case 'table':
        code = msg.table.code;
        set({ table: msg.table, error: null });
        if (location.pathname !== `/t/${code}`) history.replaceState(null, '', `/t/${code}`);
        break;
      case 'left':
        close();
        set({ table: null });
        history.replaceState(null, '', '/');
        break;
      case 'emote':
        set({ emotes: [...state.emotes.filter((e) => Date.now() - e.at < 4000), { ...msg, at: Date.now() }] });
        break;
      case 'error':
        if (msg.gone) {
          close();
          history.replaceState(null, '', '/');
          set({ table: null });
        }
        set({ error: msg.message });
        break;
    }
  };
}

/** Verbindung bewusst beenden, ohne neu zu verbinden. */
function close() {
  clearTimeout(retryTimer);
  const old = ws;
  ws = null;
  code = null;
  queue = [];
  retry = 0;
  old?.close();
  set({ connected: false, welcomed: false });
}

// Zurück aus dem Hintergrund: nicht auf den nächsten Versuch warten
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !ws && retry > 0) open();
});

function raw(msg: ClientMessage) {
  ws?.send(JSON.stringify(msg));
}

/** Mit dem Profil am Gerät zu einem Tisch verbinden, ohne Code zu einem neuen. */
export function login(joinCode?: string) {
  close();
  code = joinCode ?? null;
  set({ error: null });
  open();
}

export function send(msg: ClientMessage) {
  set({ error: null });
  if (state.welcomed) raw(msg);
  else queue.push(msg);
}

export function clearError() {
  set({ error: null });
}

export function useNet(): NetState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}
