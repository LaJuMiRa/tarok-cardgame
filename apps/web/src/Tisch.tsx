import { useEffect, useMemo, useRef, useState } from 'react';
import { Action, cardName, PlayedCard, PlayerView, Seat } from '@tarok/engine';
import { EMOTES, TableView } from '../../server/src/protocol';
import { actionHint, actionLabel, contractName, KONTRA_NAMES, premiumName } from './labels';
import { Emote, send } from './net';
import { Avatar, CardImg, seatName } from './ui';

const POS = ['me', 'right', 'top', 'left'] as const;

function rel(seat: Seat, me: Seat): number {
  return (seat - me + 4) % 4;
}

export function Tisch({ table, emotes, error }: { table: TableView; emotes: Emote[]; error: string | null }) {
  const g = table.game;
  const me = table.mySeat;
  const [menu, setMenu] = useState<null | 'main' | 'emote'>(null);
  const [sheet, setSheet] = useState<null | 'punkte'>(null);
  const lastTrick = useLastTrick(g);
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
        <button className="b bs" onClick={() => send({ t: 'leave' })}>Zurück</button>
      </main>
    );
  }

  const myTurn = g.turn === me && g.legal.length > 0;
  const playable = new Set(g.legal.flatMap((a) => (a.type === 'karte' ? [a.karte] : [])));
  const trickCards: PlayedCard[] = g.currentTrick.length ? g.currentTrick : lastTrick ?? [];
  const trickNo = Math.min(g.tricks.length + (g.currentTrick.length ? 1 : 0), 10) || 1;
  const tricksBy = (s: Seat) => g.tricks.filter((t) => t.winner === s).length;

  return (
    <div className="table">
      <div className="rotate">
        <p className="t2">Bitte quer halten</p>
        <p className="mu">Am Tisch spielt man im Querformat.</p>
      </div>

      <div className="tinfo">
        <div className="hd" style={{ lineHeight: '22px' }}>
          {g.phase === 'spiel' || g.phase === 'ende' ? `Stich ${trickNo} von 10` : g.phase === 'rufen' ? 'Rufen' : 'Ansagen'}
        </div>
        <div className="ca mu">
          {g.phase === 'rufen' ? `${seatName(table.seats[g.vorhand])} ist Vorhand` : contractLine(g)}
          {g.multiplier > 1 && ', Doppelrunde'}
        </div>
      </div>

      <div className="tmenu">
        <button className="gb gl" aria-label="Menü" aria-haspopup="menu" aria-expanded={!!menu} onClick={() => setMenu(menu ? null : 'main')}>
          <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" /></svg>
        </button>
        {menu && (
          <div className="gl pop menu" role="menu">
            {menu === 'main' ? (
              <>
                <button role="menuitem" className="mi" onClick={() => setMenu('emote')}>Spruch schicken</button>
                <button role="menuitem" className="mi" onClick={() => { setSheet('punkte'); setMenu(null); }}>Punkteblock</button>
                <div style={{ height: 1, background: 'var(--hl)', margin: '4px 8px' }} />
                <button role="menuitem" className="mi" style={{ color: 'var(--danger)' }} onClick={() => send({ t: 'leave' })}>Tisch verlassen</button>
              </>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: 6 }}>
                {EMOTES.map((e) => (
                  <button key={e} className="pick" onClick={() => { send({ t: 'emote', text: e }); setMenu(null); }}>{e}</button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {[1, 2, 3, 0].map((r) => {
        const seat = ((me + r) % 4) as Seat;
        const info = table.seats[seat];
        const emote = emotes.filter((e) => e.seat === seat && Date.now() - e.at < 4000).pop();
        return (
          <div key={seat} className={`opp ${POS[r]}`}>
            {emote && <span className="bubble pop">{emote.text}</span>}
            <Avatar info={info} seat={seat} me={seat === me} turn={g.turn === seat && g.phase !== 'ende'} />
            <div>
              <div className="hd" style={{ lineHeight: '20px' }}>
                {seat === me ? 'Du' : seatName(info)}
                {info?.kind === 'mensch' && !info.connected && <span className="ca mu"> (weg)</span>}
              </div>
              <div className="ca mu tags" style={{ display: 'flex', gap: 4, alignItems: 'center', justifyContent: r === 1 || r === 0 ? 'flex-end' : 'flex-start' }}>
                {seat === me && myTurn && g.phase === 'spiel'
                  ? 'Du bist dran'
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

      <div className="trick" aria-label="Stich">
        {trickCards.map((p) => (
          <CardImg key={p.card} id={p.card} className={`pos${rel(p.seat, me)}`} />
        ))}
      </div>

      {(g.phase === 'rufen' || g.phase === 'ansage') && myTurn && <AnnouncePanel g={g} table={table} />}
      {(g.phase === 'rufen' || g.phase === 'ansage') && !myTurn && (
        <div className="question">
          <p className="ca mu">{seatName(table.seats[g.turn])} ist dran</p>
          <LastAnnouncements g={g} table={table} />
        </div>
      )}

      <div className="hand" role="group" aria-label="Deine Karten">
        {g.hand.map((c) => {
          const ok = myTurn && playable.has(c);
          const dim = myTurn && g.phase === 'spiel' && !ok;
          return (
            <button
              key={c}
              className={`hc${ok ? ' ok' : ''}${dim ? ' no' : ''}`}
              disabled={!ok}
              aria-label={cardName(c)}
              onClick={() => send({ t: 'action', action: { type: 'karte', karte: c } })}
            >
              <CardImg id={c} />
            </button>
          );
        })}
      </div>

      {g.phase === 'ende' && g.result && <EndSheet g={g} table={table} />}
      {g.phase === 'neugeben' && (
        <div className="overlay">
          <div className="sheet pop">
            <p className="t2">Zusammengeworfen</p>
            <p className="mu">{redealText(g, table)} Es wird neu gegeben.</p>
          </div>
        </div>
      )}
      {sheet === 'punkte' && <Punkteblock table={table} onClose={() => setSheet(null)} />}
      {error && (
        <p className="err" style={{ position: 'absolute', left: 20, bottom: 'calc(var(--card-w) * 1.786 * .58 + 16px)', zIndex: 9 }}>{error}</p>
      )}
    </div>
  );
}

/** Hält den zuletzt vollständigen Stich kurz sichtbar, bevor er abgeräumt wird. */
function useLastTrick(g: PlayerView | null): PlayedCard[] | null {
  const [shown, setShown] = useState<PlayedCard[] | null>(null);
  const count = useRef(0);
  useEffect(() => {
    if (!g) return;
    if (g.tricks.length > count.current) {
      count.current = g.tricks.length;
      setShown(g.tricks[g.tricks.length - 1]!.cards);
      const t = setTimeout(() => setShown(null), 1400);
      return () => clearTimeout(t);
    }
    // Neues Spiel: alten Stich nicht mehr zeigen
    count.current = g.tricks.length;
    setShown(null);
  }, [g?.tricks.length]);
  if (g && g.currentTrick.length > 0) return null;
  return shown;
}

function contractLine(g: PlayerView): string {
  const parts = [contractName(g.contract)];
  if (g.contract === 'normal' && g.called) parts.push(`${cardName(g.called)} gerufen`);
  const k = g.kontra['spiel'] ?? 0;
  if (k) parts.push(KONTRA_NAMES[k]!);
  return parts.join(', ');
}

function seatTags(g: PlayerView, seat: Seat): { text: string; cls: string }[] {
  const tags: { text: string; cls: string }[] = [];
  if (g.phase !== 'rufen') {
    if (seat === g.declarer) tags.push({ text: g.contract === 'normal' ? 'Rufer' : 'Solist', cls: 'info' });
    if (g.partner === seat && seat !== g.seat) tags.push({ text: 'Partner', cls: 'info' });
    if (g.partner === seat && seat === g.seat) tags.push({ text: 'gerufen', cls: 'info' });
  }
  for (const a of g.announcements) if (a.by === seat) tags.push({ text: premiumName(a.id), cls: 'res' });
  for (const l of g.log) {
    if (l.seat === seat && l.action.type === 'kontra') tags.push({ text: KONTRA_NAMES[l.level ?? 1]!, cls: 'dan' });
  }
  return tags;
}

function AnnouncePanel({ g, table }: { g: PlayerView; table: TableView }) {
  const question =
    g.phase === 'rufen'
      ? g.legal.some((a) => a.type === 'rufen')
        ? 'Du bist Vorhand. Was spielst du?'
        : 'Du hast XX bis XVI und musst allein spielen.'
      : 'Deine Ansage';
  const sorted = useMemo(() => {
    const order = { weiter: 0, rufen: 0, solo: 1, praemie: 2, kontra: 3, karte: 4 } as const;
    return [...g.legal].sort((a, b) => order[a.type] - order[b.type]);
  }, [g.legal]);
  return (
    <>
      <div className="question">
        <p className="t2">{question}</p>
        <LastAnnouncements g={g} table={table} />
      </div>
      <div className="panel gl pop" role="group" aria-label="Ansage">
        {sorted.map((a: Action, i) => (
          <button key={i} className="opt" onClick={() => send({ t: 'action', action: a })}>
            <span className="hd">{actionLabel(a, g)}</span>
            {actionHint(a) && <small>{actionHint(a)}</small>}
          </button>
        ))}
      </div>
    </>
  );
}

function LastAnnouncements({ g, table }: { g: PlayerView; table: TableView }) {
  const recent = g.log.filter((l) => l.action.type !== 'karte').slice(-3);
  if (!recent.length) return null;
  return (
    <div className="ca mu" style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 2 }}>
      {recent.map((l, i) => (
        <span key={i}>
          {l.seat === g.seat ? 'Du' : seatName(table.seats[l.seat])}: {logText(l.action, l.level)}
        </span>
      ))}
    </div>
  );
}

function logText(a: Action, level?: number): string {
  switch (a.type) {
    case 'rufen': return 'ruft';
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
  const r = g.result!;
  const me = g.seat;
  const myDelta = r.deltas[me]!;
  const ready = table.ready.includes(me);
  const party = (seat: Seat) => (seat === r.declarer || seat === r.partner ? 'spieler' : 'gegner');
  return (
    <div className="overlay">
      <div className="sheet pop" role="dialog" aria-label="Abrechnung">
        <p className="t2">{myDelta > 0 ? 'Gewonnen' : myDelta < 0 ? 'Verloren' : 'Unentschieden'} ({signed(myDelta)})</p>
        <p className="mu" style={{ marginBottom: 12 }}>
          {contractName(r.contract)} von {seatName(table.seats[r.declarer])}
          {r.partner !== null && ` mit ${seatName(table.seats[r.partner])}`}: {r.points.spieler} zu {r.points.gegner} Punkte
        </p>
        <table className="pts">
          <thead>
            <tr>
              <th>Posten</th>
              <th>Wert</th>
              {table.seats.map((s, i) => <th key={i}>{i === me ? 'Du' : seatName(s)}</th>)}
            </tr>
          </thead>
          <tbody>
            {r.postings.map((p) => (
              <tr key={p.id}>
                <td>
                  {p.label}
                  {p.kontra > 0 && `, ${KONTRA_NAMES[p.kontra]}`}
                  {p.multiplier > 1 && ', doppelt'}
                </td>
                <td>{p.value}</td>
                {[0, 1, 2, 3].map((s) => {
                  const isPlayer = party(s as Seat) === 'spieler';
                  const won = (p.winner === 'spieler') === isPlayer;
                  const v = (r.contract !== 'normal' && isPlayer ? 3 : 1) * p.value * (won ? 1 : -1);
                  return <td key={s} className={v > 0 ? 'pos' : 'neg'}>{signed(v)}</td>;
                })}
              </tr>
            ))}
            <tr>
              <td className="hd">Summe</td>
              <td />
              {r.deltas.map((d, i) => <td key={i} className={`hd ${d > 0 ? 'pos' : d < 0 ? 'neg' : ''}`}>{signed(d)}</td>)}
            </tr>
          </tbody>
        </table>
        <div style={{ display: 'flex', gap: 10, marginTop: 16, alignItems: 'center' }}>
          <button className="b bp" disabled={ready} onClick={() => send({ t: 'next' })}>
            {ready ? 'Warte auf die anderen' : 'Nächstes Spiel'}
          </button>
          <span className="ca mu">Stand: {signed(table.scores[me]! + myDelta)}</span>
        </div>
      </div>
    </div>
  );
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

