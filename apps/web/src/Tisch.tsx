import { ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Action, cardName, CardId, PlayedCard, PlayerView, Seat } from '@tarok/engine';
import { EMOTES, TableView } from '../../server/src/protocol';
import { actionHint, actionLabel, calledName, contractName, KONTRA_NAMES, premiumName, sayText } from './labels';
import { useActions } from './actions';
import { useAusteilen } from './austeilen';
import type { Emote } from './net';
import { addFriend, DUNKEL, FLAECHEN, TUTORIAL_CODE, recordGame, saveSettings, useFriends, useSettings } from './profile';
import { RegelnListe } from './Regeln';
import { Avatar, CardImg, platz, POS, seatName } from './ui';

export function Tisch({ table, emotes, error, coach }: { table: TableView; emotes: Emote[]; error: string | null; coach?: ReactNode }) {
  const A = useActions();
  const g = table.game;
  const me = table.mySeat;
  const [menu, setMenu] = useState<null | 'main' | 'emote' | 'flaeche'>(null);
  // Das Menü bleibt beim Schließen mit seinem letzten Inhalt stehen, bis es ausgeblendet ist
  const [lastMenu, setLastMenu] = useState<'main' | 'emote' | 'flaeche'>('main');
  useEffect(() => { if (menu) setLastMenu(menu); }, [menu]);
  const view = menu ?? lastMenu;
  const settings = useSettings();
  const [sheet, setSheet] = useState<null | 'punkte' | 'regeln'>(null);
  const trickView = useTrickDisplay(g);
  const banner = useCallBanner(g, table);
  const handRef = useFlip(g?.hand ?? []);
  const tischRef = useRef<HTMLDivElement>(null);
  const gebenRef = useRef<HTMLDivElement>(null);
  const dealing = useAusteilen(g, tischRef, gebenRef);
  // Tastenkürzel am Computer: 1 bis 0 spielt die Karte an dieser Stelle, Enter bestätigt,
  // S öffnet die Sprüche, P den Punkteblock, Esc schließt.
  const keyState = useRef({ g, A: null as null | ReturnType<typeof useActions> });
  const A0 = useActions();
  keyState.current = { g, A: A0 };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const { g: v, A: act } = keyState.current;
      if (!v || !act) return;
      if (e.key === 'Escape') { setMenu(null); setSheet(null); return; }
      if (e.key === 'p' || e.key === 'P') { setSheet((x) => (x === 'punkte' ? null : 'punkte')); return; }
      if (e.key === 's' || e.key === 'S') { setMenu((x) => (x === 'emote' ? null : 'emote')); return; }
      if (e.key === 'Enter') {
        const main = document.querySelector<HTMLButtonElement>('.panel .opt.main, .endpanel .b.bp:not(:disabled)');
        if (main && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); main.click(); }
        return;
      }
      if (/^[0-9]$/.test(e.key) && v.phase === 'spiel') {
        const idx = e.key === '0' ? 9 : Number(e.key) - 1;
        const c = v.hand[idx];
        if (c && v.legal.some((x) => x.type === 'karte' && x.karte === c)) act.act({ type: 'karte', karte: c });
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  // Fertige Spiele zählen in die eigene Statistik
  useEffect(() => {
    if (g?.phase === 'ende' && g.result) recordGame(table, g);
  }, [g?.phase, table.gameNumber]);
  // Sprechblasen nach 4 Sekunden ausblenden
  const [, tick] = useState(0);
  useEffect(() => {
    if (!emotes.length) return;
    const t = setTimeout(() => tick((n) => n + 1), 4100);
    return () => clearTimeout(t);
  }, [emotes]);

  if (!g || me === null) {
    return (
      <main className="page">
        <p>Die Partie läuft. Du schaust zu.</p>
        <button className="b bs" onClick={() => A.leave()}>Zurück</button>
      </main>
    );
  }

  const myTurn = g.turn === me && g.legal.length > 0;
  const playable = new Set(g.legal.flatMap((a) => (a.type === 'karte' ? [a.karte] : [])));
  const trickCards: PlayedCard[] = trickView.cards;
  // Erst wenn der letzte Stich eingesammelt ist
  // Im Tutorial braucht die Erklärkarte den Platz über der Hand
  const uebung = table.code === TUTORIAL_CODE;
  const ganz = settings.ganz && !uebung;
  const abrechnung = g.phase === 'ende' && trickView.winner === null;
  const trickNo = Math.min(g.tricks.length + (g.currentTrick.length ? 1 : 0), 10) || 1;
  const tricksBy = (s: Seat) => g.tricks.filter((t) => t.winner === s).length;

  return (
    <div className={`table tbl-${settings.flaeche}${DUNKEL.has(settings.flaeche) ? ' dunkel' : ''}${ganz ? ' ganz' : ''}${g.phase === 'spiel' || g.phase === 'ende' ? '' : ' vorher'}${g.hand.length === 0 && (g.phase !== 'ende' || abrechnung) ? ' nohand' : ''}`} ref={tischRef}>
      <div className="rotate">
        <p className="t2">Bitte quer halten</p>
        <p className="mu">Am Tisch spielt man im Querformat.</p>
      </div>

      <div className="tinfo">
        <div className="hd" style={{ lineHeight: '22px' }}>
          {g.phase === 'spiel' || g.phase === 'ende'
            ? `Stich ${trickNo} von 10`
            : g.phase === 'abheben' ? 'Abheben' : g.phase === 'stapel' ? 'Stapel wählen' : g.phase === 'rufen' ? 'Rufen' : 'Ansagen'}
        </div>
        <div className="ca mu">
          {g.phase === 'abheben' || g.phase === 'stapel'
            ? `${seatName(table.seats[g.dealer])} gibt`
            : g.phase === 'rufen' ? (g.vorhand === me ? 'Du bist Vorhand' : `${seatName(table.seats[g.vorhand])} ist Vorhand`) : contractLine(g, table)}
          {g.multiplier > 1 && ', Doppelrunde'}
        </div>
      </div>

      {menu && <div className="menu-catch" aria-hidden="true" onClick={() => setMenu(null)} />}
      <div className="tmenu">
        <button className="gb gl" aria-label="Menü" aria-haspopup="menu" aria-expanded={!!menu} onClick={() => setMenu(menu ? null : 'main')}>
          <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" /></svg>
        </button>
        <div className="gl menu" role="menu" data-open={!!menu} aria-hidden={!menu} inert={!menu}>
          <div className={`menu-pane${view === 'main' ? '' : ' sub'}`} key={view}>
            {view === 'main' ? (
              <>
                <button role="menuitem" className="mi" onClick={() => setMenu('emote')}>
                  <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" /></svg>Spruch schicken
                </button>
                <button role="menuitem" className="mi" onClick={() => { setSheet('punkte'); setMenu(null); }}>
                  <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4zM4 10h16M10 10v10" /></svg>Punkteblock
                </button>
                <button role="menuitem" className="mi" onClick={() => { setSheet('regeln'); setMenu(null); }}>
                  <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5V5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2zM8 7h7" /></svg>Regeln
                </button>
                <button role="menuitem" className="mi" onClick={() => setMenu('flaeche')}>
                  <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="3" /></svg>Tischfläche
                </button>
                {!uebung && (
                  <button role="menuitemcheckbox" aria-checked={settings.ganz} className="mi" onClick={() => saveSettings({ ganz: !settings.ganz })}>
                    <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="8" height="13" rx="1.5" /><rect x="13" y="7" width="8" height="13" rx="1.5" /><path d="M7 4h10" /></svg>
                    <span style={{ flex: 1 }}>Karten ganz zeigen</span><span className="swi" aria-hidden="true" />
                  </button>
                )}
                <div className="sep" />
                <button role="menuitem" className="mi" style={{ color: 'var(--danger)' }} onClick={() => A.leave()}>
                  <svg className="ic" viewBox="0 0 24 24" aria-hidden="true" style={{ color: 'var(--danger)' }}><path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10" /></svg>Tisch verlassen
                </button>
              </>
            ) : view === 'flaeche' ? (
              <div className="tgrid" role="radiogroup" aria-label="Tischfläche">
                {FLAECHEN.map(([k, nm]) => (
                  <button key={k} role="radio" aria-checked={settings.flaeche === k} onClick={() => { saveSettings({ flaeche: k }); setMenu(null); }}>
                    <span className={`tsw tbl-${k}`} aria-hidden="true" />{nm}
                  </button>
                ))}
              </div>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: 6 }}>
                {EMOTES.map((e) => (
                  <button key={e} className="pick" onClick={() => { A.emote(e); setMenu(null); }}>{e}</button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {[1, 2, 3, 0].map((n) => {
        const seat = ((me + n) % 4) as Seat;
        const r = platz(seat, me);
        const info = table.seats[seat];
        const emote = emotes.filter((e) => e.seat === seat && Date.now() - e.at < 4000).pop();
        const say = emote ? null : saying(g, seat);
        return (
          <div key={seat} className={`opp ${POS[r]}`}>
            {emote && <span key={emote.at} className={`bubble pop emo b${r}`}>{emote.text}</span>}
            {say && <span key={say.key} className={`bubble pop b${r}${say.strong ? ' strong' : ''}`}>{say.text}</span>}
            <Avatar info={info} seat={seat} me={seat === me} turn={g.turn === seat && g.phase !== 'ende'} />
            <div>
              <div className="hd" style={{ lineHeight: '20px' }}>
                {seat === me ? 'Du' : seatName(info)}
                {info?.kind === 'mensch' && !info.connected && <span className="ca mu"> (weg)</span>}
              </div>
              <div className="ca mu tags" style={{ display: 'flex', gap: 4, alignItems: 'center', justifyContent: r === 1 || r === 0 ? 'flex-end' : 'flex-start' }}>
                {seat === me && myTurn && g.phase === 'spiel'
                  ? `Du bist dran, ${tricksBy(seat)} ${tricksBy(seat) === 1 ? 'Stich' : 'Stiche'}`
                  : g.phase === 'spiel' || g.phase === 'ende'
                    ? `${tricksBy(seat)} ${tricksBy(seat) === 1 ? 'Stich' : 'Stiche'}`
                    : seat === g.dealer ? 'gibt' : ''}
                {seatTags(g, seat).map((t, i) => (
                  <span key={i} className={`tag ${t.cls}`}>{t.text}</span>
                ))}
              </div>
            </div>
          </div>
        );
      })}

      <div
        className={`trick${trickView.collecting ? ' collect' : ''} to${trickView.winner === null ? '' : platz(trickView.winner, me)}`}
        aria-label="Stich"
      >
        {trickCards.map((p) => (
          <div key={p.card} className={`tc pos${platz(p.seat, me)} from${platz(p.seat, me)}`} style={{ ['--rot' as string]: `${tilt(p.card)}deg` }}>
            <CardImg id={p.card} className={`fly${trickView.winner === p.seat && !trickView.collecting ? ' win' : ''}`} />
          </div>
        ))}
      </div>

      {(g.phase === 'abheben' || g.phase === 'stapel') && <DealPanel g={g} table={table} myTurn={myTurn} />}
      <div className="geben" ref={gebenRef} aria-hidden="true" />
      {!dealing && (g.phase === 'rufen' || g.phase === 'ansage') && myTurn && <AnnouncePanel g={g} table={table} />}
      {!dealing && (g.phase === 'rufen' || g.phase === 'ansage' || g.phase === 'spiel') && !((g.phase === 'rufen' || g.phase === 'ansage') && myTurn) && (banner || ((g.phase === 'rufen' || g.phase === 'ansage') && !myTurn)) && (
        <div className="mid">
          {banner ? (
            <div className="banner gl pop" role="status">
              {banner.card && <CardImg id={banner.card} className="mini" />}
              <div>
                <p className="t2">{banner.title}</p>
                <p className="mu">{banner.sub}</p>
              </div>
            </div>
          ) : (
            <div className="question">
              <p className="hd">{seatName(table.seats[g.turn])} ist dran</p>
              <LastAnnouncements g={g} table={table} />
            </div>
          )}
        </div>
      )}

      <div className={`hand${dealing ? ' dealing' : ''}`} role="group" aria-label="Deine Karten" key={`deal-${table.gameNumber}`} ref={handRef}>
        {g.hand.map((c) => {
          const ok = myTurn && playable.has(c);
          const dim = myTurn && g.phase === 'spiel' && !ok;
          return (
            <button
              key={c}
              data-card={c}
              className={`hc${ok ? ' ok' : ''}${dim ? ' no' : ''}`}
              disabled={!ok}
              aria-label={cardName(c)}
              onClick={() => A.act({ type: 'karte', karte: c })}
            >
              <CardImg id={c} />
              {dealing && <span className="hb" />}
            </button>
          );
        })}
      </div>

      {abrechnung && g.result && <EndSheet g={g} table={table} />}
      {g.phase === 'neugeben' && !dealing && (
        <div className="overlay">
          <div className="sheet pop">
            <p className="t2">Zusammengeworfen</p>
            <p className="mu">{redealText(g, table)} Es wird neu gegeben.</p>
          </div>
        </div>
      )}
      {sheet === 'punkte' && <Punkteblock table={table} onClose={() => setSheet(null)} />}
      {sheet === 'regeln' && (
        <div className="overlay" onClick={() => setSheet(null)}>
          <div className="sheet pop" role="dialog" aria-label="Regeln" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <p className="t2">Regeln</p>
              <button className="pick sm" onClick={() => setSheet(null)}>Schließen</button>
            </div>
            <RegelnListe />
          </div>
        </div>
      )}
      {(g.phase !== 'ende' || abrechnung) && coach}
      {error && (
        <p className="err" style={{ position: 'absolute', left: 20, bottom: 'calc(var(--hand-h) + 16px)', zIndex: 9 }}>{error}</p>
      )}
    </div>
  );
}

function contractLine(g: PlayerView, table: TableView): string {
  const who = g.declarer === g.seat ? 'Du' : seatName(table.seats[g.declarer]);
  const parts: string[] = [];
  if (g.contract === 'normal' && g.called) parts.push(`${who} ${g.declarer === g.seat ? 'rufst' : 'ruft'} den ${cardName(g.called)}`);
  else parts.push(`${contractName(g.contract)} von ${who}`);
  const k = g.kontra['spiel'] ?? 0;
  if (k) parts.push(KONTRA_NAMES[k]!);
  return parts.join(', ');
}

function seatTags(g: PlayerView, seat: Seat): { text: string; cls: string }[] {
  const tags: { text: string; cls: string }[] = [];
  if (g.phase === 'stapel' && g.klopfer === seat) tags.push({ text: 'hat geklopft', cls: 'info' });
  if (g.phase === 'ansage' || g.phase === 'spiel' || g.phase === 'ende') {
    const c = g.called ? cardName(g.called) : '';
    if (seat === g.declarer) tags.push({ text: g.contract === 'normal' ? `ruft ${c}` : contractName(g.contract), cls: 'info' });
    // Beim eigenen Platz unnötig: die eigenen Karten sieht man ja
    if (g.partner === seat && seat !== g.seat) tags.push({ text: `hat den ${c}`, cls: 'info' });
  }
  for (const a of g.announcements) if (a.by === seat) tags.push({ text: premiumName(a.id), cls: 'res' });
  for (const l of g.log) {
    if (l.seat === seat && l.action.type === 'kontra') tags.push({ text: KONTRA_NAMES[l.level ?? 1]!, cls: 'dan' });
  }
  return tags;
}

function AnnouncePanel({ g, table }: { g: PlayerView; table: TableView }) {
  const A = useActions();
  const question =
    g.phase === 'rufen'
      ? g.legal.some((a) => a.type === 'rufen')
        ? 'Du bist Vorhand. Was spielst du?'
        : 'Du hast XX bis XVI und musst allein spielen.'
      : 'Deine Ansage';
  const call = g.log.find((l) => l.action.type === 'rufen' || l.action.type === 'solo');
  const sorted = useMemo(() => {
    const order = { abheben: 0, klopfen: 1, stapel: 0, weiter: 0, rufen: 0, solo: 1, praemie: 2, kontra: 3, karte: 4 } as const;
    return [...g.legal].sort((a, b) => order[a.type] - order[b.type]);
  }, [g.legal]);
  return (
    <div className="mid">
      <div className="panel gl pop ask" role="group" aria-label="Ansage">
        <div className="askhead">
          <p className="hd">{question}</p>
          {call && g.phase === 'ansage' && (
            <p className="ca">
              {call.seat === g.seat ? 'Du' : seatName(table.seats[call.seat])}
              {call.action.type === 'rufen' && call.called
                ? ` ${call.seat === g.seat ? 'rufst' : 'ruft'} den ${calledName(call.called)}${g.hand.includes(call.called) ? ', und du hast ihn' : ''}`
                : ` ${call.seat === g.seat ? 'spielst' : 'spielt'} ${call.action.type === 'solo' && call.action.spiel === 'farbler' ? 'einen Farbler' : 'einen Schwarzen'}`}
            </p>
          )}
          <LastAnnouncements g={g} table={table} skipCall inline />
        </div>
        <div className="opts">
          {sorted.map((a: Action, i) => (
            <button
              key={i}
              className={`opt${a.type === 'weiter' || a.type === 'rufen' ? ' main' : ''}${a.type === 'weiter' ? ' wide' : ''}`}
              title={actionHint(a) ?? undefined}
              onClick={() => A.act(a)}
            >
              <span className="hd">{actionLabel(a, g)}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Der gemischte Stoß, von dem danach ausgeteilt wird. */
function Stoss() {
  return <div className="stoss" aria-hidden="true"><i /><i /><i /><i /></div>;
}

/** Abheben oder Klopfen, danach die vier verdeckten Stapel. */
function DealPanel({ g, table, myTurn }: { g: PlayerView; table: TableView; myTurn: boolean }) {
  const A = useActions();
  const name = (s: Seat) => (s === g.seat ? 'Du' : seatName(table.seats[s]));
  if (g.phase === 'abheben') {
    if (!myTurn) {
      return (
        <div className="mid">
          <Stoss />
          <div className="question">
            <p className="t2">{name(g.dealer)} {g.dealer === g.seat ? 'hast' : 'hat'} gemischt</p>
            <p className="mu">{name(g.abheber)} hebt ab oder klopft</p>
          </div>
        </div>
      );
    }
    return (
      <div className="mid">
        <Stoss />
        <div className="panel gl pop ask" role="group" aria-label="Abheben">
          <div className="askhead">
            <p className="hd">Du hebst ab</p>
            <p className="ca mu">Klopfst du, sucht sich jeder einen der vier Stapel aus.</p>
          </div>
          <div className="opts two">
            <button className="opt main" onClick={() => A.act({ type: 'abheben' })}><span className="hd">Abheben</span></button>
            <button className="opt main alt" onClick={() => A.act({ type: 'klopfen' })}><span className="hd">Klopfen</span></button>
          </div>
        </div>
      </div>
    );
  }
  const picking = myTurn && g.legal.some((a) => a.type === 'stapel');
  const klopfer = g.klopfer ?? g.abheber;
  return (
    <div className="mid">
      <div className="question stapelq">
        <p className="hd">{picking ? 'Such dir einen Stapel aus' : `${name(g.turn)} ${g.turn === g.seat ? 'suchst' : 'sucht'} sich einen Stapel aus`}</p>
        <p className="ca mu">{name(klopfer)} {klopfer === g.seat ? 'hast' : 'hat'} geklopft</p>
      </div>
      <div className="stapel" role="group" aria-label="Stapel">
        {g.stapelBy.map((by, i) => (
          <button
            key={i}
            className={`stp${by !== null ? ` taken zu${platz(by, g.seat)}` : ''}${picking && by === null ? ' ok' : ''}`}
            style={{ ['--i' as string]: i }}
            disabled={!picking || by !== null}
            aria-label={by === null ? `Stapel ${i + 1}` : `Stapel ${i + 1}, ${name(by)}`}
            onClick={() => A.act({ type: 'stapel', stapel: i })}
          >
            <span className="back" data-stapel={i} aria-hidden="true" />
            <span className="ca stpl">{by === null ? `Stapel ${i + 1}` : name(by)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function LastAnnouncements({ g, table, skipCall, inline }: { g: PlayerView; table: TableView; skipCall?: boolean; inline?: boolean }) {
  const recent = g.log
    .filter((l) => l.action.type !== 'karte' && l.action.type !== 'weiter' && l.action.type !== 'abheben' && l.action.type !== 'stapel')
    .filter((l) => !skipCall || (l.action.type !== 'rufen' && l.action.type !== 'solo'))
    .slice(-4);
  if (!recent.length) return null;
  if (inline) {
    return (
      <p className="ca mu">
        {recent.map((l) => `${l.seat === g.seat ? 'Du' : seatName(table.seats[l.seat])}: ${logText(l.action, l.level, l.called)}`).join(', ')}
      </p>
    );
  }
  return (
    <div className="ca mu" style={{ marginTop: 4, display: 'flex', flexDirection: 'column', gap: 2 }}>
      {recent.map((l, i) => (
        <span key={i}>
          {l.seat === g.seat ? 'Du' : seatName(table.seats[l.seat])}: {logText(l.action, l.level, l.called)}
        </span>
      ))}
    </div>
  );
}

function logText(a: Action, level?: number, called?: CardId): string {
  switch (a.type) {
    case 'abheben': return 'hebt ab';
    case 'klopfen': return 'hat geklopft';
    case 'stapel': return `nimmt Stapel ${a.stapel + 1}`;
    case 'rufen': return called ? `ruft den ${calledName(called)}` : 'ruft';
    case 'solo': return a.spiel === 'farbler' ? 'Farbler' : 'Schwarzer';
    case 'praemie': return a.praemie === 'absolut' ? 'Absolut' : a.praemie === 'pagat' ? 'Pagat ultimo' : 'Valat';
    case 'kontra': return `${KONTRA_NAMES[level ?? 1]} ${a.ziel === 'spiel' ? 'aufs Spiel' : 'auf ' + premiumName(a.ziel)}`;
    case 'weiter': return 'weiter';
    case 'karte': return cardName(a.karte);
  }
}

function redealText(g: PlayerView, table: TableView): string {
  const m = g.redealReason?.match(/Spieler (\d)/);
  if (!m) return '';
  const who = seatName(table.seats[Number(m[1])]);
  return g.redealReason!.includes('keinen Tarock') ? `${who} hat keinen Tarock.` : `${who} hat nur ein Trullstück als Tarock.`;
}

function signed(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0';
}

function EndSheet({ g, table }: { g: PlayerView; table: TableView }) {
  const A = useActions();
  const r = g.result!;
  const me = g.seat;
  const ready = table.ready.includes(me);
  const players: Seat[] = r.partner !== null ? [r.declarer, r.partner] : [r.declarer];
  const isPlayer = (s: Seat) => players.includes(s);
  const winners = ([0, 1, 2, 3] as Seat[]).filter((s) => isPlayer(s) === r.gameWon);
  const name = (s: Seat) => (s === me ? 'Du' : seatName(table.seats[s]));
  const solo = r.contract !== 'normal';
  const spiel = r.contract === 'farbler' ? 'den Farbler' : 'den Schwarzen';

  let headline: string;
  if (solo) {
    const who = name(r.declarer);
    const verb = r.declarer === me ? (r.gameWon ? 'gewinnst' : 'verlierst') : r.gameWon ? 'gewinnt' : 'verliert';
    headline = `${who} ${verb} ${spiel}`;
  } else {
    const ordered = [...winners].sort((a, b) => (a === me ? -1 : b === me ? 1 : 0));
    headline = `${ordered.map(name).join(' und ')} gewinnen`;
  }
  const winPts = r.gameWon ? r.points.spieler : r.points.gegner;
  const spielerShare = Math.round((r.points.spieler / 88) * 100);

  return (
    <div className="endview" role="dialog" aria-label="Abrechnung">
      <p className="t2 endround">Spiel {table.gameNumber + 1}</p>
      <div className="endmain pop">
        <h1 className="lt">{headline}</h1>
        <p className="mu" style={{ marginTop: 6 }}>
          {winPts} von 88 Punkten{!solo && r.partner !== null && (r.declarer === me ? `, du hast den ${g.called ? cardName(g.called) : ''} gerufen` : `, ${name(r.declarer)} hat den ${g.called ? cardName(g.called) : ''} gerufen`)}.
        </p>
        <div className="bar" role="img" aria-label={`${r.points.spieler} zu ${r.points.gegner} Punkte`}>
          <div className="bar-fill" style={{ width: `${spielerShare}%` }} />
          <div className="bar-mark" />
        </div>
        <div className="ca mu" style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
          <span style={{ fontWeight: 600, color: 'var(--ink)' }}>{solo ? name(r.declarer) : players.map(name).join(' und ')}: {r.points.spieler}</span>
          <span>Gegner: {r.points.gegner}</span>
        </div>
      </div>
      <section className="endpanel gl pop">
        <div className="card endtable-wrap">
          <table className="endtable">
            <thead>
              <tr>
                <th scope="col"><span className="ca mu">Posten</span></th>
                {table.seats.map((s, i) => (
                  <th scope="col" key={i}>
                    <span title={name(i as Seat)}>
                      <Avatar info={s} seat={i as Seat} me={i === me} />
                    </span>
                    <span className="sr">{name(i as Seat)}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.postings.map((p) => (
                <tr key={p.id}>
                  <th scope="row">
                    {p.label}
                    {(p.kontra > 0 || p.multiplier > 1) && (
                      <span className="ca mu">
                        {p.kontra > 0 && ` ${KONTRA_NAMES[p.kontra]}`}
                        {p.multiplier > 1 && ' doppelt'}
                      </span>
                    )}
                  </th>
                  {([0, 1, 2, 3] as Seat[]).map((s) => {
                    const won = (p.winner === 'spieler') === isPlayer(s);
                    const v = (solo && isPlayer(s) ? 3 : 1) * p.value * (won ? 1 : -1);
                    return <td key={s} className={`${v > 0 ? 'pos' : 'neg'}${s === me ? ' mine' : ''}`}>{signed(v)}</td>;
                  })}
                </tr>
              ))}
              <tr className="sum">
                <th scope="row">Dieses Spiel</th>
                {r.deltas.map((d, i) => (
                  <td key={i} className={`${d > 0 ? 'pos' : d < 0 ? 'neg' : ''}${i === me ? ' mine' : ''}`}>{signed(d)}</td>
                ))}
              </tr>
              <tr className="total">
                <th scope="row">Stand</th>
                {table.seats.map((_, i) => (
                  <td key={i} className={i === me ? 'mine' : ''}>{signed(table.scores[i]! + r.deltas[i]!)}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <NewFriends table={table} me={me} />
        <p className="ca mu" style={{ textAlign: 'center' }}>
          {waitingText(table, me)}
        </p>
        <button className="b bp bw" disabled={ready} onClick={() => A.next()}>
          {table.code === TUTORIAL_CODE ? 'Tutorial beenden' : ready ? 'Warte auf die anderen' : `Bereit für Spiel ${table.gameNumber + 2}`}
        </button>
      </section>
    </div>
  );
}

/** Mitspieler, die man sich noch nicht als Freund gemerkt hat */
function NewFriends({ table, me }: { table: TableView; me: Seat }) {
  const friends = useFriends();
  const others = table.seats.flatMap((s, i) =>
    s.kind === 'mensch' && i !== me && s.friendId && !friends.some((f) => f.id === s.friendId) ? [s] : [],
  );
  if (!others.length) return null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
      {others.map((s) => (
        <button key={s.friendId} className="pick sm" onClick={() => addFriend(s)}>{s.name} als Freund merken</button>
      ))}
    </div>
  );
}

/** Wer muss noch bestätigen? */
function waitingText(table: TableView, me: Seat): string {
  const open = table.seats
    .map((s, i) => ({ s, i: i as Seat }))
    .filter(({ s, i }) => s.kind === 'mensch' && !table.ready.includes(i) && i !== me);
  if (!open.length) return 'Alle anderen sind bereit';
  return `Wartet noch auf ${open.map(({ s }) => seatName(s)).join(', ')}`;
}

function Punkteblock({ table, onClose }: { table: TableView; onClose: () => void }) {
  let running = [0, 0, 0, 0];
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet pop" role="dialog" aria-label="Punkteblock" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}>
          <p className="t2" style={{ flex: 1 }}>Punkteblock</p>
          <button className="b bs" style={{ minHeight: 40 }} onClick={onClose}>Schließen</button>
        </div>
        {table.history.length === 0 ? (
          <p className="mu">Noch kein Spiel fertig.</p>
        ) : (
          <table className="pts">
            <thead>
              <tr>
                <th>Spiel</th>
                {table.seats.map((s, i) => <th key={i}>{i === table.mySeat ? 'Du' : seatName(s)}</th>)}
              </tr>
            </thead>
            <tbody>
              {table.history.map((h, n) => {
                running = running.map((v, i) => v + h.deltas[i]!);
                return (
                  <tr key={n}>
                    <td>{n + 1}. {contractName(h.contract as never)}</td>
                    {running.map((v, i) => <td key={i}>{v < 0 ? `−${-v}` : v}</td>)}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {table.doubleGamesLeft > 0 && <p className="ca mu" style={{ marginTop: 8 }}>Doppelrunde: noch {table.doubleGamesLeft} Spiele</p>}
      </div>
    </div>
  );
}


/** Leichte, gleichbleibende Schräglage pro Karte, damit der Stich natürlich aussieht. */
function tilt(id: CardId): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return ((Math.abs(h) % 9) - 4) * 1.2;
}

const TRICK_SHOW_MS = 1100;
const TRICK_COLLECT_MS = 450;
/** Der letzte Stich bleibt länger liegen, bevor die Abrechnung kommt. */
const LAST_TRICK_SHOW_MS = 2200;

/**
 * Was in der Tischmitte liegt: der laufende Stich, oder der eben fertige Stich,
 * der kurz liegen bleibt und dann zum Gewinner wandert.
 */
function useTrickDisplay(g: PlayerView | null): { cards: PlayedCard[]; winner: Seat | null; collecting: boolean } {
  const [done, setDone] = useState<{ cards: PlayedCard[]; winner: Seat; collecting: boolean } | null>(null);
  const count = useRef<number | null>(null);
  const n = g?.tricks.length ?? 0;
  // Vor dem ersten Bild, damit weder eine leere Mitte noch die Abrechnung kurz aufblitzt
  useLayoutEffect(() => {
    if (!g) return;
    const prev = count.current;
    count.current = n;
    if (prev !== null && n === prev + 1) {
      const t = g.tricks[n - 1]!;
      setDone({ cards: t.cards, winner: t.winner, collecting: false });
      const show = g.phase === 'ende' ? LAST_TRICK_SHOW_MS : TRICK_SHOW_MS;
      const a = setTimeout(() => setDone((d) => (d ? { ...d, collecting: true } : d)), show);
      const b = setTimeout(() => setDone(null), show + TRICK_COLLECT_MS);
      return () => {
        clearTimeout(a);
        clearTimeout(b);
      };
    }
    if (n < (prev ?? 0) || n === 0) setDone(null);
  }, [n]);
  if (!g) return { cards: [], winner: null, collecting: false };
  if (g.currentTrick.length > 0) return { cards: g.currentTrick, winner: null, collecting: false };
  return done ?? { cards: [], winner: null, collecting: false };
}

/** Großer Hinweis in der Mitte, sobald gerufen oder ein Solo angesagt wird. */
function useCallBanner(g: PlayerView | null, table: TableView): { title: string; sub: string; card: CardId | null } | null {
  const [banner, setBanner] = useState<{ title: string; sub: string; card: CardId | null } | null>(null);
  const seen = useRef<string | null>(null);
  const entry = g ? [...g.log].reverse().find((l) => l.action.type === 'rufen' || l.action.type === 'solo') : undefined;
  const key = entry && g ? `${table.gameNumber}-${g.log.indexOf(entry)}` : null;
  useEffect(() => {
    if (!g || !entry || !key || key === seen.current) return;
    const first = seen.current === null && g.phase === 'spiel';
    seen.current = key;
    if (first) return; // beim Neuladen mitten im Spiel nicht wiederholen
    const me = entry.seat === g.seat;
    if (me) return; // die eigene Ansage muss man nicht erklärt bekommen
    const who = me ? 'Du' : seatName(table.seats[entry.seat]);
    let next: { title: string; sub: string; card: CardId | null };
    if (entry.action.type === 'rufen' && entry.called) {
      const c = cardName(entry.called);
      next = {
        title: `${who} ${me ? 'rufst' : 'ruft'} den ${calledName(entry.called)}`,
        sub: me
          ? `Wer den ${c} hat, spielt geheim mit dir.`
          : g.hand.includes(entry.called)
            ? `Du hast den ${c}: du spielst mit ${who}. Verrat es nicht!`
            : `Wer den ${c} hat, spielt geheim mit ${who}.`,
        card: entry.called,
      };
    } else if (entry.action.type === 'solo') {
      const spiel = entry.action.spiel === 'farbler' ? 'einen Farbler' : 'einen Schwarzen';
      next = { title: `${who} ${me ? 'spielst' : 'spielt'} ${spiel}`, sub: me ? 'Allein gegen die drei anderen.' : `${who} spielt allein gegen alle.`, card: null };
    } else return;
    setBanner(next);
    const t = setTimeout(() => setBanner(null), 3200);
    return () => clearTimeout(t);
  }, [key]);
  return banner;
}

/** Letzte Ansage eines Spielers als Sprechblase, solange die Ansagen laufen und kurz danach. */
function saying(g: PlayerView, seat: Seat): { text: string; key: string; strong: boolean } | null {
  const announcing = g.phase === 'rufen' || g.phase === 'ansage' || g.phase === 'abheben' || g.phase === 'stapel';
  const justStarted = g.phase === 'spiel' && g.tricks.length === 0 && g.currentTrick.length === 0;
  if (!announcing && !justStarted) return null;
  for (let i = g.log.length - 1; i >= 0; i--) {
    const l = g.log[i]!;
    if (l.seat !== seat || l.action.type === 'karte' || l.action.type === 'stapel') continue;
    // Abheben ist nur kurz eine Sprechblase wert, solange noch niemand angesagt hat
    if (l.action.type === 'abheben' && g.phase !== 'rufen') return null;
    if (l.action.type === 'klopfen' && g.phase !== 'stapel' && g.phase !== 'rufen') return null;
    if (justStarted && l.action.type === 'weiter') return null;
    const dagegen = l.action.type === 'praemie' && g.announcements.some((a) => a.by === seat && a.party === 'gegner' && a.kind === (l.action as { praemie: string }).praemie);
    return { text: sayText(l.action, l.level, l.called, dagegen), key: `${i}`, strong: l.action.type !== 'weiter' };
  }
  return null;
}

/** Karten rücken sanft zusammen, wenn eine Karte aus der Hand gespielt wird (FLIP). */
function useFlip(hand: CardId[]) {
  const ref = useRef<HTMLDivElement>(null);
  const prev = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const next = new Map<string, number>();
    el.querySelectorAll<HTMLElement>('[data-card]').forEach((b) => {
      const id = b.dataset.card!;
      const x = b.getBoundingClientRect().left;
      next.set(id, x);
      const old = prev.current.get(id);
      if (old !== undefined && Math.abs(old - x) > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        b.animate([{ translate: `${old - x}px 0` }, { translate: '0 0' }], { duration: 260, easing: 'cubic-bezier(.23,1,.32,1)' });
      }
    });
    prev.current = next;
  }, [hand.join(',')]);
  return ref;
}
