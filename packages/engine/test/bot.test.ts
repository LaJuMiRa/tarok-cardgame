import { describe, expect, it } from 'vitest';
import { chooseBotAction, legalCards, PlayedCard, PlayerView, Seat } from '../src/index.js';

/** Minimaler Spielstand aus Sicht eines Bots während der Stiche. */
function view(p: { seat: Seat; declarer: Seat; partner: Seat | null; hand: string[]; trick: PlayedCard[]; myParty: 'spieler' | 'gegner' }): PlayerView {
  return {
    seat: p.seat,
    phase: 'spiel',
    dealer: 0,
    vorhand: 1,
    turn: p.seat,
    multiplier: 1,
    hand: p.hand,
    handSizes: [10, 10, 10, 10],
    contract: 'normal',
    declarer: p.declarer,
    called: 't20',
    partner: p.partner,
    myParty: p.myParty,
    announcements: [],
    kontra: {},
    currentTrick: p.trick,
    tricks: [],
    log: [],
    legal: legalCards(p.hand, p.trick, 'normal').map((karte) => ({ type: 'karte' as const, karte })),
    result: null,
    initialHands: null,
    redealReason: null,
    abheber: 0,
    klopfer: null,
    stapelBy: [null, null, null, null],
  };
}

describe('Bots spielen mit dem Partner', () => {
  it('der Gerufene schmiert dem Rufer einen König, wenn der Stich sicher ist', () => {
    // Sitz 1 ruft, Sitz 3 hat den XX und spielt als Letzter
    const v = view({
      seat: 3, declarer: 1, partner: 3, myParty: 'spieler',
      hand: ['herz-K', 'herz-B', 't5', 't20'],
      trick: [{ seat: 0, card: 'herz-D' }, { seat: 1, card: 'sk' }, { seat: 2, card: 'herz-R' }],
    });
    expect(chooseBotAction(v, 'mittel')).toEqual({ type: 'karte', karte: 'herz-K' });
  });

  it('übersticht den eigenen Partner nicht unnötig', () => {
    const v = view({
      seat: 3, declarer: 1, partner: 3, myParty: 'spieler',
      hand: ['t19', 't6', 'pik-K'],
      trick: [{ seat: 0, card: 't4' }, { seat: 1, card: 'sk' }, { seat: 2, card: 't7' }],
    });
    expect(chooseBotAction(v, 'mittel')).toEqual({ type: 'karte', karte: 't6' });
  });

  it('fängt den Mond eines Gegners mit dem Sküs', () => {
    const v = view({
      seat: 2, declarer: 1, partner: null, myParty: 'gegner',
      hand: ['sk', 't8', 'karo-1'],
      trick: [{ seat: 1, card: 't21' }],
    });
    expect(chooseBotAction(v, 'stark')).toEqual({ type: 'karte', karte: 'sk' });
  });

  it('schmiert im Farbler auch den Sküs, dort ist er nur fünf Punkte wert', () => {
    const v = view({
      seat: 3, declarer: 2, partner: null, myParty: 'gegner',
      hand: ['sk', 't9', 't4'],
      trick: [{ seat: 0, card: 'herz-B' }, { seat: 1, card: 'herz-K' }, { seat: 2, card: 'herz-R' }],
    });
    expect(chooseBotAction({ ...v, contract: 'farbler' }, 'mittel')).toEqual({ type: 'karte', karte: 'sk' });
  });

  it('hebt den Pagat für den letzten Stich auf', () => {
    const v = view({
      seat: 2, declarer: 1, partner: null, myParty: 'gegner',
      hand: ['t1', 't9', 'karo-B'],
      trick: [{ seat: 1, card: 't15' }],
    });
    const a = chooseBotAction(v, 'stark');
    expect(a).not.toEqual({ type: 'karte', karte: 't1' });
  });
});
