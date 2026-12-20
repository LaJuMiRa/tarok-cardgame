import { describe, expect, it } from 'vitest';
import { cardName, DECK, pointsOf, sortHand } from '../src/index.js';

describe('Kartensatz', () => {
  it('hat 40 Karten mit 88 Punkten', () => {
    expect(DECK).toHaveLength(40);
    expect(pointsOf(DECK.map((c) => c.id))).toBe(88);
    expect(DECK.filter((c) => c.kind === 'tarock')).toHaveLength(20);
  });

  it('nutzt Pik/Kreuz 10 und Herz/Karo Ass als Glatze', () => {
    const ids = DECK.map((c) => c.id);
    for (const g of ['pik-10', 'kreuz-10', 'herz-1', 'karo-1']) expect(ids).toContain(g);
    expect(ids).not.toContain('t2');
    expect(ids).not.toContain('t3');
  });

  it('sortiert Tarock absteigend vor den Farben', () => {
    expect(sortHand(['herz-B', 't4', 'sk', 'herz-K', 't21', 'pik-10'])).toEqual([
      'sk', 't21', 't4', 'herz-K', 'herz-B', 'pik-10',
    ]);
  });

  it('benennt Karten deutsch', () => {
    expect(cardName('sk')).toBe('Sküs');
    expect(cardName('t4')).toBe('IIII');
    expect(cardName('t14')).toBe('XIV');
    expect(cardName('kreuz-D')).toBe('Kreuz Dame');
  });
});
