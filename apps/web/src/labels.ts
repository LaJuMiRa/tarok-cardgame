import { Action, cardName, Contract, PlayerView } from '@tarok/engine';

export const KONTRA_NAMES = ['', 'Fleck', 'Retour', 'Supre', 'Resupre'];

export function contractName(c: Contract): string {
  return c === 'normal' ? 'Normalspiel' : c === 'farbler' ? 'Farbler' : 'Schwarzer';
}

export function premiumName(id: string): string {
  const [kind, party] = id.split(':');
  const base = kind === 'absolut' ? 'Absolut' : kind === 'pagat' ? 'Pagat ultimo' : 'Valat';
  return party === 'gegner' ? `${base} dagegen` : base;
}

/** Beschriftung einer Aktion aus Sicht des Spielers. */
export function actionLabel(a: Action, v: PlayerView): string {
  switch (a.type) {
    case 'rufen':
      return v.called ? `${cardName(v.called)} rufen` : 'Rufen';
    case 'solo':
      return a.spiel === 'farbler' ? 'Farbler (Solo)' : 'Schwarzer (Solo)';
    case 'praemie': {
      const base = a.praemie === 'absolut' ? 'Absolut' : a.praemie === 'pagat' ? 'Pagat ultimo' : 'Valat';
      return v.myParty === 'gegner' ? `${base} dagegen` : base;
    }
    case 'kontra': {
      const level = (v.kontra[a.ziel] ?? 0) + 1;
      const target = a.ziel === 'spiel' ? 'aufs Spiel' : `auf ${premiumName(a.ziel)}`;
      return `${KONTRA_NAMES[level]} ${target}`;
    }
    case 'weiter':
      return 'Weiter';
    case 'karte':
      return cardName(a.karte);
  }
}

export function actionHint(a: Action): string | null {
  switch (a.type) {
    case 'rufen':
      return 'Wer den Tarock hat, spielt mit dir';
    case 'solo':
      return a.spiel === 'farbler' ? 'Allein gegen drei, Tarock ist kein Trumpf' : 'Allein gegen drei, Tarock ist Trumpf';
    case 'praemie':
      return a.praemie === 'absolut' ? 'Mindestens 56 Punkte' : a.praemie === 'pagat' ? 'Pagat gewinnt den letzten Stich' : 'Alle 10 Stiche';
    default:
      return null;
  }
}
