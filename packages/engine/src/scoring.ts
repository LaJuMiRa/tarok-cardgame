import { CardId, isTarock, MOND, PAGAT, pointsOf, SKUES } from './cards.js';
import { GameState, Party, partyOf, playingParty } from './game.js';
import { isMondfang, Seat } from './tricks.js';

/** Ein Posten der Abrechnung (Spiel oder eine Prämie). */
export interface Posting {
  id: string;
  label: string;
  /** Partei, die den Posten gewinnt */
  winner: Party;
  /** Grundwert inklusive Solo-Verdopplung */
  base: number;
  /** Kontrastufe 0–4 */
  kontra: number;
  /** Doppelrunde-Faktor */
  multiplier: number;
  /** Endwert B = base × 2^kontra × multiplier */
  value: number;
}

export interface GameResult {
  contract: GameState['contract'];
  declarer: Seat;
  partner: Seat | null;
  points: Record<Party, number>;
  tricksWon: Record<Party, number>;
  gameWon: boolean;
  postings: Posting[];
  /** Punkte pro Sitz, Summe immer 0 */
  deltas: [number, number, number, number];
  mondfang: boolean;
}

export const WIN_THRESHOLD = 45;
export const ABSOLUT_THRESHOLD = 56;

function hasPremium(g: GameState, id: string): boolean {
  return g.announcements.some((a) => a.id === id);
}

export function scoreGame(g: GameState): GameResult {
  if (g.phase !== 'ende') throw new Error('Spiel ist noch nicht fertig');
  const solo = g.contract !== 'normal';
  const S = solo ? 2 : 1;
  const D = g.multiplier;
  const party = (s: Seat) => partyOf(g, s);
  const other = (p: Party): Party => (p === 'spieler' ? 'gegner' : 'spieler');

  const won: Record<Party, CardId[]> = { spieler: [], gegner: [] };
  const tricksWon: Record<Party, number> = { spieler: 0, gegner: 0 };
  for (const t of g.tricks) {
    const p = party(t.winner);
    won[p].push(...t.cards.map((c) => c.card));
    tricksWon[p] += 1;
  }
  const points = { spieler: pointsOf(won.spieler), gegner: pointsOf(won.gegner) };

  const postings: Posting[] = [];
  const add = (id: string, label: string, winner: Party, base: number) => {
    const kontra = g.kontra[id] ?? 0;
    postings.push({ id, label, winner, base, kontra, multiplier: D, value: base * 2 ** kontra * D });
  };

  // Spiel
  let gameWon = points.spieler >= WIN_THRESHOLD;
  const failedAbsolut = hasPremium(g, 'absolut:spieler') && points.spieler < ABSOLUT_THRESHOLD;
  if (failedAbsolut && g.rules.absolutVerfehltVerliertSpiel) gameWon = false;
  const gameValue = g.contract === 'normal' ? 1 : g.contract === 'farbler' ? 4 : g.rules.schwarzerWert;
  const spielLabel = g.contract === 'normal' ? 'Spiel' : g.contract === 'farbler' ? 'Farbler' : 'Schwarzer';
  add('spiel', spielLabel, gameWon ? 'spieler' : 'gegner', gameValue);

  const premiums: Posting[] = [];
  const addPremium = (id: string, label: string, winner: Party, base: number) => {
    add(id, label, winner, base);
    premiums.push(postings.pop()!);
  };

  // Valat
  let valatParty: Party | null = null;
  if (tricksWon.spieler === 10) valatParty = 'spieler';
  if (tricksWon.gegner === 10) valatParty = 'gegner';
  for (const p of ['spieler', 'gegner'] as Party[]) {
    const id = `valat:${p}`;
    if (hasPremium(g, id)) {
      addPremium(id, 'Valat angesagt', valatParty === p ? p : other(p), solo ? 24 : 12);
    } else if (valatParty === p) {
      addPremium(id, 'Valat', p, solo ? 12 : 6);
    }
  }

  // Absolut
  for (const p of ['spieler', 'gegner'] as Party[]) {
    const id = `absolut:${p}`;
    const reached = points[p] >= ABSOLUT_THRESHOLD;
    if (hasPremium(g, id)) {
      addPremium(id, 'Absolut angesagt', reached ? p : other(p), 2 * S);
    } else if (reached) {
      addPremium(id, 'Absolut', p, 1 * S);
    }
  }

  if (g.contract !== 'farbler') {
    // Pagat ultimo
    const holder = g.initialHands.findIndex((h) => h.includes(PAGAT)) as Seat;
    const pp = party(holder);
    const trickIdx = g.tricks.findIndex((t) => t.cards.some((c) => c.card === PAGAT));
    const t = g.tricks[trickIdx]!;
    const pagatWon = trickIdx === 9 && t.winner === holder;
    if (hasPremium(g, 'pagat')) {
      addPremium('pagat', 'Pagat ultimo angesagt', pagatWon ? pp : other(pp), 2 * S);
    } else if (trickIdx === 9) {
      addPremium('pagat', 'Pagat ultimo', pagatWon ? pp : other(pp), 1 * S);
    }

    // Trull
    for (let s = 0; s < 4; s++) {
      const h = g.initialHands[s]!;
      if ([SKUES, MOND, PAGAT].every((c) => h.includes(c))) {
        addPremium(`trull`, 'Trull', party(s as Seat), 1 * S);
      }
    }
  }

  // Vier Könige
  for (let s = 0; s < 4; s++) {
    const kings = g.initialHands[s]!.filter((c) => c.endsWith('-K'));
    if (kings.length === 4) addPremium('koenige', 'Vier Könige', party(s as Seat), g.rules.vierKoenigeWert * S);
  }

  // Mondfang
  let mondfang = false;
  for (const t of g.tricks) {
    if (isMondfang(t.cards, g.contract)) {
      mondfang = true;
      const mondSeat = t.cards.find((c) => c.card === MOND)!.seat;
      addPremium('mondfang', 'Mondfang', other(party(mondSeat)), 1 * S);
    }
  }

  if (valatParty && g.rules.valatHebtPraemienAuf) {
    postings.push(...premiums.filter((p) => p.id.startsWith('valat')));
  } else {
    postings.push(...premiums);
  }

  // Verteilung
  const deltas: [number, number, number, number] = [0, 0, 0, 0];
  const players = playingParty(g);
  for (const p of postings) {
    const sign = p.winner === 'spieler' ? 1 : -1;
    for (let s = 0; s < 4; s++) {
      const isPlayer = players.includes(s as Seat);
      if (solo) {
        deltas[s] = deltas[s]! + (isPlayer ? sign * 3 * p.value : -sign * p.value);
      } else {
        deltas[s] = deltas[s]! + (isPlayer ? sign * p.value : -sign * p.value);
      }
    }
  }

  return {
    contract: g.contract,
    declarer: g.declarer,
    partner: g.contract === 'normal' ? g.partner : null,
    points,
    tricksWon,
    gameWon,
    postings,
    deltas,
    mondfang,
  };
}

/** Hilfsfunktion für Statistiken: hatte der Sitz zu Beginn Tarock? */
export function tarockCount(hand: readonly CardId[]): number {
  return hand.filter(isTarock).length;
}
