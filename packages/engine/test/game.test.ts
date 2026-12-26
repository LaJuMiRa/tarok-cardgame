import { describe, expect, it } from 'vitest';
import {
  applyAction, calledTarockFor, chooseBotAction, DECK, GameState, legalActions, newGame, newMatch, nextGame,
  pointsOf, scoreGame, Seat, viewFor, DEFAULT_RULES,
} from '../src/index.js';

function playOut(g: GameState, level: 'leicht' | 'mittel' | 'stark', seed: number): GameState {
  let guard = 0;
  while (g.phase !== 'ende' && g.phase !== 'neugeben') {
    const seat = g.turn;
    const action = chooseBotAction(viewFor(g, seat), level, seed + guard);
    g = applyAction(g, seat, action);
    if (++guard > 500) throw new Error('Endlosschleife');
  }
  return g;
}

/** Der Spieler vor dem Geber hebt ab, die Karten werden aufgenommen. */
function abgehoben(g: GameState): GameState {
  return g.phase === 'abheben' ? applyAction(g, g.abheber, { type: 'abheben' }) : g;
}

describe('Abheben und Klopfen', () => {
  it('vor dem Abheben sieht niemand Karten, abheben gibt die Hände wie gegeben', () => {
    const g = newGame({ dealer: 0, seed: 42 });
    expect(g.phase).toBe('abheben');
    expect(g.turn).toBe(3);
    expect(legalActions(g, 3)).toEqual([{ type: 'abheben' }, { type: 'klopfen' }]);
    expect(viewFor(g, 1).hand).toEqual([]);
    expect(viewFor(g, 3).hand).toEqual([]);
    const a = applyAction(g, 3, { type: 'abheben' });
    expect(a.phase).toBe('rufen');
    expect(a.turn).toBe(1);
    expect(a.hands.every((h) => h.length === 10)).toBe(true);
  });

  it('nach dem Klopfen wählt die Vorhand zuerst, der letzte Stapel bleibt dem Letzten', () => {
    let g = newGame({ dealer: 0, seed: 42 });
    const stapel = g.stapel!.map((h) => [...h].sort());
    g = applyAction(g, 3, { type: 'klopfen' });
    expect(g.phase).toBe('stapel');
    expect(g.turn).toBe(1);
    expect(legalActions(g, 1)).toHaveLength(4);
    g = applyAction(g, 1, { type: 'stapel', stapel: 2 });
    expect(viewFor(g, 1).hand).toHaveLength(10);
    expect(viewFor(g, 2).hand).toEqual([]);
    expect(viewFor(g, 2).stapelBy).toEqual([null, null, 1, null]);
    expect(() => applyAction(g, 2, { type: 'stapel', stapel: 2 })).toThrow();
    g = applyAction(g, 2, { type: 'stapel', stapel: 0 });
    g = applyAction(g, 3, { type: 'stapel', stapel: 3 });
    // Der Geber bekommt den übrigen Stapel ohne Wahl.
    expect(g.stapelBy).toEqual([2, 0, 1, 3]);
    expect(g.phase === 'rufen' || g.phase === 'neugeben').toBe(true);
    expect([...g.hands[1]!].sort()).toEqual(stapel[2]);
    expect([...g.hands[0]!].sort()).toEqual(stapel[1]);
    expect(g.initialHands).toEqual(g.hands);
    expect(g.klopfer).toBe(3);
  });

  it('ohne Klopfen-Regel werden die Karten gleich aufgenommen', () => {
    const g = newGame({ dealer: 0, seed: 42, rules: { ...DEFAULT_RULES, klopfen: false } });
    expect(g.phase).toBe('rufen');
  });
});

describe('Rufen', () => {
  it('ruft den XX, sonst den nächstniedrigeren', () => {
    expect(calledTarockFor(['t5'])).toBe('t20');
    expect(calledTarockFor(['t20', 't19'])).toBe('t18');
    expect(calledTarockFor(['t20', 't19', 't18', 't17', 't16'])).toBeNull();
  });

  it('Pflicht-Solo, wenn die Vorhand XX bis XVI hat', () => {
    const rest = DECK.map((c) => c.id).filter((c) => !['t20', 't19', 't18', 't17', 't16'].includes(c));
    const hands = [rest.slice(0, 10), ['t20', 't19', 't18', 't17', 't16', ...rest.slice(10, 15)], rest.slice(15, 25), rest.slice(25, 35)];
    const g = newGame({ dealer: 0, seed: 1, hands });
    expect(g.forcedSolo).toBe(true);
    expect(legalActions(g, 1).some((a) => a.type === 'rufen')).toBe(false);
  });
});

