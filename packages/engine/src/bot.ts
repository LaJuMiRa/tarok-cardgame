import { card, CardId, isTarock, MOND, PAGAT, pointsOf, SKUES } from './cards.js';
import { Action } from './game.js';
import { createRng } from './rng.js';
import { trickWinner } from './tricks.js';
import { PlayerView } from './view.js';

export type BotLevel = 'leicht' | 'mittel';

/** Wählt eine Aktion nur anhand dessen, was der Sitz sehen darf. */
export function chooseBotAction(view: PlayerView, level: BotLevel, seed = 0): Action {
  const legal = view.legal;
  if (legal.length === 0) throw new Error('Bot ist nicht am Zug');
  const rng = createRng(seed ^ (view.log.length * 2654435761));
  if (level === 'leicht') {
    // Leicht: zufällige Karte, sagt nichts an
    if (view.phase === 'rufen') return legal.find((a) => a.type === 'rufen') ?? legal[0]!;
    if (view.phase === 'ansage') return { type: 'weiter' };
    return legal[Math.floor(rng() * legal.length)]!;
  }
  if (view.phase === 'rufen') return chooseCall(view, legal);
  if (view.phase === 'ansage') return chooseAnnouncement(view, legal);
  return chooseCard(view, legal);
}

function tarocks(hand: CardId[]) {
  return hand.filter(isTarock);
}

function chooseCall(view: PlayerView, legal: Action[]): Action {
  const t = tarocks(view.hand);
  const strong = t.length >= 9 && t.includes(SKUES) && t.includes(MOND);
  if (strong || !legal.some((a) => a.type === 'rufen')) {
    return legal.find((a) => a.type === 'solo' && a.spiel === 'schwarzer') ?? legal[0]!;
  }
  return { type: 'rufen' };
}

function chooseAnnouncement(view: PlayerView, legal: Action[]): Action {
  const t = tarocks(view.hand);
  const has = (a: Action) => legal.some((l) => JSON.stringify(l) === JSON.stringify(a));
  const trullPieces = [SKUES, MOND, PAGAT].filter((c) => view.hand.includes(c)).length;
  const strength = t.length + trullPieces * 1.5;

  // Pagat ansagen nur mit sehr vielen Tarock
  if (view.hand.includes(PAGAT) && t.length >= 8 && has({ type: 'praemie', praemie: 'pagat' })) {
    return { type: 'praemie', praemie: 'pagat' };
  }
  if (view.myParty === 'gegner' && strength >= 10.5 && has({ type: 'kontra', ziel: 'spiel' })) {
    return { type: 'kontra', ziel: 'spiel' };
  }
  if (view.myParty === 'spieler' && strength >= 12 && has({ type: 'kontra', ziel: 'spiel' })) {
    return { type: 'kontra', ziel: 'spiel' }; // Retour
  }
  return { type: 'weiter' };
}

function cardsOf(legal: Action[]): CardId[] {
  return legal.flatMap((a) => (a.type === 'karte' ? [a.karte] : []));
}

function rankValue(id: CardId): number {
  const c = card(id);
  return c.kind === 'tarock' ? 100 + c.value : c.strength * 10 + c.points;
}

function lowest(cards: CardId[]): CardId {
  // Pagat möglichst bis zum Schluss aufheben
  const pool = cards.length > 1 ? cards.filter((c) => c !== PAGAT) : cards;
  return [...pool].sort((a, b) => card(a).points - card(b).points || rankValue(a) - rankValue(b))[0]!;
}

function chooseCard(view: PlayerView, legal: Action[]): Action {
  const cards = cardsOf(legal);
  const play = (karte: CardId): Action => ({ type: 'karte', karte });
  if (cards.length === 1) return play(cards[0]!);
  const trick = view.currentTrick;

  // Letzter Stich: Pagat spielen, wenn er gewinnen könnte
  if (view.hand.length === 1) return play(cards[0]!);

  const friend = (seat: number) => {
    if (view.myParty === null) return false;
    if (view.contract !== 'normal') return view.myParty === 'gegner' && seat !== view.declarer;
    if (view.partner === null) return false;
    const spieler = [view.declarer, view.partner];
    return view.myParty === 'spieler' ? spieler.includes(seat as never) : !spieler.includes(seat as never);
  };

  if (trick.length === 0) {
    // Ausspielen: Spieler zieht Tarock mit hohem Tarock, sonst niedrige Farbkarte
    const t = cards.filter(isTarock);
    if (view.myParty === 'spieler' && view.contract !== 'farbler' && t.length >= 5) {
      const highNonTrull = t.filter((c) => c !== SKUES && c !== MOND && c !== PAGAT);
      if (highNonTrull.length) return play(highNonTrull.sort((a, b) => rankValue(b) - rankValue(a))[0]!);
    }
    const suits = cards.filter((c) => !isTarock(c));
    return play(lowest(suits.length ? suits : cards));
  }

  const currentWinner = trickWinner(trick, view.contract);
  const winningCards = cards.filter((c) => {
    const next = [...trick, { seat: view.seat, card: c }];
    return trickWinner(next, view.contract) === view.seat;
  });
  const isLast = trick.length === 3;

  if (friend(currentWinner)) {
    // Partner liegt vorne: schmieren, wenn sicher (letzter Spieler), sonst wenig riskieren
    if (isLast) {
      const nonTrump = cards.filter((c) => c !== SKUES && c !== MOND && c !== PAGAT);
      const pool = nonTrump.length ? nonTrump : cards;
      return play(pool.sort((a, b) => card(b).points - card(a).points)[0]!);
    }
    return play(lowest(cards));
  }

  const trickPoints = pointsOf(trick.map((p) => p.card));
  if (winningCards.length && (trickPoints >= 3 || isLast || trick.some((p) => p.card === MOND))) {
    // billigste Karte, die gewinnt; Mond nur schützen, nicht riskieren
    const safe = winningCards.filter((c) => c !== MOND || trick.some((p) => p.card === SKUES) === false);
    const pool = isLast ? safe : safe.filter((c) => c !== MOND);
    const choice = (pool.length ? pool : winningCards).sort((a, b) => rankValue(a) - rankValue(b))[0]!;
    return play(choice);
  }
  return play(lowest(cards));
}

