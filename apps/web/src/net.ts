import { useSyncExternalStore } from 'react';
import type { ClientMessage, ServerMessage, TableView } from '../../server/src/protocol';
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
let name = '';
let pendingJoin: string | null = null;
let queue: ClientMessage[] = [];
let retry = 0;

function set(patch: Partial<NetState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function open() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}/ws`);
  ws.onopen = () => {
    retry = 0;
    set({ connected: true });
    raw({ t: 'hello', playerId: playerId(), name, look: getProfile().look, friendId: friendId() });
  };
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data) as ServerMessage;
    switch (msg.t) {
      case 'welcome':
        set({ welcomed: true });
        // Nach einem Verbindungsabbruch wieder an den Tisch
        const code = pendingJoin ?? state.table?.code;
        if (code) raw({ t: 'join', code });
        queue.forEach(raw);
        queue = [];
        break;
      case 'table':
        pendingJoin = null;
        set({ table: msg.table, error: null });
        if (location.pathname !== `/t/${msg.table.code}`) history.replaceState(null, '', `/t/${msg.table.code}`);
        break;
      case 'left':
        set({ table: null });
        history.replaceState(null, '', '/');
        break;
      case 'emote':
        set({ emotes: [...state.emotes.filter((e) => Date.now() - e.at < 4000), { ...msg, at: Date.now() }] });
        break;
      case 'error':
        pendingJoin = null;
        set({ error: msg.message });
        break;
    }
  };
  ws.onclose = () => {
    set({ connected: false, welcomed: false });
    retry = Math.min(retry + 1, 6);
    setTimeout(open, 300 * 2 ** retry);
  };
}

function raw(msg: ClientMessage) {
  ws?.send(JSON.stringify(msg));
}

/** Anmelden mit dem Profil am Gerät; öffnet die Verbindung beim ersten Mal. */
export function login(joinCode?: string) {
  name = getProfile().name;
  if (joinCode) pendingJoin = joinCode;
  if (!ws) open();
  else if (state.welcomed) {
    raw({ t: 'hello', playerId: playerId(), name, look: getProfile().look, friendId: friendId() });
  }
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