describe('Ansagerunde', () => {
  it('endet nach vier Weiter; Gegner-Prämie bringt Kontra mit', () => {
    let g = abgehoben(newGame({ dealer: 0, seed: 42 }));
    expect(g.phase).toBe('rufen');
    g = applyAction(g, 1, { type: 'rufen' });
    const gegner = ([0, 1, 2, 3] as Seat[]).find((s) => s !== g.declarer && s !== g.partner)!;
    // bis der Gegner dran ist weiter sagen
    while (g.turn !== gegner) g = applyAction(g, g.turn, { type: 'weiter' });
    g = applyAction(g, gegner, { type: 'praemie', praemie: 'absolut' });
    expect(g.kontra['spiel']).toBe(1);
    for (let i = 0; i < 4; i++) g = applyAction(g, g.turn, { type: 'weiter' });
    expect(g.phase).toBe('spiel');
    expect(g.turn).toBe(g.vorhand);
  });

  it('verbietet Kontra auf das eigene Spiel', () => {
    let g = abgehoben(newGame({ dealer: 0, seed: 7 }));
    g = applyAction(g, 1, { type: 'rufen' });
    expect(legalActions(g, 1).some((a) => a.type === 'kontra')).toBe(false);
  });
});

describe('Abrechnung', () => {
  it('Beispielrunde aus dem Regeldokument: +6 / +6 / −6 / −6', () => {
    // Anna = 0 (Geber), Bernd = 1 (Vorhand), Clara = 2, David = 3 (hat den XIX)
    const gegnerTricks = [
      ['herz-K', 'herz-D', 'herz-R', 'herz-B'],
      ['karo-K', 'karo-D', 'karo-R', 't4'],
      ['t7', 't5', 't6', 'herz-1'],
    ];
    const used = new Set(gegnerTricks.flat().concat('t1'));
    const rest = DECK.map((c) => c.id).filter((c) => !used.has(c)).sort((a, b) => (a === 'sk' ? -1 : b === 'sk' ? 1 : 0));
    const spielerTricks: string[][] = [];
    for (let i = 0; i < 6; i++) spielerTricks.push(rest.slice(i * 4, i * 4 + 4));
    spielerTricks.push(['t1', ...rest.slice(24)]);
    const allTricks = [...gegnerTricks, ...spielerTricks];
    const hands: string[][] = [[], [], [], []];
    allTricks.forEach((tr) => tr.forEach((c, i) => hands[i]!.push(c)));
    // XX zu Bernd, XIX zu David tauschen, damit David gerufen wird
    const swap = (a: number, ca: string, b: number, cb: string) => {
      hands[a] = hands[a]!.map((c) => (c === ca ? cb : c));
      hands[b] = hands[b]!.map((c) => (c === cb ? ca : c));
    };
    const where = (c: string) => hands.findIndex((h) => h.includes(c));
    if (where('t20') !== 1) swap(where('t20'), 't20', 1, hands[1]!.find((c) => c !== 't1' && c !== 't19')!);
    if (where('t19') !== 3) swap(where('t19'), 't19', 3, hands[3]!.find((c) => c !== 't20')!);

    let g = newGame({ dealer: 0, seed: 1, hands });
    expect(g.called).toBe('t19');
    expect(g.partner).toBe(3);
    g = applyAction(g, 1, { type: 'rufen' });
    g = applyAction(g, 1, { type: 'praemie', praemie: 'absolut' });
    g = applyAction(g, 1, { type: 'weiter' });
    g = applyAction(g, 2, { type: 'weiter' });
    g = applyAction(g, 3, { type: 'weiter' });
    g = applyAction(g, 0, { type: 'praemie', praemie: 'pagat' });
    expect(g.kontra['spiel']).toBe(1);

    // Stiche direkt setzen: Gegner (0, 2) 30 Punkte, Spieler (1, 3) 58, Pagat im 10. Stich von David gestochen
    const fin: GameState = {
      ...g,
      phase: 'ende',
      tricks: allTricks.map((tr, i) => ({
        leader: 0,
        cards: tr.map((card, seat) => ({ seat: seat as Seat, card })),
        winner: (i < 3 ? 0 : i === 9 ? 3 : 1) as Seat,
      })),
    };
    // Hände im Spielverlauf stimmen nach dem Tausch nicht mehr exakt mit den Stichen überein;
    // für die Abrechnung zählen nur Stiche, Ausgangsblätter und Ansagen.
    fin.initialHands = hands;
    expect(pointsOf(gegnerTricks.flat())).toBe(30);
    const r = scoreGame(fin);
    expect(r.points).toEqual({ spieler: 58, gegner: 30 });
    const ids = r.postings.map((p) => p.id).sort();
    expect(ids).toEqual(['absolut:spieler', 'pagat', 'spiel']);
    expect(r.deltas).toEqual([-6, 6, -6, 6]);
  });
});

