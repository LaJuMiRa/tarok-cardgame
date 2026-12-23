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
  };

  const setBot = (seat: Seat, level: BotLevel | null) => send({ t: 'bot', seat, level });

  return (
    <main className="page">
      <div>
        <p className="ca mu">Tisch-Code</p>
        <p className="code">{table.code}</p>
      </div>
      <button className="b bs bw" onClick={share}>
        Einladungslink teilen
      </button>

      <section className="card">
        {table.seats.map((s, i) => {
          const seat = i as Seat;
          const other = s.kind === 'mensch' && seat !== mySeat && !!s.friendId;
          const friend = other && !!s.friendId && friends.some((f) => f.id === s.friendId);
          return (
            <div className="row" key={i}>
              <Avatar info={s} seat={seat} me={seat === mySeat} />
              <div style={{ flex: 1 }}>
                <div className="hd">{s.kind === 'frei' ? 'Freier Platz' : s.name}{seat === mySeat ? ' (du)' : ''}</div>
                <div className="ca mu">
                  {s.kind === 'bot' ? `Bot, ${s.level}` : s.kind === 'mensch' ? (s.connected ? 'da' : 'nicht verbunden') : 'wartet auf jemanden'}
                </div>
              </div>
              {isHost && s.kind !== 'mensch' && (
                <div style={{ display: 'flex', gap: 4, alignItems: 'center' }} role="group" aria-label="Bot-Stärke">
                  <span className="ca mu" style={{ marginRight: 2 }}>Bot</span>
                  {(['leicht', 'mittel', 'stark'] as BotLevel[]).map((l) => (
                    <button key={l} className="pick sm" aria-pressed={s.kind === 'bot' && s.level === l} onClick={() => setBot(seat, s.kind === 'bot' && s.level === l ? null : l)}>
                      {l[0]!.toUpperCase() + l.slice(1)}
                    </button>
                  ))}
                </div>
              )}
              {other && (friend ? (
                <span className="tag info">Freund</span>
              ) : (
                <button className="pick sm" onClick={() => addFriend(s)}>Als Freund merken</button>
              ))}
              {s.kind === 'frei' && !isHost && (
                <button className="pick" onClick={() => send({ t: 'sit', seat })}>Hierher</button>
              )}
            </div>
          );
        })}
      </section>

      <section className="card">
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

      {isHost ? (
        <button className="b bp bw" disabled={!full} onClick={() => send({ t: 'start' })}>
          {full ? 'Partie starten' : 'Freie Plätze mit Bots füllen'}
        </button>
      ) : (
        <p className="mu" style={{ textAlign: 'center' }}>Warte, bis der Tisch gestartet wird.</p>
      )}
      {error && <p className="err">{error}</p>}
      <button className="b bs bw" onClick={() => send({ t: 'leave' })}>Tisch verlassen</button>
    </main>
  );
}
