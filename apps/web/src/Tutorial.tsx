import { useEffect, useMemo, useRef, useState } from 'react';
import type { PlayerView } from '@tarok/engine';
import type { TableView } from '../../server/src/protocol';
import { Table } from '../../server/src/table';
import { ActionsContext, TableActions } from './actions';
import { getProfile, TUTORIAL_CODE } from './profile';
import { Tisch } from './Tisch';

/** Gemischt so, dass du Vorhand bist, den XX nicht hast und der Pagat dabei ist. */
const SEED = 111;
const ME = 'tutorial-ich';

interface Step {
  title: string;
  text: string;
  /** ohne Bedingung wartet der Schritt auf "Weiter" */
  doneWhen?: (g: PlayerView) => boolean;
}

const STEPS: Step[] = [
  { title: 'Willkommen', text: 'Du spielst gegen drei Bots. Ziel: Mit deinem Partner mindestens 45 der 88 Punkte in Stichen sammeln.' },
  { title: 'Deine Karten', text: 'Unten liegen deine zehn Karten. Die Tarocke mit den römischen Zahlen stechen jede Farbe. Könige, der Sküs, der XXI und der I bringen je 5 Punkte.' },
  { title: 'Rufen', text: 'Du bist Vorhand und sagst zuerst an. Ruf den XX: Wer ihn hat, spielt geheim mit dir.', doneWhen: (g) => g.phase !== 'rufen' },
  { title: 'Ansagen', text: 'Jetzt darf jeder Prämien ansagen oder Kontra geben. Fürs erste Spiel reicht: Weiter.', doneWhen: (g) => g.phase === 'spiel' },
  { title: 'Ausspielen', text: 'Du spielst zum ersten Stich aus. Tipp auf eine Karte. Ein König bringt 5 Punkte, wenn ihn niemand sticht.', doneWhen: (g) => g.tricks.length > 0 || g.currentTrick.some((p) => p.seat === g.seat) },
  { title: 'Stiche', text: 'Farbe muss bedient werden. Wer sie nicht hat, muss Tarock geben. Der höchste Tarock gewinnt den Stich, sonst die höchste Karte der Farbe.', doneWhen: (g) => g.tricks.length > 0 },
  { title: 'Dein Partner', text: 'Wer den XX spielt, zeigt sich als dein Partner. Bis dahin musst du aus den Karten erraten, wer zu dir hält. Spiel jetzt alle Stiche fertig.', doneWhen: (g) => g.phase === 'ende' },
  { title: 'Abrechnung', text: 'Rechts steht, wer wie viele Punkte bekommt. Am echten Tisch geht es jetzt mit dem nächsten Spiel weiter. Die Regeln kannst du jederzeit im Menü nachlesen.' },
];

export function Tutorial({ onExit }: { onExit: () => void }) {
  const tableRef = useRef<Table | null>(null);
  const [view, setView] = useState<TableView | null>(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const t = new Table(TUTORIAL_CODE, ME, { changed: (x) => setView(x.view(ME)) }, { seed: SEED, botDelayMs: 1100, rules: { klopfen: false } });
    tableRef.current = t;
    t.sit(ME, getProfile().name || 'Du', 0, getProfile().look);
    t.setBot(ME, 1, 'mittel');
    t.setBot(ME, 2, 'mittel');
    t.setBot(ME, 3, 'mittel');
    t.start(ME);
    return () => t.dispose();
  }, []);

  const actions: TableActions = useMemo(
    () => ({
      act: (a) => {
        try {
          tableRef.current?.act(ME, a);
        } catch {
          /* nicht erlaubte Züge sind im Tutorial gar nicht anklickbar */
        }
      },
      next: () => onExit(),
      leave: () => onExit(),
      emote: () => {},
    }),
    [onExit],
  );

  // Schritte mit Bedingung schalten von selbst weiter
  const g = view?.game ?? null;
  useEffect(() => {
    const s = STEPS[step];
    if (g && s?.doneWhen?.(g)) setStep((x) => x + 1);
  }, [g, step]);

  if (!view) return null;
  const s = STEPS[Math.min(step, STEPS.length - 1)]!;
  const waiting = !!s.doneWhen;
  const last = step >= STEPS.length - 1;
  // Während des Ausspielens nicht stören: nach "Dein Partner" erst am Ende wieder zeigen
  const hidden = step === 6 && g?.phase === 'spiel' && (g.tricks.length ?? 0) > 1;

  const coach = hidden ? null : (
    <aside className="coach gl pop" key={step} aria-live="polite">
      <p className="ca mu">Tutorial, Schritt {Math.min(step + 1, STEPS.length)} von {STEPS.length}</p>
      <p className="hd" style={{ marginTop: 2 }}>{s.title}</p>
      <p className="coach-t">{s.text}</p>
      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        {last ? (
          <button className="b bp" style={{ minHeight: 40, flex: 1 }} onClick={onExit}>Tutorial beenden</button>
        ) : !waiting ? (
          <button className="b bp" style={{ minHeight: 40, flex: 1 }} onClick={() => setStep(step + 1)}>Weiter</button>
        ) : null}
        {!last && <button className="pick sm" style={{ alignSelf: 'center' }} onClick={onExit}>Beenden</button>}
      </div>
    </aside>
  );

  return (
    <ActionsContext.Provider value={actions}>
      <Tisch table={view} emotes={[]} error={null} coach={coach} />
    </ActionsContext.Provider>
  );
}