describe('Simulation', () => {
  it.each(['leicht', 'mittel', 'stark'] as const)('300 Spiele mit Bots (%s) laufen regelkonform durch', (level) => {
    let played = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const g = playOut(newGame({ dealer: (seed % 4) as Seat, seed }), level, seed);
      if (g.phase === 'neugeben') continue;
      played++;
      expect(g.tricks).toHaveLength(10);
      expect(g.hands.every((h) => h.length === 0)).toBe(true);
      const r = scoreGame(g);
      expect(r.points.spieler + r.points.gegner).toBe(88);
      expect(r.deltas.reduce((a, b) => a + b, 0)).toBe(0);
    }
    expect(played).toBeGreaterThan(250);
  });

  it.each(['mittel', 'stark'] as const)('%s schlägt leicht über 400 Spiele deutlich', (level) => {
    let strong = 0;
    for (let seed = 1; seed <= 400; seed++) {
      let g = newGame({ dealer: (seed % 4) as Seat, seed });
      let guard = 0;
      while (g.phase !== 'ende' && g.phase !== 'neugeben') {
        const seat = g.turn;
        const lvl = seat % 2 === 0 ? level : 'leicht';
        g = applyAction(g, seat, chooseBotAction(viewFor(g, seat), lvl, seed + guard++));
      }
      if (g.phase !== 'ende') continue;
      const d = scoreGame(g).deltas;
      strong += d[0]! + d[2]!;
    }
    expect(strong).toBeGreaterThan(100);
  });

  it('Partie: Geber wandert, Punkte summieren sich zu null', () => {
    let m = newMatch(99);
    for (let i = 0; i < 12; i++) {
      m = { ...m, game: playOut(m.game, 'mittel', i) };
      m = nextGame(m);
    }
    expect(m.scores.reduce((a, b) => a + b, 0)).toBe(0);
    expect(m.history.length).toBeGreaterThan(8);
  });

  it('versteckt fremde Karten und den Gerufenen', () => {
    let g = abgehoben(newGame({ dealer: 0, seed: 5 }));
    g = applyAction(g, 1, { type: 'rufen' });
    const outsider = ([0, 2, 3] as Seat[]).find((s) => s !== g.partner)!;
    const v = viewFor(g, outsider);
    expect(v.partner).toBeNull();
    expect(v.initialHands).toBeNull();
    expect(viewFor(g, g.partner!).partner).toBe(g.partner);
  });
});

describe('Hausregel Tarockzwang beim Farbler', () => {
  /** Sitz 1 spielt den Farbler und spielt Karo aus, Sitz 2 hat kein Karo, aber Tarock und andere Farben. */
  function farbler(farblerTarockzwang: boolean): GameState {
    const zwei = ['t20', 't5', 'herz-K', 'herz-D', 'herz-R', 'herz-B', 'pik-K', 'pik-D', 'pik-R', 'pik-B'];
    const eins = ['karo-K', 'karo-D', 'karo-R', 'karo-B', 'kreuz-K', 'kreuz-D', 'kreuz-R', 'kreuz-B', 't4', 't6'];
    const rest = DECK.map((c) => c.id).filter((c) => !zwei.includes(c) && !eins.includes(c));
    let g = newGame({ dealer: 0, seed: 1, rules: { ...DEFAULT_RULES, farblerTarockzwang }, hands: [rest.slice(0, 10), eins, zwei, rest.slice(10)] });
    g = applyAction(g, 1, { type: 'solo', spiel: 'farbler' });
    while (g.phase === 'ansage') g = applyAction(g, g.turn, { type: 'weiter' });
    return applyAction(g, 1, { type: 'karte', karte: 'karo-K' });
  }

  it('ist normalerweise aus: ohne die Farbe wird eine andere Farbe abgeworfen', () => {
    expect(DEFAULT_RULES.farblerTarockzwang).toBe(false);
    expect(legalActions(farbler(false), 2)).not.toContainEqual({ type: 'karte', karte: 't20' });
  });

  it('eingeschaltet: Tarock ist Pflicht, der Stich geht an die Farbe', () => {
    let g = farbler(true);
    expect(legalActions(g, 2).map((a) => a.type === 'karte' && a.karte).sort()).toEqual(['t20', 't5']);
    g = applyAction(g, 2, { type: 'karte', karte: 't20' });
    g = applyAction(g, 3, legalActions(g, 3)[0]!);
    g = applyAction(g, 0, legalActions(g, 0)[0]!);
    expect(g.tricks[0]!.winner).toBe(1);
  });

  it('Bots spielen damit ganze Partien fertig', () => {
    let m = newMatch(5, { ...DEFAULT_RULES, farblerTarockzwang: true });
    for (let i = 0; i < 30; i++) {
      m.game = playOut(m.game, 'stark', i);
      m = nextGame(m);
    }
    expect(m.scores.reduce((a, b) => a + b, 0)).toBe(0);
  });
});
