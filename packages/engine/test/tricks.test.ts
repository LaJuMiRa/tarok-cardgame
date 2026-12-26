import { describe, expect, it } from 'vitest';
import { legalCards, trickWinner, isMondfang, PlayedCard } from '../src/index.js';

const t = (...cards: string[]): PlayedCard[] => cards.map((card, i) => ({ seat: i as 0, card }));

describe('Stichregeln', () => {
  it('Farbzwang, dann Tarockzwang', () => {
    const hand = ['herz-K', 't5', 'pik-B'];
    expect(legalCards(hand, t('herz-D'), 'normal')).toEqual(['herz-K']);
    expect(legalCards(hand, t('karo-D'), 'normal')).toEqual(['t5']);
    expect(legalCards(['pik-B', 'herz-1'], t('karo-D'), 'normal')).toEqual(['pik-B', 'herz-1']);
    expect(legalCards(hand, t('t10'), 'normal')).toEqual(['t5']);
  });

  it('Farbler: Tarock erst, wenn keine Farbkarte mehr', () => {
    const hand = ['t20', 'pik-B', 'herz-1'];
    expect(legalCards(hand, [], 'farbler')).toEqual(['pik-B', 'herz-1']);
    expect(legalCards(hand, t('karo-K'), 'farbler')).toEqual(['pik-B', 'herz-1']);
    expect(legalCards(['t20', 't5'], t('karo-K'), 'farbler')).toEqual(['t20', 't5']);
  });

  it('Farbler mit Tarockzwang: ohne die Farbe muss Tarock fallen, die Farbe gewinnt trotzdem', () => {
    const hand = ['t20', 'pik-B', 'herz-1'];
    expect(legalCards(hand, t('karo-B'), 'farbler', true)).toEqual(['t20']);
    expect(legalCards(hand, t('herz-B'), 'farbler', true)).toEqual(['herz-1']);
    expect(legalCards(['pik-B', 'herz-1'], t('karo-B'), 'farbler', true)).toEqual(['pik-B', 'herz-1']);
    expect(legalCards(hand, [], 'farbler', true)).toEqual(['pik-B', 'herz-1']);
    expect(trickWinner(t('karo-B', 't20', 'sk', 'karo-1'), 'farbler')).toBe(0);
  });

  it('höchster Tarock gewinnt, sonst höchste Karte der Farbe', () => {
    expect(trickWinner(t('herz-B', 'herz-K', 't4', 'herz-D'), 'normal')).toBe(2);
    expect(trickWinner(t('herz-B', 'herz-K', 'pik-K', 'herz-D'), 'normal')).toBe(1);
    expect(trickWinner(t('herz-B', 'herz-K', 't4', 'herz-D'), 'farbler')).toBe(1);
  });

  it('Märchenstich: Pagat gewinnt, kein Mondfang', () => {
    const trick = t('t21', 'sk', 't1', 't20');
    expect(trickWinner(trick, 'normal')).toBe(2);
    expect(isMondfang(trick, 'normal')).toBe(false);
    expect(isMondfang(t('t21', 'sk', 't5', 't20'), 'normal')).toBe(true);
  });
});
