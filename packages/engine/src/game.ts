import { CardId, DECK, isTarock, PAGAT, sortHand, TRULL } from './cards.js';
import { createRng, shuffle } from './rng.js';
import { RuleOptions, DEFAULT_RULES } from './rules.js';
import { Contract, legalCards, PlayedCard, Seat, trickWinner } from './tricks.js';

export type Party = 'spieler' | 'gegner';
export type PremiumKind = 'absolut' | 'pagat' | 'valat';

/** Phasen eines Spiels. */
export type Phase =
  | 'rufen' // Vorhand ruft oder sagt ein Solo an
  | 'ansage' // Ansagerunde: Prämien, Kontra, Überbieten
  | 'spiel' // 10 Stiche
  | 'ende' // fertig, Abrechnung siehe scoring
  | 'neugeben'; // zusammengeworfen, derselbe Geber gibt neu

export type Action =
  | { type: 'rufen' }
  | { type: 'solo'; spiel: 'farbler' | 'schwarzer' }
  | { type: 'praemie'; praemie: PremiumKind }
  | { type: 'kontra'; ziel: string }
  | { type: 'weiter' }
  | { type: 'karte'; karte: CardId };

export interface Announcement {
  /** z. B. "absolut:spieler", "pagat", "valat:gegner" */
  id: string;
  kind: PremiumKind;
  party: Party;
  by: Seat;
}

export interface LogEntry {
  seat: Seat;
  action: Action;
  /** Kontrastufe nach einer Kontra-Aktion */
  level?: number;
  /** beim Rufen: welcher Tarock gerufen wurde */
  called?: CardId;
}

export interface CompletedTrick {
  leader: Seat;
  cards: PlayedCard[];
  winner: Seat;
}

export interface GameState {
  rules: RuleOptions;
  dealer: Seat;
  vorhand: Seat;
  /** Faktor dieses Spiels (2 in der Doppelrunde nach einem Mondfang). */
  multiplier: number;
  initialHands: CardId[][];
  hands: CardId[][];
  phase: Phase;
  turn: Seat;
  contract: Contract;
  /** Rufer bzw. Solist */
  declarer: Seat;
  /** gerufener Tarock im Normalspiel */
  called: CardId | null;
  /** Besitzer des gerufenen Tarocks (nur der Server kennt ihn von Anfang an) */
  partner: Seat | null;
  /** Vorhand musste ein Solo spielen, weil sie XX bis XVI hat */
  forcedSolo: boolean;
  /** Partner hat sich (durch Ansage oder den gerufenen Tarock) gezeigt */
  partnerRevealed: boolean;
  announcements: Announcement[];
  /** Kontrastufe pro Ziel ("spiel" oder Prämien-ID) */
  kontra: Record<string, number>;
  consecutivePasses: number;
  currentTrick: PlayedCard[];
  tricks: CompletedTrick[];
  log: LogEntry[];
  redealReason: string | null;
}

export const NEXT = (s: Seat, n = 1): Seat => (((s + n) % 4) as Seat);

export interface NewGameOptions {
  dealer: Seat;
  seed: number;
  rules?: RuleOptions;
  multiplier?: number;
  /** feste Hände (für Tests und das Tutorial) */
  hands?: CardId[][];
}

/** Ruf-Reihenfolge: XX, sonst XIX … XVI */
const CALL_ORDER = ['t20', 't19', 't18', 't17', 't16'];

export function calledTarockFor(hand: readonly CardId[]): CardId | null {
  return CALL_ORDER.find((c) => !hand.includes(c)) ?? null;
}

/**
 * Gibt 2 × 5 Karten, beginnend mit der Vorhand, gegen den Uhrzeigersinn.
 * Sitzreihenfolge 0→1→2→3 ist die Spielrichtung.
 */
export function deal(dealer: Seat, seed: number): CardId[][] {
  const deck = shuffle(DECK.map((c) => c.id), createRng(seed));
  const hands: CardId[][] = [[], [], [], []];
  let i = 0;
  for (let round = 0; round < 2; round++) {
    for (let k = 1; k <= 4; k++) {
      const seat = NEXT(dealer, k);
      hands[seat]!.push(...deck.slice(i, i + 5));
      i += 5;
    }
  }
  return hands.map(sortHand);
}

