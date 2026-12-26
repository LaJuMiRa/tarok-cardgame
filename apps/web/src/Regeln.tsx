import { useState } from 'react';

/** Die Regeln, wie die Engine sie spielt (Zwanzigerrufen mit euren Hausregeln). */
const SECTIONS: [string, string[]][] = [
  ['Ablauf', [
    'Vier Spieler, 40 Karten, jeder bekommt 10. Gespielt wird im Uhrzeigersinn. Der Spieler vor dem Geber hebt ab oder klopft. Nach dem Klopfen sucht sich jeder einen der vier Stapel aus.',
    'Die Vorhand, also der Spieler nach dem Geber, sagt zuerst an und spielt zum ersten Stich aus.',
  ]],
  ['Rufen', [
    'Im Normalspiel ruft die Vorhand den XX. Hat sie ihn selbst, ruft sie den XIX, dann XVIII bis XVI. Wer den gerufenen Tarock hat, spielt geheim mit ihr.',
    'Hat die Vorhand XX bis XVI alle selbst, muss sie allein spielen.',
  ]],
  ['Solospiele', [
    'Farbler: allein gegen drei, Tarock ist kein Trumpf. Man braucht mindestens fünf Farbkarten und darf erst Tarock spielen, wenn man keine Farbe mehr hat.',
    'Hausregel Tarockzwang beim Farbler: Wer die ausgespielte Farbe nicht hat, muss Tarock geben. Den Stich macht trotzdem die höchste Karte der Farbe.',
    'Schwarzer: allein gegen drei, Tarock ist Trumpf.',
    'Jeder darf das Normalspiel mit einem Solo überbieten. Die Vorhand spielt trotzdem zum ersten Stich aus.',
  ]],
  ['Stiche', [
    'Farbe muss bedient werden. Wer die Farbe nicht hat, muss Tarock spielen, sonst eine beliebige Karte.',
    'Den Stich gewinnt der höchste Tarock, sonst die höchste Karte der ausgespielten Farbe. Der Sküs ist der höchste Tarock, dann XXI (Mond) bis I (Pagat).',
  ]],
  ['Punkte zählen', [
    'Sküs, Mond, Pagat und die Könige zählen 5, Damen 4, Reiter 3, Buben 2, die übrigen Tarocke 1 und die Zehner und Asse 0. Zusammen sind es 88.',
    'Mit 45 Punkten gewinnt die spielende Partei.',
  ]],
  ['Prämien', [
    'Pagat ultimo: den letzten Stich mit dem Pagat machen. Absolut: mindestens 56 Punkte. Valat: alle zehn Stiche. Trull: Sküs, Mond und Pagat auf der Hand. Vier Könige: alle vier Könige auf der Hand. Mondfang: den Mond mit dem Sküs fangen.',
    'Angesagte Prämien zählen doppelt, gehen aber auch doppelt verloren. Nach einem Mondfang zählen die nächsten vier Spiele doppelt.',
  ]],
  ['Kontra', [
    'Fleck verdoppelt, Retour vervierfacht, Supre verachtfacht, Resupre versechzehnfacht. Im Solo geht es nur bis Retour.',
  ]],
  ['Abrechnung', [
    'Normalspiel 1 Punkt, Farbler 4, Schwarzer 4. Im Normalspiel bekommt oder zahlt jeder Spieler den Wert. Im Solo zahlen oder bekommen die drei Gegner, der Solist also das Dreifache.',
  ]],
];

export function RegelnListe() {
  const [open, setOpen] = useState(0);
  return (
    <div className="card">
      {SECTIONS.map(([title, paras], i) => (
        <div key={title} className="rule" style={{ borderTop: i ? '1px solid var(--hl)' : 0 }}>
          <button className="rule-h" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
            <span className="hd">{title}</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" style={{ rotate: open === i ? '180deg' : '0deg' }}><path d="M6 9l6 6 6-6" /></svg>
          </button>
          <div className="rule-w" data-open={open === i} inert={open !== i}>
            <div className="rule-b">
              {paras.map((p) => <p key={p}>{p}</p>)}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function RegelnPage({ onBack, onTutorial }: { onBack: () => void; onTutorial: () => void }) {
  return (
    <main className="page">
      <div>
        <button className="backb" onClick={onBack}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
          Zurück
        </button>
      </div>
      <h1 className="t2">Regeln</h1>
      <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <p className="hd">Tutorial</p>
        <p className="ca mu">Eine Übungsrunde gegen drei Bots, Schritt für Schritt.</p>
        <button className="b bp bw" onClick={onTutorial}>Tutorial starten</button>
      </div>
      <h2 className="hd" style={{ marginBottom: -12 }}>Zwanzigerrufen</h2>
      <RegelnListe />
    </main>
  );
}
