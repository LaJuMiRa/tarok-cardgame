import { CardId, DECK, isTarock, PAGAT, sortHand, TRULL } from './cards.js';
import { createRng, shuffle } from './rng.js';
import { RuleOptions, DEFAULT_RULES } from './rules.js';
import { Contract, legalCards, PlayedCard, Seat, trickWinner } from './tricks.js';

export type Party = 'spieler' | 'gegner';
export type PremiumKind = 'absolut' | 'pagat' | 'valat';

/** Phasen eines Spiels. */
export type Phase =
  | 'abheben' // der Spieler vor dem Geber hebt ab oder klopft
  | 'stapel' // nach dem Klopfen: jeder sucht sich einen verdeckten Stapel aus, Vorhand zuerst
  | 'rufen' // Vorhand ruft oder sagt ein Solo an
  | 'ansage' // Ansagerunde: Prämien, Kontra, Überbieten
  | 'spiel' // 10 Stiche
  | 'ende' // fertig, Abrechnung siehe scoring
  | 'neugeben'; // zusammengeworfen, derselbe Geber gibt neu

export type Action =
  | { type: 'abheben' }
  | { type: 'klopfen' }
  | { type: 'stapel'; stapel: number }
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
  /** hebt ab oder klopft: der Spieler vor dem Geber */
  abheber: Seat;
  /** wer geklopft hat */
  klopfer: Seat | null;
  /** die vier gegebenen Stapel, bis sie verteilt sind (nur der Server kennt sie) */
  stapel: CardId[][] | null;
  /** wer welchen Stapel genommen hat */
  stapelBy: (Seat | null)[];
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
 * Gibt 2 × 5 Karten, beginnend mit der Vorhand, im Uhrzeigersinn.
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
  const vorhand = NEXT(opts.dealer);
  const g: GameState = {
    rules,
    dealer: opts.dealer,
    vorhand,
    multiplier: opts.multiplier ?? 1,
    initialHands: [[], [], [], []],
    hands: [[], [], [], []],
    phase: 'abheben',
    turn: NEXT(opts.dealer, 3),
    contract: 'normal',
    declarer: vorhand,
    called: null,
    partner: null,
    forcedSolo: false,
    partnerRevealed: false,
    announcements: [],
    kontra: {},
    consecutivePasses: 0,
    currentTrick: [],
    tricks: [],
    log: [],
    redealReason: null,
    abheber: NEXT(opts.dealer, 3),
    klopfer: null,
    stapel: null,
    stapelBy: [null, null, null, null],
  };
  // Feste Hände (Tests, Tutorial) oder Klopfen ausgeschaltet: gleich aufnehmen.
  if (opts.hands) {
    takeUp(g, opts.hands);
  } else if (rules.klopfen) {
    g.stapel = deal(opts.dealer, opts.seed);
  } else {
    takeUp(g, deal(opts.dealer, opts.seed));
  }
  return g;
}

/** Die Karten sind verteilt: Rufen beginnt (oder es wird zusammengeworfen). */
function takeUp(g: GameState, dealt: CardId[][]): void {
  const hands = dealt.map((h) => sortHand(h));
  const called = calledTarockFor(hands[g.vorhand]!);
  g.redealReason = needsRedeal(hands, g.rules);
  g.hands = hands;
  g.initialHands = hands.map((h) => [...h]);
  g.called = called;
  g.partner = called ? (hands.findIndex((h) => h.includes(called)) as Seat) : null;
  g.forcedSolo = called === null;
  g.phase = g.redealReason ? 'neugeben' : 'rufen';
  g.turn = g.vorhand;
  g.stapel = null;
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

  if (g.phase === 'abheben') return [{ type: 'abheben' }, { type: 'klopfen' }];

  if (g.phase === 'stapel') {
    return g.stapelBy.flatMap((by, i) => (by === null ? [{ type: 'stapel' as const, stapel: i }] : []));
  }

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
    return legalCards(hand, g.currentTrick, g.contract, g.rules.farblerTarockzwang).map((karte) => ({ type: 'karte', karte }));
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
    case 'abheben':
      takeUp(g, g.stapel!);
      break;

    case 'klopfen':
      g.klopfer = seat;
      g.phase = 'stapel';
      g.turn = g.vorhand;
      break;

    case 'stapel': {
      g.stapelBy[action.stapel] = seat;
      const dealt: CardId[][] = [[], [], [], []];
      g.hands[seat] = sortHand(g.stapel![action.stapel]!);
      const next = NEXT(seat);
      const free = g.stapelBy.flatMap((by, i) => (by === null ? [i] : []));
      if (free.length === 1) {
        // Der letzte Stapel bleibt dem letzten Spieler.
        g.stapelBy[free[0]!] = next;
        g.hands[next] = sortHand(g.stapel![free[0]!]!);
        g.stapelBy.forEach((by, i) => (dealt[by!] = g.stapel![i]!));
        takeUp(g, dealt);
      } else {
        g.turn = next;
      }
      break;
    }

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
