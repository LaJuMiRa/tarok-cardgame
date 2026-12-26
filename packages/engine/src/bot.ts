import { card, CardId, DECK, isTarock, MOND, PAGAT, pointsOf, SKUES, Suit, suitOf } from './cards.js';
import { Action } from './game.js';
import { createRng } from './rng.js';
import { Contract, PlayedCard, Seat, trickWinner } from './tricks.js';
import { PlayerView } from './view.js';

/**
 * Bot-Stärken:
 * - leicht: spielt zufällige erlaubte Karten und sagt nichts an
 * - mittel: spielt mit Partner (schmieren, Stich übernehmen, Pagat aufheben), zählt aber keine Karten
 * - stark: wie mittel, merkt sich zusätzlich alle gefallenen Karten und wer welche Farbe nicht mehr hat
 */
export type BotLevel = 'leicht' | 'mittel' | 'stark';

export const BOT_LEVELS: readonly BotLevel[] = ['leicht', 'mittel', 'stark'];

/** Wählt eine Aktion nur anhand dessen, was der Sitz sehen darf. */
export function chooseBotAction(view: PlayerView, level: BotLevel, seed = 0): Action {
  const legal = view.legal;
  if (legal.length === 0) throw new Error('Bot ist nicht am Zug');
  const rng = createRng((seed ^ Math.imul(view.log.length + 1, 2654435761)) >>> 0);
  // Klopfen ist Geschmackssache: ab und zu klopft ein Bot, den Stapel wählt er blind.
  if (view.phase === 'abheben') return rng() < 0.2 ? { type: 'klopfen' } : { type: 'abheben' };
  if (view.phase === 'stapel') return legal[Math.floor(rng() * legal.length)]!;
  if (level === 'leicht') {
    if (view.phase === 'rufen') return legal.find((a) => a.type === 'rufen') ?? legal[0]!;
    if (view.phase === 'ansage') return { type: 'weiter' };
    return legal[Math.floor(rng() * legal.length)]!;
  }
  if (view.phase === 'rufen') return chooseCall(view, legal);
  if (view.phase === 'ansage') return chooseAnnouncement(view, legal);
  return chooseCard(view, legal, level === 'stark');
}

// ---------------------------------------------------------------- Ansagen

interface HandStats {
  tarocks: number;
  trull: number;
  sk: boolean;
  mond: boolean;
  pagat: boolean;
  kings: number;
  suitCards: number;
  highTarocks: number;
}

function stats(hand: readonly CardId[]): HandStats {
  const t = hand.filter(isTarock);
  return {
    tarocks: t.length,
    trull: [SKUES, MOND, PAGAT].filter((c) => hand.includes(c)).length,
    sk: hand.includes(SKUES),
    mond: hand.includes(MOND),
    pagat: hand.includes(PAGAT),
    kings: hand.filter((c) => c.endsWith('-K')).length,
    suitCards: hand.length - t.length,
    highTarocks: t.filter((c) => c === SKUES || (card(c).kind === 'tarock' && (card(c) as { value: number }).value >= 17)).length,
  };
}

function has(legal: Action[], a: Action): boolean {
  return legal.some((l) => JSON.stringify(l) === JSON.stringify(a));
}

function chooseCall(view: PlayerView, legal: Action[]): Action {
  const s = stats(view.hand);
  const schwarzer: Action = { type: 'solo', spiel: 'schwarzer' };
  const farbler: Action = { type: 'solo', spiel: 'farbler' };
  if (s.tarocks >= 10 || (s.tarocks >= 9 && s.sk && s.mond)) return schwarzer;
  if (s.tarocks <= 1 && s.kings >= 3 && s.suitCards >= 9 && has(legal, farbler)) return farbler;
  if (has(legal, { type: 'rufen' })) return { type: 'rufen' };
  // Pflicht-Solo: das bessere von beiden
  if (s.tarocks <= 3 && s.kings >= 3 && has(legal, farbler)) return farbler;
  return schwarzer;
}

