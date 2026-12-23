import { useEffect, useState } from 'react';
import type { BotLevel, RuleOptions, Seat } from '@tarok/engine';
import type { TableView } from '../../server/src/protocol';
import { send } from './net';
import { addFriend, useFriends } from './profile';
import { Avatar } from './ui';

const RULE_TOGGLES: { key: keyof RuleOptions; label: string }[] = [
  { key: 'klopfen', label: 'Klopfen statt Abheben erlaubt' },
  { key: 'doppelrunde', label: 'Doppelrunde nach Mondfang' },
  { key: 'soloUeberbietenAlle', label: 'Jeder darf mit einem Solo überbieten' },
  { key: 'absolutVerfehltVerliertSpiel', label: 'Verfehltes Absolut verliert auch das Spiel' },
  { key: 'valatHebtPraemienAuf', label: 'Valat hebt andere Prämien auf' },
];

export function Lobby({ table, error }: { table: TableView; error: string | null }) {
  const friends = useFriends();
  const mySeat = table.mySeat;
  const me = mySeat !== null ? table.seats[mySeat] : null;
  const isHost = table.isHost;
  const link = `${location.origin}/t/${table.code}`;
  const full = table.seats.every((s) => s.kind !== 'frei');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(t);
  }, [copied]);

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Tarok', text: 'Komm an meinen Tarok-Tisch', url: link });
        return;
      } catch {
        /* abgebrochen */
      }
    }
    await navigator.clipboard?.writeText(link);
    setCopied(true);
  };

  const setBot = (seat: Seat, level: BotLevel | null) => send({ t: 'bot', seat, level });

  return (
    <main className="lobby">
      <header className="lb-head lb-in" style={{ ['--i' as string]: 0 }}>
        <button className="backb" onClick={() => send({ t: 'leave' })}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
          Verlassen
        </button>
      </header>

      <section className="lb-code lb-in" style={{ ['--i' as string]: 1 }}>
        <div>
          <p className="ca mu">Tisch-Code</p>
          <p className="lb-codev">{table.code}</p>
        </div>
        <button className={`b bs lb-share${copied ? ' done' : ''}`} onClick={share} aria-live="polite">
          <span className="lb-sl" aria-hidden={copied}>
            <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M7 8l5-5 5 5M5 12v8h14v-8" /></svg>
            Einladen
          </span>
          <span className="lb-sl lb-ok" aria-hidden={!copied}>
            <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            Link kopiert
          </span>
        </button>
      </section>

      <section className="lb-seats lb-in" style={{ ['--i' as string]: 2 }} aria-label="Plätze">
        {table.seats.map((s, i) => {
          const seat = i as Seat;
          const other = s.kind === 'mensch' && seat !== mySeat && !!s.friendId;
          const friend = other && !!s.friendId && friends.some((f) => f.id === s.friendId);
          const who = s.kind === 'frei' ? 'frei' : s.kind === 'bot' ? `bot-${s.name}` : `m-${s.name}`;
          return (
            <div className={`lb-seat card${s.kind === 'frei' ? ' free' : ''}${seat === mySeat ? ' mine' : ''}`} key={i}>
              <div className="lb-who" key={who}>
                {s.kind === 'frei' ? (
                  <span className="av lb-empty" aria-hidden="true" />
                ) : (
                  <Avatar info={s} seat={seat} me={seat === mySeat} />
                )}
                <div className="lb-name">
                  <div className="hd">{s.kind === 'frei' ? 'Freier Platz' : seat === mySeat ? 'Du' : s.name}</div>
                  <div className="ca mu">
                    {s.kind === 'bot' ? `Bot, ${s.level}` : s.kind === 'mensch' ? (s.connected ? (seat === mySeat ? s.name : 'ist da') : 'nicht verbunden') : 'wartet auf jemanden'}
                  </div>
                </div>
                {other && (friend ? (
                  <span className="tag info">Freund</span>
                ) : (
                  <button className="pick sm" onClick={() => addFriend(s)}>Merken</button>
                ))}
              </div>
              {isHost && s.kind !== 'mensch' && (
                <div className="lb-bot" role="group" aria-label={s.kind === 'bot' ? 'Bot-Stärke' : 'Bot hinsetzen'}>
                  {(['leicht', 'mittel', 'stark'] as BotLevel[]).map((l) => (
                    <button key={l} className="pick sm" aria-pressed={s.kind === 'bot' && s.level === l} onClick={() => setBot(seat, s.kind === 'bot' && s.level === l ? null : l)}>
                      {l === 'leicht' ? 'Leicht' : l === 'mittel' ? 'Mittel' : 'Stark'}
                    </button>
                  ))}
                </div>
              )}
              {s.kind === 'frei' && !isHost && (
                <button className="pick sm lb-sit" onClick={() => send({ t: 'sit', seat })}>Hierher setzen</button>
              )}
            </div>
          );
        })}
      </section>

      <section className="card lb-rules lb-in" style={{ ['--i' as string]: 3 }}>
        <div className="row"><span className="hd">Hausregeln</span></div>
        {RULE_TOGGLES.map((r) => (
          <div className="row" key={r.key}>
            <span style={{ flex: 1 }} id={`r-${r.key}`}>{r.label}</span>
            <button
              className="tg"
              role="switch"
              aria-labelledby={`r-${r.key}`}
              aria-checked={Boolean(table.rules[r.key])}
              disabled={!isHost}
              onClick={() => send({ t: 'rules', rules: { [r.key]: !table.rules[r.key] } })}
            >
              <i />
            </button>
          </div>
        ))}
      </section>

      <div className="lb-go lb-in" style={{ ['--i' as string]: 4 }}>
        {isHost ? (
          <button className="b bp bw" disabled={!full} onClick={() => send({ t: 'start' })}>
            <span key={full ? 'go' : 'wait'} className="lb-gol">{full ? 'Partie starten' : 'Erst alle Plätze besetzen'}</span>
          </button>
        ) : (
          <p className="mu" style={{ textAlign: 'center' }}>Warte, bis der Tisch gestartet wird.</p>
        )}
        {error && <p className="err">{error}</p>}
      </div>
    </main>
  );
}
