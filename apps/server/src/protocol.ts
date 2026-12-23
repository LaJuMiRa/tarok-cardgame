import type { Action, BotLevel, PlayerView, RuleOptions, Seat } from '@tarok/engine';

/** Aussehen des Avatars: Farbe und optional ein kleines Foto (JPEG als data:-URL). */
export interface Look {
  bg: string;
  fg: string;
  photo?: string;
}

/** Nachrichten vom Browser an den Server */
export type ClientMessage =
  | { t: 'hello'; playerId: string; name: string; look?: Look; friendId?: string }
  | { t: 'create'; rules?: Partial<RuleOptions> }
  | { t: 'join'; code: string }
  | { t: 'sit'; seat: Seat }
  | { t: 'bot'; seat: Seat; level: BotLevel | null }
  | { t: 'rules'; rules: Partial<RuleOptions> }
  | { t: 'start' }
  | { t: 'action'; action: Action }
  | { t: 'next' }
  | { t: 'emote'; text: string }
  | { t: 'leave' };

export type SeatInfo =
  | {
      kind: 'mensch';
      /** geheim: nur der eigene Sitz bekommt ihn zu sehen, bei allen anderen leer */
      playerId: string;
      name: string;
      connected: boolean;
      look?: Look;
      /** öffentliche Kennung für die Freundesliste, unabhängig von der playerId */
      friendId?: string;
    }
  | { kind: 'bot'; level: BotLevel; name: string }
  | { kind: 'frei' };

export interface TableView {
  code: string;
  /** ob man selbst den Tisch eröffnet hat (die playerId des Gastgebers bleibt geheim) */
  isHost: boolean;
  rules: RuleOptions;
  seats: SeatInfo[];
  /** eigener Sitz, null = Zuschauer/noch nicht gesetzt */
  mySeat: Seat | null;
  started: boolean;
  gameNumber: number;
  scores: number[];
  history: { dealer: Seat; deltas: number[]; contract: string; declarer: Seat; partner: Seat | null; gameWon: boolean }[];
  doubleGamesLeft: number;
  game: PlayerView | null;
  /** Sitze, die nach Spielende "weiter" gedrückt haben */
  ready: Seat[];
}

/** Nachrichten vom Server an den Browser */
export type ServerMessage =
  | { t: 'welcome'; playerId: string }
  | { t: 'table'; table: TableView }
  | { t: 'left' }
  | { t: 'emote'; seat: Seat; text: string }
  /** gone: den Tisch gibt es nicht (mehr), neu verbinden hilft nicht */
  | { t: 'error'; message: string; gone?: true };

/** Lebenszeichen als blanker Text, damit Cloudflare antworten kann, ohne den Tisch zu wecken */
export const PING = 'ping';
export const PONG = 'pong';

export const EMOTES = ['Hallo!', 'Gut gespielt!', 'Hoppla!', 'Ach komm!', 'Weiter geht es!', 'Auf Wiedersehen!'];