function chooseAnnouncement(view: PlayerView, legal: Action[]): Action {
  const s = stats(view.hand);
  const spieler = view.myParty === 'spieler';
  const solo = view.contract !== 'normal';

  // Mit sehr starkem Blatt das Normalspiel überbieten
  if (!solo && (s.tarocks >= 10 || (s.tarocks >= 9 && s.sk && s.mond)) && has(legal, { type: 'solo', spiel: 'schwarzer' })) {
    return { type: 'solo', spiel: 'schwarzer' };
  }
  if (s.pagat && s.tarocks >= 9 && s.highTarocks >= 3 && has(legal, { type: 'praemie', praemie: 'pagat' })) {
    return { type: 'praemie', praemie: 'pagat' };
  }
  if (spieler && !solo && s.tarocks >= 8 && s.sk && s.mond && s.kings >= 2 && has(legal, { type: 'praemie', praemie: 'absolut' })) {
    return { type: 'praemie', praemie: 'absolut' };
  }
  const kontraSpiel: Action = { type: 'kontra', ziel: 'spiel' };
  if (has(legal, kontraSpiel)) {
    const level = view.kontra['spiel'] ?? 0;
    // Gegner geben Fleck mit starkem Blatt; die spielende Partei antwortet nur mit sehr starkem Blatt
    if (!spieler && level === 0 && s.tarocks >= 8 && s.trull >= 2) return kontraSpiel;
    if (spieler && level === 1 && s.tarocks >= 9 && s.sk && s.mond) return kontraSpiel;
  }
  // Kontra auf einen gegnerischen Pagat, wenn man Sküs und Mond hat
  const kontraPagat: Action = { type: 'kontra', ziel: 'pagat' };
  if (has(legal, kontraPagat) && !view.kontra['pagat'] && s.sk && s.mond && s.tarocks >= 7) return kontraPagat;
  return { type: 'weiter' };
}

// ---------------------------------------------------------------- Kartenspiel

type Group = Suit | 'tarock';

interface Knowledge {
  me: Seat;
  /** gehört der Bot zur spielenden Partei? */
  spieler: boolean;
  contract: Contract;
  counting: boolean;
  hand: CardId[];
  /** alle schon gespielten Karten, inkl. laufendem Stich */
  played: Set<CardId>;
  /** Karten, die noch irgendwo bei den anderen sein können */
  unseen: Set<CardId>;
  friends: Set<Seat>;
  enemies: Set<Seat>;
  /** Wer welche Gruppe nachweislich nicht mehr hat */
  voids: Map<Seat, Set<Group>>;
  /** wie oft jede Farbe schon ausgespielt wurde */
  ledCount: Map<Group, number>;
  trick: PlayedCard[];
  tricksLeft: number;
}

function knowledge(view: PlayerView, counting: boolean): Knowledge {
  const me = view.seat;
  const allTricks = [...view.tricks.map((t) => t.cards), view.currentTrick];
  const played = new Set(allTricks.flat().map((p) => p.card));
  const unseen = new Set(DECK.map((c) => c.id).filter((id) => !played.has(id) && !view.hand.includes(id)));

  const friends = new Set<Seat>();
  const enemies = new Set<Seat>();
  const others = ([0, 1, 2, 3] as Seat[]).filter((s) => s !== me);
  if (view.contract !== 'normal') {
    if (me === view.declarer) others.forEach((s) => enemies.add(s));
    else others.forEach((s) => (s === view.declarer ? enemies : friends).add(s));
  } else if (me === view.declarer) {
    if (view.partner !== null) others.forEach((s) => (s === view.partner ? friends : enemies).add(s));
  } else if (view.partner === me) {
    others.forEach((s) => (s === view.declarer ? friends : enemies).add(s));
  } else {
    enemies.add(view.declarer);
    if (view.partner !== null) {
      enemies.add(view.partner);
      others.filter((s) => s !== view.declarer && s !== view.partner).forEach((s) => friends.add(s));
    }
  }

  const voids = new Map<Seat, Set<Group>>();
  const ledCount = new Map<Group, number>();
  const trump = view.contract !== 'farbler';
  for (const t of allTricks) {
    if (!t.length) continue;
    const led = suitOf(t[0]!.card);
    ledCount.set(led, (ledCount.get(led) ?? 0) + 1);
    for (const p of t.slice(1)) {
      const g = suitOf(p.card);
      if (g === led) continue;
      const v = voids.get(p.seat) ?? new Set<Group>();
      v.add(led);
      // Wer im Trumpfspiel eine Farbe nicht bedient und keinen Tarock spielt, hat auch keinen Tarock
      if (trump && led !== 'tarock' && g !== 'tarock') v.add('tarock');
      voids.set(p.seat, v);
    }
  }
  return {
    me,
    spieler: view.myParty === 'spieler',
    contract: view.contract,
    counting,
    hand: view.hand,
    played,
    unseen,
    friends,
    enemies,
    voids,
    ledCount,
    trick: view.currentTrick,
    tricksLeft: view.hand.length,
  };
}

