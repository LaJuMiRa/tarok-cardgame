import { card, CardId, MOND, PAGAT, SKUES, suitOf } from './cards.js';

export type Contract = 'normal' | 'farbler' | 'schwarzer';
export type Seat = 0 | 1 | 2 | 3;

export interface PlayedCard {
  seat: Seat;
  card: CardId;
}

/** Tarock ist Trumpf, außer im Farbler. */
export function tarockIsTrump(contract: Contract): boolean {
  return contract !== 'farbler';
}

/**
 * Erlaubte Karten für den nächsten Zug.
 * Normalspiel und Schwarzer: Farbe bedienen, sonst Tarock, sonst beliebig.
 * Farbler (Hausregel): ausgespielte Gruppe bedienen; wer nicht bedienen kann,
 * muss eine Farbkarte abwerfen, solange er eine hat. Tarock auch zum Ausspielen
 * erst, wenn keine Farbkarte mehr auf der Hand ist.
 * Mit Tarockzwang im Farbler: wer nicht bedienen kann, muss wie sonst Tarock geben. Er sticht dort aber nicht.
 */
export function legalCards(
  hand: readonly CardId[],
  trick: readonly PlayedCard[],
  contract: Contract,
  farblerTarockzwang = false,
): CardId[] {
  const suitCards = hand.filter((c) => suitOf(c) !== 'tarock');
  const tarocks = hand.filter((c) => suitOf(c) === 'tarock');

  if (trick.length === 0) {
    if (contract === 'farbler' && suitCards.length > 0) return suitCards;
    return [...hand];
  }

  const led = suitOf(trick[0]!.card);
  const follow = hand.filter((c) => suitOf(c) === led);
  if (follow.length > 0) return follow;

  if (contract === 'farbler' && !farblerTarockzwang) {
    return suitCards.length > 0 ? suitCards : [...hand];
  }
  if (led !== 'tarock' && tarocks.length > 0) return tarocks;
  return [...hand];
}

/** Märchenstich: Sküs, Mond und Pagat im selben Stich, der Pagat gewinnt. */
export function isMaerchenstich(trick: readonly PlayedCard[], contract: Contract): boolean {
  const ids = trick.map((p) => p.card);
  if (!(ids.includes(SKUES) && ids.includes(MOND) && ids.includes(PAGAT))) return false;
  if (contract === 'farbler' && suitOf(trick[0]!.card) !== 'tarock') return false;
  return true;
}

/** Wer gewinnt den (vollständigen) Stich? */
export function trickWinner(trick: readonly PlayedCard[], contract: Contract): Seat {
  if (trick.length === 0) throw new Error('Leerer Stich');
  if (isMaerchenstich(trick, contract)) {
    return trick.find((p) => p.card === PAGAT)!.seat;
  }
  const led = suitOf(trick[0]!.card);
  const trumps = tarockIsTrump(contract) || led === 'tarock'
    ? trick.filter((p) => suitOf(p.card) === 'tarock')
    : [];
  const candidates = trumps.length > 0 ? trumps : trick.filter((p) => suitOf(p.card) === led);
  let best = candidates[0]!;
  for (const p of candidates) {
    if (strength(p.card) > strength(best.card)) best = p;
  }
  return best.seat;
}

function strength(id: CardId): number {
  const c = card(id);
  return c.kind === 'tarock' ? c.value : c.strength;
}

/** Mondfang: der Sküs sticht den Mond (kein Märchenstich, nicht im Farbler). */
export function isMondfang(trick: readonly PlayedCard[], contract: Contract): boolean {
  if (contract === 'farbler') return false;
  const ids = trick.map((p) => p.card);
  return ids.includes(SKUES) && ids.includes(MOND) && !isMaerchenstich(trick, contract);
}