function needsRedeal(hands: CardId[][], rules: RuleOptions): string | null {
  for (let s = 0; s < 4; s++) {
    const tarocks = hands[s]!.filter(isTarock);
    if (tarocks.length === 0) return `Spieler ${s} hat keinen Tarock`;
    if (rules.trullstueckZaehltNicht && tarocks.length === 1 && TRULL.includes(tarocks[0]!)) {
      return `Spieler ${s} hat als einzigen Tarock ein Trullstück`;
    }
  }
  return null;
}

export function newGame(opts: NewGameOptions): GameState {
  const rules = opts.rules ?? DEFAULT_RULES;
  const hands = (opts.hands ?? deal(opts.dealer, opts.seed)).map((h) => sortHand(h));
  const vorhand = NEXT(opts.dealer);
  const called = calledTarockFor(hands[vorhand]!);
  const redealReason = needsRedeal(hands, rules);
  return {
    rules,
    dealer: opts.dealer,
    vorhand,
    multiplier: opts.multiplier ?? 1,
    initialHands: hands.map((h) => [...h]),
    hands,
    phase: redealReason ? 'neugeben' : 'rufen',
    turn: vorhand,
    contract: 'normal',
    declarer: vorhand,
    called,
    partner: called ? (hands.findIndex((h) => h.includes(called)) as Seat) : null,
    forcedSolo: called === null,
    partnerRevealed: false,
    announcements: [],
    kontra: {},
    consecutivePasses: 0,
    currentTrick: [],
    tricks: [],
    log: [],
    redealReason,
  };
}

/** Die spielende Partei: Rufer und Gerufener, im Solo nur der Solist. */
export function playingParty(g: GameState): Seat[] {
  if (g.contract === 'normal' && g.partner !== null) return [g.declarer, g.partner];
  return [g.declarer];
}

export function partyOf(g: GameState, seat: Seat): Party {
  return playingParty(g).includes(seat) ? 'spieler' : 'gegner';
}

const CONTRACT_RANK: Record<Contract, number> = { normal: 0, farbler: 1, schwarzer: 2 };

function maxKontra(g: GameState): number {
  return g.contract === 'normal' ? g.rules.maxKontraNormal : g.rules.maxKontraSolo;
}

/** Wem "gehört" ein Kontra-Ziel? Das Spiel gehört der spielenden Partei, Prämien ihrem Ansager. */
function targetOwner(g: GameState, target: string): Party | null {
  if (target === 'spiel') return 'spieler';
  const a = g.announcements.find((x) => x.id === target);
  return a ? a.party : null;
}

function announcementId(kind: PremiumKind, party: Party): string {
  return kind === 'pagat' ? 'pagat' : `${kind}:${party}`;
}

/** Alle erlaubten Aktionen eines Sitzes im aktuellen Zustand. */
export function legalActions(g: GameState, seat: Seat): Action[] {
  if (g.turn !== seat) return [];
  const hand = g.hands[seat]!;
  const suitCount = hand.filter((c) => !isTarock(c)).length;

  if (g.phase === 'rufen') {
    const out: Action[] = [];
    if (!g.forcedSolo) out.push({ type: 'rufen' });
    if (suitCount >= 5) out.push({ type: 'solo', spiel: 'farbler' });
    out.push({ type: 'solo', spiel: 'schwarzer' });
    return out;
  }

  if (g.phase === 'ansage') {
    const out: Action[] = [{ type: 'weiter' }];
    const party = partyOf(g, seat);
    // Überbieten
    const mayOverbid = g.rules.soloUeberbietenAlle || seat === g.vorhand;
    const isSolist = g.contract !== 'normal' && seat === g.declarer;
    if (mayOverbid && !isSolist) {
      if (CONTRACT_RANK.farbler > CONTRACT_RANK[g.contract] && suitCount >= 5) {
        out.push({ type: 'solo', spiel: 'farbler' });
      }
      if (CONTRACT_RANK.schwarzer > CONTRACT_RANK[g.contract]) {
        out.push({ type: 'solo', spiel: 'schwarzer' });
      }
    }
    // Prämien
    for (const kind of ['absolut', 'pagat', 'valat'] as PremiumKind[]) {
      if (kind === 'pagat' && (g.contract === 'farbler' || !hand.includes(PAGAT))) continue;
      const id = announcementId(kind, party);
      if (g.announcements.some((a) => a.id === id)) continue;
      // Im Solo sagt nur der Solist für die spielende Partei an; Gegner dürfen "dagegen" ansagen.
      out.push({ type: 'praemie', praemie: kind });
    }
    // Kontra auf Spiel und angesagte Prämien
    const targets = ['spiel', ...g.announcements.map((a) => a.id)];
    for (const t of targets) {
      const owner = targetOwner(g, t)!;
      const level = g.kontra[t] ?? 0;
      if (level >= maxKontra(g)) continue;
      const nextLevel = level + 1;
      const byOpponent = nextLevel % 2 === 1;
      if ((byOpponent && party !== owner) || (!byOpponent && party === owner)) {
        out.push({ type: 'kontra', ziel: t });
      }
    }
    return out;
  }

  if (g.phase === 'spiel') {
    return legalCards(hand, g.currentTrick, g.contract).map((karte) => ({ type: 'karte', karte }));
  }
  return [];
}

