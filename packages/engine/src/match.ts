import { GameState, newGame, NEXT } from './game.js';
import { RuleOptions, DEFAULT_RULES } from './rules.js';
import { GameResult, scoreGame } from './scoring.js';
import { Seat } from './tricks.js';

/** Eine Partie: beliebig viele Spiele mit laufender Punkteliste. */
export interface MatchState {
  rules: RuleOptions;
  seed: number;
  gameNumber: number;
  dealer: Seat;
  /** verbleibende Spiele der Doppelrunde */
  doubleGamesLeft: number;
  scores: [number, number, number, number];
  history: { dealer: Seat; result: GameResult }[];
  game: GameState;
}

export function newMatch(seed: number, rules: RuleOptions = DEFAULT_RULES, firstDealer: Seat = 0): MatchState {
  return {
    rules,
    seed,
    gameNumber: 0,
    dealer: firstDealer,
    doubleGamesLeft: 0,
    scores: [0, 0, 0, 0],
    history: [],
    game: newGame({ dealer: firstDealer, seed: seedFor(seed, 0), rules }),
  };
}

function seedFor(seed: number, n: number): number {
  return (seed * 31 + n * 7919) >>> 0;
}

/**
 * Nach Spielende (oder Zusammenwerfen) das nächste Spiel geben.
 * Zusammengeworfen: derselbe Geber gibt neu. Sonst gibt die bisherige Vorhand.
 */
export function nextGame(m: MatchState): MatchState {
  const g = m.game;
  if (g.phase !== 'ende' && g.phase !== 'neugeben') throw new Error('Spiel läuft noch');
  const out: MatchState = structuredClone(m);
  out.gameNumber += 1;
  if (g.phase === 'ende') {
    const result = scoreGame(g);
    out.history.push({ dealer: g.dealer, result });
    out.scores = out.scores.map((s, i) => s + result.deltas[i]!) as MatchState['scores'];
    if (g.multiplier > 1) out.doubleGamesLeft = Math.max(0, out.doubleGamesLeft - 1);
    if (result.mondfang && m.rules.doppelrunde) out.doubleGamesLeft = 4;
    out.dealer = NEXT(g.dealer);
  }
  out.game = newGame({
    dealer: out.dealer,
    seed: seedFor(m.seed, out.gameNumber),
    rules: m.rules,
    multiplier: out.doubleGamesLeft > 0 ? 2 : 1,
  });
  return out;
}
