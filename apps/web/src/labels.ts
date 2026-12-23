import { Action, CardId, cardName, Contract, PlayerView } from '@tarok/engine';

export const KONTRA_NAMES = ['', 'Fleck', 'Retour', 'Supre', 'Resupre'];

const CALL_NAMES: Record<string, string> = {
  t20: 'Zwanziger',
  t19: 'Neunzehner',
  t18: 'Achtzehner',
  t17: 'Siebzehner',
  t16: 'Sechzehner',
};

/** z. B. "XIX (Neunzehner)" */
export function calledName(id: CardId): string {
  return CALL_NAMES[id] ? `${cardName(id)} (${CALL_NAMES[id]})` : cardName(id);
}

/** Was ein Spieler bei einer Ansage sagt, für die Sprechblase. */
export function sayText(a: Action, level?: number, called?: CardId, dagegen?: boolean): string {
  switch (a.type) {
    case 'abheben':
      return 'Ich heb ab';
    case 'klopfen':
      return 'Klopf, klopf!';
    case 'stapel':
      return '';
    case 'rufen':
      return called ? `Ich rufe den ${cardName(called)}` : 'Ich rufe';
    case 'solo':
      return a.spiel === 'farbler' ? 'Farbler!' : 'Schwarzer!';
    case 'praemie': {
      const base = a.praemie === 'absolut' ? 'Absolut' : a.praemie === 'pagat' ? 'Pagat ultimo' : 'Valat';
      return dagegen ? `${base} dagegen!` : `${base}!`;
    }
    case 'kontra':
      return `${KONTRA_NAMES[level ?? 1]}!`;
    case 'weiter':
      return 'Weiter';
    case 'karte':
      return '';
  }
}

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
    case 'abheben':
      return 'Abheben';
    case 'klopfen':
      return 'Klopfen';
    case 'stapel':
      return `Stapel ${a.stapel + 1}`;
    case 'rufen':
      return v.called ? `Den ${calledName(v.called)} rufen` : 'Rufen';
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
    case 'klopfen':
      return 'Statt abzuheben: jeder sucht sich einen der vier verdeckten Stapel aus, die Vorhand zuerst';
    case 'rufen':
      return 'Wer ihn hat, spielt geheim mit dir';
    case 'solo':
      return a.spiel === 'farbler' ? 'Allein gegen drei, Tarock ist kein Trumpf' : 'Allein gegen drei, Tarock ist Trumpf';
    case 'praemie':
      return a.praemie === 'absolut' ? 'Mindestens 56 Punkte' : a.praemie === 'pagat' ? 'Pagat gewinnt den letzten Stich' : 'Alle 10 Stiche';
    default:
      return null;
  }
}