function sameAction(a: Action, b: Action): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export class IllegalActionError extends Error {}

/** Führt eine Aktion aus und gibt den neuen Zustand zurück (der alte bleibt unverändert). */
export function applyAction(prev: GameState, seat: Seat, action: Action): GameState {
  const legal = legalActions(prev, seat);
  if (!legal.some((a) => sameAction(a, action))) {
    throw new IllegalActionError(`Nicht erlaubt: ${JSON.stringify(action)} von Sitz ${seat} in Phase ${prev.phase}`);
  }
  const g: GameState = structuredClone(prev);
  const entry: LogEntry = { seat, action };
  g.log.push(entry);

  switch (action.type) {
    case 'rufen':
      entry.called = g.called ?? undefined;
      g.contract = 'normal';
      g.declarer = seat;
      g.phase = 'ansage';
      g.consecutivePasses = 0;
      break;

    case 'solo':
      g.contract = action.spiel;
      g.declarer = seat;
      g.called = null;
      g.partner = null;
      g.partnerRevealed = false;
      // Ansagen zum überbotenen Spiel verfallen
      g.announcements = [];
      g.kontra = {};
      g.phase = 'ansage';
      g.consecutivePasses = 0;
      break;

    case 'praemie': {
      const party = partyOf(g, seat);
      g.announcements.push({ id: announcementId(action.praemie, party), kind: action.praemie, party, by: seat });
      if (party === 'spieler' && seat === g.partner) g.partnerRevealed = true;
      // "dagegen"-Ansagen schließen ein Kontra auf das Spiel ein
      if (party === 'gegner' && !(g.kontra['spiel'] ?? 0)) g.kontra['spiel'] = 1;
      g.consecutivePasses = 0;
      break;
    }

    case 'kontra': {
      const level = (g.kontra[action.ziel] ?? 0) + 1;
      g.kontra[action.ziel] = level;
      entry.level = level;
      if (seat === g.partner && partyOf(g, seat) === 'spieler') g.partnerRevealed = true;
      g.consecutivePasses = 0;
      break;
    }

    case 'weiter':
      g.consecutivePasses += 1;
      if (g.consecutivePasses >= 4) {
        g.phase = 'spiel';
        g.turn = g.vorhand; // Vorhand spielt immer zum ersten Stich aus
        return g;
      }
      g.turn = NEXT(seat);
      break;

    case 'karte': {
      g.hands[seat] = g.hands[seat]!.filter((c) => c !== action.karte);
      g.currentTrick.push({ seat, card: action.karte });
      if (action.karte === g.called) g.partnerRevealed = true;
      if (g.currentTrick.length < 4) {
        g.turn = NEXT(seat);
      } else {
        const winner = trickWinner(g.currentTrick, g.contract);
        g.tricks.push({ leader: g.currentTrick[0]!.seat, cards: g.currentTrick, winner });
        g.currentTrick = [];
        g.turn = winner;
        if (g.tricks.length === 10) g.phase = 'ende';
      }
      break;
    }
  }
  return g;
}

/** Ist das Spiel vorbei (gespielt oder zusammengeworfen)? */
export function isOver(g: GameState): boolean {
  return g.phase === 'ende' || g.phase === 'neugeben';
}
