/**
 * Einstellbare Regeln pro Tisch. Die Standardwerte entsprechen den Regeln,
 * die eure Runde am 16.12.2026 bestätigt hat; Abweichungen zwischen
 * Wikipedia und HKSW Wien sind als Option vorhanden.
 */
export interface RuleOptions {
  /** Spielwert des Schwarzen (Wikipedia: 4, teils 5). */
  schwarzerWert: 4 | 5;
  /** Wert der Vier Könige (Wikipedia 2, HKSW 1). */
  vierKoenigeWert: 1 | 2;
  /** Nach einem Mondfang werden die nächsten vier Spiele doppelt gezählt. */
  doppelrunde: boolean;
  /** Ein Valat hebt alle anderen Prämien auf. */
  valatHebtPraemienAuf: boolean;
  /** Höchste Kontrastufe im Normalspiel (1 Kontra, 2 Retour, 3 Supre, 4 Resupre). */
  maxKontraNormal: 1 | 2 | 3 | 4;
  /** Höchste Kontrastufe im Alleinspiel (HKSW: nur bis Retour). */
  maxKontraSolo: 1 | 2 | 3 | 4;
  /** Jeder Spieler darf das Normalspiel mit Farbler oder Schwarzem überbieten (sonst nur die Vorhand). */
  soloUeberbietenAlle: boolean;
  /** Ein angesagtes, verfehltes Absolut verliert zusätzlich das Spiel. */
  absolutVerfehltVerliertSpiel: boolean;
  /** Ein einzelnes Trullstück zählt beim Zusammenwerfen nicht als Tarock (es wird neu gegeben). */
  trullstueckZaehltNicht: boolean;
  /** Der Spieler vor dem Geber darf statt abzuheben klopfen: dann sucht sich jeder einen Stapel aus. */
  klopfen: boolean;
  /** Farbler: Wer die Farbe nicht hat, muss Tarock geben. Den Stich macht trotzdem die Farbe. */
  farblerTarockzwang: boolean;
}

export const DEFAULT_RULES: RuleOptions = {
  schwarzerWert: 4,
  vierKoenigeWert: 2,
  doppelrunde: true,
  valatHebtPraemienAuf: false,
  maxKontraNormal: 4,
  maxKontraSolo: 2,
  soloUeberbietenAlle: true,
  absolutVerfehltVerliertSpiel: false,
  trullstueckZaehltNicht: true,
  klopfen: true,
  farblerTarockzwang: false,
};

export function withRules(partial?: Partial<RuleOptions>): RuleOptions {
  return { ...DEFAULT_RULES, ...partial };
}
