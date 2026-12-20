/**
 * Kartensatz für Zwanzigerrufen: 40 Karten.
 * 20 Tarock (Sküs, XXI … IIII, I; ohne II und III) und pro Farbe 5 Karten
 * (König, Dame, Reiter, Bube, Glatze). Glatzen: Pik/Kreuz 10, Herz/Karo Ass.
 *
 * Karten-IDs entsprechen den Dateinamen der Karten-SVGs
 * (z. B. "t21", "sk", "herz-K", "pik-10").
 */

export type Suit = 'herz' | 'karo' | 'pik' | 'kreuz';
export type Rank = 'K' | 'D' | 'R' | 'B' | 'G';
export type CardId = string;

export const SUITS: readonly Suit[] = ['herz', 'karo', 'pik', 'kreuz'];
export const RANKS: readonly Rank[] = ['K', 'D', 'R', 'B', 'G'];

export interface TarockCard {
  id: CardId;
  kind: 'tarock';
  /** 1 = Pagat … 21 = Mond, 22 = Sküs */
  value: number;
  points: number;
}

export interface SuitCard {
  id: CardId;
  kind: 'farbe';
  suit: Suit;
  rank: Rank;
  /** Stärke innerhalb der Farbe, König = 5 … Glatze = 1 */
  strength: number;
  points: number;
}

export type Card = TarockCard | SuitCard;

export const PAGAT = 't1';
export const MOND = 't21';
export const SKUES = 'sk';
export const TRULL: readonly CardId[] = [SKUES, MOND, PAGAT];

const RANK_POINTS: Record<Rank, number> = { K: 5, D: 4, R: 3, B: 2, G: 0 };
const RANK_STRENGTH: Record<Rank, number> = { K: 5, D: 4, R: 3, B: 2, G: 1 };

/** Welche Leere in der jeweiligen Farbe als Glatze bleibt. */
export const GLATZE: Record<Suit, string> = { herz: '1', karo: '1', pik: '10', kreuz: '10' };

function buildDeck(): Card[] {
  const deck: Card[] = [];
  const tarockValues = [1, ...Array.from({ length: 18 }, (_, i) => i + 4), 22];
  for (const v of tarockValues) {
    deck.push({
      id: v === 22 ? SKUES : `t${v}`,
      kind: 'tarock',
      value: v,
      points: v === 1 || v === 21 || v === 22 ? 5 : 1,
    });
  }
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({
        id: `${suit}-${rank === 'G' ? GLATZE[suit] : rank}`,
        kind: 'farbe',
        suit,
        rank,
        strength: RANK_STRENGTH[rank],
        points: RANK_POINTS[rank],
      });
    }
  }
  return deck;
}

export const DECK: readonly Card[] = buildDeck();
const BY_ID = new Map(DECK.map((c) => [c.id, c]));

export function card(id: CardId): Card {
  const c = BY_ID.get(id);
  if (!c) throw new Error(`Unbekannte Karte: ${id}`);
  return c;
}

export function isTarock(id: CardId): boolean {
  return card(id).kind === 'tarock';
}

export function suitOf(id: CardId): Suit | 'tarock' {
  const c = card(id);
  return c.kind === 'tarock' ? 'tarock' : c.suit;
}

export function pointsOf(ids: readonly CardId[]): number {
  return ids.reduce((sum, id) => sum + card(id).points, 0);
}

const SUIT_ORDER: Record<Suit | 'tarock', number> = { tarock: 0, herz: 1, karo: 2, pik: 3, kreuz: 4 };

/** Sortiert eine Hand: Tarock absteigend, dann Herz, Karo, Pik, Kreuz jeweils vom König abwärts. */
export function sortHand(ids: readonly CardId[]): CardId[] {
  return [...ids].sort((a, b) => {
    const ca = card(a);
    const cb = card(b);
    const sa = SUIT_ORDER[ca.kind === 'tarock' ? 'tarock' : ca.suit];
    const sb = SUIT_ORDER[cb.kind === 'tarock' ? 'tarock' : cb.suit];
    if (sa !== sb) return sa - sb;
    const va = ca.kind === 'tarock' ? ca.value : ca.strength;
    const vb = cb.kind === 'tarock' ? cb.value : cb.strength;
    return vb - va;
  });
}

const ROMAN: [number, string][] = [
  [20, 'XX'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];

function roman(n: number): string {
  if (n === 4) return 'IIII'; // so steht es auf der Karte
  let out = '';
  for (const [v, s] of ROMAN) {
    while (n >= v) {
      out += s;
      n -= v;
    }
  }
  return out;
}

const SUIT_NAME: Record<Suit, string> = { herz: 'Herz', karo: 'Karo', pik: 'Pik', kreuz: 'Kreuz' };
const RANK_NAME: Record<Rank, string> = { K: 'König', D: 'Dame', R: 'Reiter', B: 'Bube', G: 'Glatze' };

/** Deutscher Anzeigename, z. B. "Sküs", "XXI (Mond)", "Herz König". */
export function cardName(id: CardId): string {
  const c = card(id);
  if (c.kind === 'tarock') {
    if (c.value === 22) return 'Sküs';
    if (c.value === 21) return 'XXI (Mond)';
    if (c.value === 1) return 'I (Pagat)';
    return roman(c.value);
  }
  return `${SUIT_NAME[c.suit]} ${RANK_NAME[c.rank]}`;
}
