import { useSyncExternalStore } from 'react';
import type { PlayerView } from '@tarok/engine';
import type { Look, SeatInfo, TableView } from '../../server/src/protocol';

/**
 * Profil und Statistik liegen nur im Browser (Local Storage), es gibt keine Konten.
 * Löscht jemand die Browserdaten, ist das Profil weg.
 */
export interface Profile {
  name: string;
  look: Look;
}

interface Count {
  n: number;
  w: number;
}

export interface Stats {
  /** Tische, an denen man mindestens ein Spiel fertig gespielt hat */
  partien: number;
  spiele: number;
  gewonnen: number;
  punkte: number;
  contracts: { normal: Count; farbler: Count; schwarzer: Count };
  pagat: Count;
  /** zuletzt gezählte Spiele, damit keines doppelt zählt */
  seen: string[];
  lastTable: string | null;
}

/** Farben wie im Entwurf: Hintergrund, Schrift, Name */
export const COLORS: [string, string, string][] = [
  ['#111111', '#fafaf7', 'Schwarz'], ['#dde9e1', '#1f4d36', 'Salbei'], ['#f1e5cc', '#5c4310', 'Sand'], ['#d9e3ee', '#1e3f63', 'Nebel'],
  ['#b3261e', '#ffffff', 'Rot'], ['#d9692b', '#ffffff', 'Orange'], ['#e6b422', '#3a2a00', 'Senf'], ['#3e8a63', '#ffffff', 'Grün'],
  ['#2f7f86', '#ffffff', 'Petrol'], ['#3f6ea6', '#ffffff', 'Blau'], ['#6a4fa3', '#ffffff', 'Violett'],
];

/** Gut lesbare Schriftfarbe zu einer frei gewählten Farbe */
export function textOn(bg: string): string {
  const n = parseInt(bg.slice(1), 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? '#111111' : '#ffffff';
}

/** Gemerkte Mitspieler, nur auf diesem Gerät */
export interface Friend {
  id: string;
  name: string;
  look?: Look;
  since: number;
  /** gemeinsam fertig gespielte Spiele, seit man sich gemerkt hat */
  spiele: number;
}

/** Code des Übungstisches im Tutorial: zählt nicht in die Statistik */
export const TUTORIAL_CODE = 'UEBEN';

const PROFILE_KEY = 'tarok.profile';
const FRIENDS_KEY = 'tarok.friends';
const FRIEND_ID_KEY = 'tarok.friendId';
const SETTINGS_KEY = 'tarok.settings';
const MATCHES_KEY = 'tarok.partien';

export type Flaeche = 'weiss' | 'marmor' | 'kork' | 'holz' | 'nuss' | 'muster' | 'filz' | 'blau' | 'wein';
export const FLAECHEN: [Flaeche, string][] = [
  ['weiss', 'Weiß'], ['marmor', 'Marmor'], ['kork', 'Kork'],
  ['holz', 'Holz'], ['nuss', 'Nuss'], ['muster', 'Muster'],
  ['filz', 'Grün'], ['blau', 'Blau'], ['wein', 'Weinrot'],
];
/** Auf diesen Flächen ist die Schrift weiß */
export const DUNKEL: ReadonlySet<Flaeche> = new Set(['holz', 'nuss', 'muster', 'filz', 'blau', 'wein']);

export interface Settings {
  flaeche: Flaeche;
  /** Handkarten ganz zeigen statt unten abgeschnitten */
  ganz: boolean;
}

/** Eine gespielte Partie, wie sie in der Liste "Partien" steht */
export interface MatchRecord {
  code: string;
  startedAt: number;
  lastAt: number;
  spiele: number;
  /** Namen am Tisch, eigener Sitz als "Du" */
  names: string[];
  scores: number[];
  mySeat: number;
}
const STATS_KEY = 'tarok.stats';

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function emptyStats(): Stats {
  const c = () => ({ n: 0, w: 0 });
  return { partien: 0, spiele: 0, gewonnen: 0, punkte: 0, contracts: { normal: c(), farbler: c(), schwarzer: c() }, pagat: c(), seen: [], lastTable: null };
}

let profile: Profile = read<Profile>(PROFILE_KEY) ?? {
  // früher wurde nur der Name gespeichert
  name: localStorage.getItem('tarok.name') ?? '',
  look: { bg: COLORS[0]![0], fg: COLORS[0]![1] },
};
let stats: Stats = { ...emptyStats(), ...(read<Stats>(STATS_KEY) ?? {}) };
let friends: Friend[] = read<Friend[]>(FRIENDS_KEY) ?? [];
const DEFAULT_SETTINGS: Settings = { flaeche: 'weiss', ganz: false };
let settings: Settings = { ...DEFAULT_SETTINGS, ...(read<Settings>(SETTINGS_KEY) ?? {}) };
// Leinen wurde durch Marmor ersetzt; unbekannte Flächen fallen auf Weiß zurück
if (!FLAECHEN.some(([k]) => k === settings.flaeche)) {
  settings = { ...settings, flaeche: (settings.flaeche as string) === 'leinen' ? 'marmor' : DEFAULT_SETTINGS.flaeche };
}
let matches: MatchRecord[] = read<MatchRecord[]>(MATCHES_KEY) ?? [];

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, () => settings);
}

