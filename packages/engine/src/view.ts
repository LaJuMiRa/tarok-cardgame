import { CardId } from './cards.js';
import { Action, Announcement, CompletedTrick, GameState, legalActions, LogEntry, Party, partyOf, Phase } from './game.js';
import { GameResult, scoreGame } from './scoring.js';
import { Contract, PlayedCard, Seat } from './tricks.js';

/**
 * Was ein Sitz sehen darf. Fremde Karten und die Identität des Gerufenen
 * bleiben verborgen, bis sie sich zeigen.
 */
export interface PlayerView {
  seat: Seat;
  phase: Phase;
  dealer: Seat;
  vorhand: Seat;
  turn: Seat;
  multiplier: number;
  hand: CardId[];
  handSizes: number[];
  contract: Contract;
  declarer: Seat;
  called: CardId | null;
  /** bekannt, wenn man selbst der Gerufene ist oder er sich gezeigt hat */
  partner: Seat | null;
  /** eigene Partei, falls bekannt */
  myParty: Party | null;
  announcements: Announcement[];
  kontra: Record<string, number>;
  currentTrick: PlayedCard[];
  tricks: CompletedTrick[];
  log: LogEntry[];
  legal: Action[];
  /** erst nach Spielende */
  result: GameResult | null;
  initialHands: CardId[][] | null;
  redealReason: string | null;
  /** hebt ab oder klopft */
  abheber: Seat;
  klopfer: Seat | null;
  /** nach dem Klopfen: wer welchen der vier Stapel genommen hat */
  stapelBy: (Seat | null)[];
}

export function viewFor(g: GameState, seat: Seat): PlayerView {
  const over = g.phase === 'ende';
  const knowsPartner = over || g.partnerRevealed || seat === g.partner || g.contract !== 'normal';
  const partner = g.contract === 'normal' && knowsPartner ? g.partner : null;
  // Jeder kennt die eigene Partei: wer den gerufenen Tarock hält, weiß es.
  const myParty: Party | null = g.phase === 'rufen' || g.phase === 'neugeben' || g.phase === 'abheben' || g.phase === 'stapel' ? null : partyOf(g, seat);
  return {
    seat,
    phase: g.phase,
    dealer: g.dealer,
    vorhand: g.vorhand,
    turn: g.turn,
    multiplier: g.multiplier,
    hand: [...g.hands[seat]!],
    handSizes: g.hands.map((h) => h.length),
    contract: g.contract,
    declarer: g.declarer,
    called: g.contract === 'normal' ? g.called : null,
    partner,
    myParty,
    announcements: g.announcements,
    kontra: g.kontra,
    currentTrick: g.currentTrick,
    tricks: g.tricks,
    log: g.log,
    legal: legalActions(g, seat),
    result: over ? scoreGame(g) : null,
    initialHands: over ? g.initialHands : null,
    redealReason: g.redealReason,
    abheber: g.abheber,
    klopfer: g.klopfer,
    stapelBy: g.stapelBy,
  };
}