function value(id: CardId): number {
  const c = card(id);
  return c.kind === 'tarock' ? c.value : c.strength;
}



function seatsAfter(k: Knowledge, trickLen: number): Seat[] {
  const out: Seat[] = [];
  for (let i = 1; i <= 3 - trickLen; i++) out.push(((k.me + i) % 4) as Seat);
  return out;
}

/** Könnte ein Gegner, der nach mir spielt, diesen Stich noch übernehmen? */
function isSecure(k: Knowledge, trick: PlayedCard[], after: Seat[]): boolean {
  const threats = after.filter((s) => !k.friends.has(s));
  if (threats.length === 0) return true;
  const winner = trick.find((p) => p.seat === trickWinner(trick, k.contract))!;
  const w = winner.card;
  const led = suitOf(trick[0]!.card);
  const trump = k.contract !== 'farbler';
  const wGroup = suitOf(w);

  if (wGroup === 'tarock' && (trump || led === 'tarock')) {
    if (w === SKUES) return true;
    if (!k.counting) return w === MOND && (k.played.has(SKUES) || k.hand.includes(SKUES));
    for (const u of k.unseen) {
      if (isTarock(u) && value(u) > value(w)) {
        // Wenn alle Bedrohten nachweislich keinen Tarock haben, ist es sicher
        if (threats.some((s) => !k.voids.get(s)?.has('tarock'))) return false;
      }
    }
    return true;
  }
  // Farbkarte liegt vorne
  const higherOut = [...k.unseen].some((u) => suitOf(u) === wGroup && value(u) > value(w));
  if (higherOut && threats.some((s) => !k.voids.get(s)?.has(wGroup))) return false;
  if (!k.counting && card(w).kind === 'farbe' && (card(w) as { rank: string }).rank !== 'K') return false;
  if (trump) {
    // Gefahr: jemand hat die Farbe nicht mehr und sticht mit Tarock
    const timesLed = k.ledCount.get(wGroup) ?? 0;
    for (const s of threats) {
      const v = k.voids.get(s);
      if (v?.has('tarock')) continue;
      if (v?.has(wGroup)) return false;
      if (timesLed >= 2) return false;
      if (k.counting) {
        // Wenig Karten der Farbe draußen: jemand ist wahrscheinlich blank
        const outOfSuit = [...k.unseen].filter((u) => suitOf(u) === wGroup).length;
        if (outOfSuit < threats.length) return false;
      }
    }
  }
  return true;
}

function chooseCard(view: PlayerView, legal: Action[], counting: boolean): Action {
  const cards = legal.flatMap((a) => (a.type === 'karte' ? [a.karte] : []));
  const play = (karte: CardId): Action => ({ type: 'karte', karte });
  if (cards.length === 1) return play(cards[0]!);
  const k = knowledge(view, counting);
  return play(k.trick.length === 0 ? lead(k, cards) : follow(k, cards));
}

