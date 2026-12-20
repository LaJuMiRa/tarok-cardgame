import type { Action, BotLevel, PlayerView, RuleOptions, Seat } from '@tarok/engine';

/** Nachrichten vom Browser an den Server */
export type ClientMessage =
  | { t: 'hello'; playerId: string; name: string }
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
  | { kind: 'mensch'; playerId: string; name: string; connected: boolean }
  | { kind: 'bot'; level: BotLevel; name: string }
  | { kind: 'frei' };

export interface TableView {
  code: string;
  hostId: string;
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
  | { t: 'error'; message: string };

export const EMOTES = ['Servus!', 'Guat gspüt!', 'Hoppala', 'Na geh!', 'Weiter geht’s', 'Pfiat eich'];