export function saveSettings(patch: Partial<Settings>): void {
  settings = { ...settings, ...patch };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  notify();
}

export function useMatches(): MatchRecord[] {
  return useSyncExternalStore(subscribe, () => matches);
}

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Öffentliche Kennung für Freundeslisten anderer; getrennt von der geheimen playerId. */
export function friendId(): string {
  let id = localStorage.getItem(FRIEND_ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(FRIEND_ID_KEY, id);
  }
  return id;
}

/** Alles löschen, was das Spiel auf diesem Gerät gespeichert hat. */
export function deleteAllData(): void {
  for (const k of [PROFILE_KEY, STATS_KEY, FRIENDS_KEY, FRIEND_ID_KEY, SETTINGS_KEY, MATCHES_KEY, 'tarok.playerId', 'tarok.name']) localStorage.removeItem(k);
  profile = { name: '', look: { bg: COLORS[0]![0], fg: COLORS[0]![1] } };
  stats = emptyStats();
  friends = [];
  settings = DEFAULT_SETTINGS;
  matches = [];
  notify();
}

export function getProfile(): Profile {
  return profile;
}

export function saveProfile(p: Profile): void {
  profile = { name: p.name.trim().slice(0, 20), look: p.look };
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  notify();
}

export function useProfile(): Profile {
  return useSyncExternalStore(subscribe, () => profile);
}

export function useStats(): Stats {
  return useSyncExternalStore(subscribe, () => stats);
}

export function useFriends(): Friend[] {
  return useSyncExternalStore(subscribe, () => friends);
}

function saveFriends(next: Friend[]): void {
  friends = next;
  localStorage.setItem(FRIENDS_KEY, JSON.stringify(friends));
  notify();
}

export function addFriend(s: Extract<SeatInfo, { kind: 'mensch' }>): void {
  if (!s.friendId || friends.some((f) => f.id === s.friendId)) return;
  saveFriends([...friends, { id: s.friendId, name: s.name, look: s.look, since: Date.now(), spiele: 0 }]);
}

export function removeFriend(id: string): void {
  saveFriends(friends.filter((f) => f.id !== id));
}

/** Ein fertiges Spiel in die eigene Statistik übernehmen (jedes Spiel nur einmal). */
export function recordGame(table: TableView, g: PlayerView): void {
  const r = g.result;
  if (!r || g.myParty === null || table.code === TUTORIAL_CODE) return;
  const key = `${table.code}-${table.gameNumber}`;
  if (stats.seen.includes(key)) return;
  const s: Stats = structuredClone(stats);
  s.seen = [...s.seen, key].slice(-200);
  if (s.lastTable !== table.code) {
    s.partien += 1;
    s.lastTable = table.code;
  }
  const won = (g.myParty === 'spieler') === r.gameWon;
  s.spiele += 1;
  if (won) s.gewonnen += 1;
  s.punkte += r.deltas[g.seat] ?? 0;
  const c = s.contracts[r.contract];
  c.n += 1;
  if (won) c.w += 1;
  if (g.announcements.some((a) => a.kind === 'pagat' && a.by === g.seat)) {
    s.pagat.n += 1;
    if (r.postings.some((p) => p.id === 'pagat' && p.winner === g.myParty)) s.pagat.w += 1;
  }
  stats = s;
  localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  // Partie in der Liste nachführen (Punktestand nach diesem Spiel)
  const scores = table.scores.map((x, i) => x + (r.deltas[i] ?? 0));
  const names = table.seats.map((x, i) => (i === g.seat ? 'Du' : x.kind === 'frei' ? 'Frei' : x.name));
  const prev = matches.find((m) => m.code === table.code && Date.now() - m.lastAt < 12 * 3600_000);
  const rec: MatchRecord = prev
    ? { ...prev, lastAt: Date.now(), spiele: prev.spiele + 1, names, scores }
    : { code: table.code, startedAt: Date.now(), lastAt: Date.now(), spiele: 1, names, scores, mySeat: g.seat };
  matches = [rec, ...matches.filter((m) => m !== prev)].slice(0, 50);
  localStorage.setItem(MATCHES_KEY, JSON.stringify(matches));
  // Freunde am Tisch: Name und Bild aktuell halten, gemeinsame Spiele zählen
  const atTable = new Map(table.seats.flatMap((x) => (x.kind === 'mensch' && x.friendId ? [[x.friendId, x] as const] : [])));
  if (friends.some((f) => atTable.has(f.id))) {
    friends = friends.map((f) => {
      const x = atTable.get(f.id);
      return x ? { ...f, name: x.name, look: x.look, spiele: f.spiele + 1 } : f;
    });
    localStorage.setItem(FRIENDS_KEY, JSON.stringify(friends));
  }
  notify();
}

/** Foto quadratisch zuschneiden und auf 160 px als JPEG verkleinern. */
export async function photoFromFile(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 160, 160);
  bmp.close();
  return canvas.toDataURL('image/jpeg', 0.82);
}