/** Rangfolge zum Abwerfen: erst Punkte, dann Rang (Tarock über Farbe). */
function rankValue(id: CardId): number {
  const c = card(id);
  return c.kind === 'tarock' ? 100 + c.value : c.strength * 10 + c.points;
}

/** Wertloseste Karte; den Pagat hebt man für den letzten Stich auf. */
function lowest(cards: CardId[]): CardId {
  const pool = cards.length > 1 ? cards.filter((c) => c !== PAGAT) : cards;
  return [...pool].sort((a, b) => card(a).points - card(b).points || rankValue(a) - rankValue(b))[0]!;
}

function lead(k: Knowledge, cards: CardId[]): CardId {
  // 1. Sichere Punkte holen: eine Farbkarte, die niemand mehr überstechen kann (meist der König)
  const sure = cards.filter((c) => !isTarock(c) && card(c).points >= 3 && isSecure(k, [{ seat: k.me, card: c }], seatsAfter(k, 0)));
  if (sure.length) return sure.sort((a, b) => card(b).points - card(a).points)[0]!;

  // 2. Die spielende Partei zieht mit vielen Tarock die Tarock der Gegner heraus
  const tarocks = cards.filter(isTarock);
  if (k.spieler && k.contract !== 'farbler' && tarocks.length >= 5) {
    const high = tarocks.filter((c) => c !== SKUES && c !== MOND && c !== PAGAT);
    if (high.length) return high.sort((a, b) => value(b) - value(a))[0]!;
  }

  // 3. Sonst eine niedrige Farbkarte
  const suits = cards.filter((c) => !isTarock(c));
  return lowest(suits.length ? suits : cards);
}

function follow(k: Knowledge, cards: CardId[]): CardId {
  const trick = k.trick;
  const after = seatsAfter(k, trick.length);
  const last = after.length === 0;
  const winnerSeat = trickWinner(trick, k.contract);
  const winning = cards.filter((c) => trickWinner([...trick, { seat: k.me, card: c }], k.contract) === k.me);
  const trickPts = pointsOf(trick.map((p) => p.card));
  const hasSk = trick.some((p) => p.card === SKUES);

  // Mondfang: den Mond eines Gegners mit dem Sküs fangen
  const mondBy = trick.find((p) => p.card === MOND)?.seat;
  if (mondBy !== undefined && !k.friends.has(mondBy) && winning.includes(SKUES)) return SKUES;

  if (k.friends.has(winnerSeat)) {
    // Partner gewinnt sicher: Punkte dazulegen (schmieren)
    if (last || isSecure(k, trick, after)) return schmieren(k, cards);
    return lowest(cards);
  }

  // Gegner oder Unbekannter liegt vorne: übernehmen, wenn es sich lohnt
  if (winning.length && (trickPts >= 3 || last || mondBy !== undefined)) {
    // Mond nur, wenn er sicher ist (als Letzter und ohne Sküs im Stich)
    const safe = winning.filter((c) => c !== MOND || (last && !hasSk));
    const pool = safe.length ? safe : winning;
    return [...pool].sort((a, b) => rankValue(a) - rankValue(b))[0]!;
  }
  return lowest(cards.filter((c) => c !== MOND || !hasSk).length ? cards.filter((c) => c !== MOND || !hasSk) : cards);
}

/** Dem Partner Punkte zuspielen: die wertvollste Karte, aber keine Trullstücke. Im Farbler stechen sie nicht und zählen nur Punkte. */
function schmieren(k: Knowledge, cards: CardId[]): CardId {
  const candidates = k.contract === 'farbler' ? cards : cards.filter((c) => c !== SKUES && c !== MOND && c !== PAGAT);
  const pool = candidates.length ? candidates : cards;
  return [...pool].sort((a, b) => card(b).points - card(a).points || value(a) - value(b))[0]!;
}
