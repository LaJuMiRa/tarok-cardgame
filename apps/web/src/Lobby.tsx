import { useEffect, useRef, useState } from 'react';
import { DEFAULT_RULES, type BotLevel, type RuleOptions, type Seat } from '@tarok/engine';
import type { SeatInfo, TableView } from '../../server/src/protocol';
import { send } from './net';
import { addFriend, useFriends } from './profile';

const RULE_TOGGLES: { key: keyof RuleOptions; label: string }[] = [
  { key: 'klopfen', label: 'Klopfen statt Abheben erlaubt' },
  { key: 'doppelrunde', label: 'Doppelrunde nach Mondfang' },
  { key: 'soloUeberbietenAlle', label: 'Jeder darf mit einem Solo überbieten' },
  { key: 'farblerTarockzwang', label: 'Tarockzwang beim Farbler, die Farbe sticht' },
  { key: 'absolutVerfehltVerliertSpiel', label: 'Verfehltes Absolut verliert auch das Spiel' },
  { key: 'valatHebtPraemienAuf', label: 'Valat hebt andere Prämien auf' },
];

const LEVELS: [BotLevel, string][] = [['leicht', 'Leicht'], ['mittel', 'Mittel'], ['stark', 'Stark']];
/** Die Figur zeigt die Stärke: Bube, Dame, König. Jeder Platz hat seine eigene Farbe. */
const FIGUR: Record<BotLevel, string> = { leicht: 'B', mittel: 'D', stark: 'K' };
const FARBE = ['herz', 'kreuz', 'pik', 'karo'] as const;
const bild = (name: string) => `/warteraum/${name}.svg`;

export function Lobby({ table, error }: { table: TableView; error: string | null }) {
  const friends = useFriends();
  const { isHost, mySeat, seats } = table;
  const [copied, setCopied] = useState(false);
  const [openSeat, setOpenSeat] = useState<Seat | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  // Neue Bots bekommen die zuletzt gewählte Stärke
  const [level, setLevel] = useState<BotLevel>('mittel');
  const free = seats.flatMap((s, i) => (s.kind === 'frei' ? [i as Seat] : []));
  const custom = RULE_TOGGLES.some((r) => table.rules[r.key] !== DEFAULT_RULES[r.key]);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(t);
  }, [copied]);

  useEffect(() => {
    if (openSeat === null) return;
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setOpenSeat(null);
    addEventListener('keydown', close);
    return () => removeEventListener('keydown', close);
  }, [openSeat]);

  const invite = async () => {
    const url = `${location.origin}/t/${table.code}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Tarok', text: 'Komm an meinen Tarok-Tisch', url });
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      /* Kopieren nicht erlaubt: der Code steht groß daneben */
    }
  };

  const setBot = (seat: Seat, l: BotLevel | null) => {
    if (l) setLevel(l);
    send({ t: 'bot', seat, level: l });
  };
  /** Freie Plätze bekommen Bots, dann geht es los. */
  const start = () => {
    for (const seat of free) send({ t: 'bot', seat, level });
    send({ t: 'start' });
  };

  // Man selbst sitzt links außen, die anderen daneben in Spielreihenfolge
  const order = [0, 1, 2, 3].map((n) => ((n + (mySeat ?? 0)) % 4) as Seat);

  return (
    <main className="lobby">
      <section className="lb-stage" aria-label="Tisch">
        <div className="lb-deko" aria-hidden="true">
          <img className="lb-uhr" src={bild('uhr')} alt="" draggable={false} />
          <img className="lb-b1" src={bild('bild-1')} alt="" draggable={false} />
          <img className="lb-b2" src={bild('bild-21')} alt="" draggable={false} />
          <img className="lb-b3" src={bild('bild-16')} alt="" draggable={false} />
        </div>
        <div className="lb-wand" aria-hidden="true" />
        <button className="backb lb-back" onClick={() => send({ t: 'leave' })}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
          Verlassen
        </button>
        <div className="lb-mid">
          <div className="lb-tafel">
            <span>Dein Tisch</span>
            <p className="lb-code" aria-label={`Tisch-Code ${table.code}`}>{table.code}</p>
          </div>
          <button className={`lb-invite${copied ? ' done' : ''}`} onClick={invite}>
            <span className="lb-face" aria-hidden={copied}>Einladen</span>
            <span className="lb-face lb-ok" aria-hidden={!copied}>Link kopiert</span>
          </button>
        </div>
        <Tisch seats={order.map((i) => seats[i]!)} />
        {openSeat !== null && <div className="lb-catch" aria-hidden="true" onClick={() => setOpenSeat(null)} />}
        <div className="lb-bank">
          {order.map((seat) => {
            const s = seats[seat]!;
            return (
              <Platz
                key={seat}
                s={s}
                seat={seat}
                mine={seat === mySeat}
                isHost={isHost}
                open={openSeat === seat}
                friend={s.kind === 'mensch' && friends.some((f) => f.id === s.friendId)}
                onOpen={() => setOpenSeat(openSeat === seat ? null : seat)}
                onClose={() => setOpenSeat(null)}
                onFree={() => (isHost ? setBot(seat, level) : send({ t: 'sit', seat }))}
                onLevel={(l) => setBot(seat, l)}
              />
            );
          })}
        </div>
      </section>

      <div className="lb-side">
        {isHost ? (
          <button className="b bp bw" onClick={start}>
            {free.length === 0 ? 'Partie starten' : free.length === 1 ? 'Mit einem Bot starten' : `Mit ${free.length} Bots starten`}
          </button>
        ) : (
          <p className="mu lb-wait">Gleich geht es los</p>
        )}
        {error && <p className="err">{error}</p>}
        <section className="lb-rules">
          <button className="lb-rh" aria-expanded={rulesOpen} onClick={() => setRulesOpen(!rulesOpen)}>
            <span className="hd">Hausregeln</span>
            <span className="ca mu">{custom ? 'Angepasst' : 'Standard'}</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
          </button>
          <div className="lb-rw" data-open={rulesOpen} inert={!rulesOpen}>
            <div>
              {RULE_TOGGLES.map((r) => (
                <div className="lb-rule" key={r.key}>
                  <span id={`r-${r.key}`}>{r.label}</span>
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
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

/** Der Wirtshaustisch vor der Bank. Wer sitzt, hat Karten vor sich liegen. */
function Tisch({ seats }: { seats: SeatInfo[] }) {
  return (
    <div className="lb-tisch" aria-hidden="true">
      <svg className="lb-platte" viewBox="0 0 1000 100" preserveAspectRatio="none">
        <path className="lb-holz" d="M0 100L70 0H930L1000 100Z" />
        <path className="lb-fuge" d="M56 22H944M40 46H960M22 72H978" />
        <path className="lb-maser" d="M110 10q30 6 70 -1M330 33q30 6 80 -1M560 12q40 6 90 -1M760 58q30 7 80 -1M180 60q40 7 90 0M470 85q40 7 100 -1M850 34q20 5 50 0" />
      </svg>
      <div className="lb-kante" />
      <div className="lb-front" />
      <div className="lb-sachen">
        {seats.map((s, i) => (
          <span key={i} data-on={s.kind !== 'frei'}>
            <span className="lb-fan"><i /><i /><i /><i /></span>
            {i < 3 && <img className="lb-krug" src={bild('krug')} alt="" draggable={false} />}
          </span>
        ))}
      </div>
    </div>
  );
}

interface PlatzProps {
  s: SeatInfo;
  seat: Seat;
  mine: boolean;
  isHost: boolean;
  open: boolean;
  friend: boolean;
  onOpen: () => void;
  onClose: () => void;
  onFree: () => void;
  onLevel: (l: BotLevel | null) => void;
}

/** Ein Platz am Tisch. Ein Bot öffnet beim Antippen seine Stärke. */
function Platz({ s, seat, mine, isHost, open, friend, onOpen, onClose, onFree, onLevel }: PlatzProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const pick = (l: BotLevel | null) => {
    onLevel(l);
    onClose();
    trigger.current?.focus({ preventScroll: true });
  };
  const figur = s.kind === 'bot' ? `${FARBE[seat]}-${FIGUR[s.level]}` : s.kind === 'mensch' ? `gast-${seat}` : null;
  const face = (
    <span className="lb-fig" aria-hidden="true">
      <img className="lb-sessel" src={bild('sessel')} alt="" draggable={false} />
      {figur && (
        // key: Wer neu kommt oder die Stärke wechselt, taucht hinter dem Tisch auf
        <picture key={figur}>
          {s.kind === 'mensch' && <source media="(max-width: 699px), (max-height: 540px)" srcSet={bild(`gast-schmal-${seat}`)} />}
          <img className="lb-wer" src={bild(figur)} alt="" draggable={false} />
        </picture>
      )}
    </span>
  );
  const label = LEVELS.find(([l]) => s.kind === 'bot' && l === s.level)?.[1];
  return (
    <div className="lb-seat" data-open={open}>
      {s.kind === 'frei' ? (
        <button className="lb-btn" onClick={onFree} aria-label={isHost ? 'Bot hinsetzen' : 'Hier hinsetzen'}>
          {face}
          <span className="lb-plus">{isHost ? '+ Bot' : 'Hierher'}</span>
        </button>
      ) : s.kind === 'bot' && isHost ? (
        <button ref={trigger} className="lb-btn" onClick={onOpen} aria-haspopup="menu" aria-expanded={open}>
          {face}
          <span className="lb-tag">
            <span className="lb-nm">{s.name}</span>
            <span className="lb-lv">
              {label}
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg>
            </span>
          </span>
        </button>
      ) : (
        <div className="lb-btn">
          {face}
          <span className="lb-tag">
            <span className="lb-nm">{mine ? 'Du' : s.name}</span>
            {s.kind === 'bot' && <span className="lb-lv">{label}</span>}
            {s.kind === 'mensch' && !s.connected && <span className="lb-lv">Offline</span>}
            {s.kind === 'mensch' && s.connected && !mine && s.friendId && (friend
              ? <span className="lb-lv">Freund</span>
              : <button className="lb-lv lb-merk" onClick={() => addFriend(s)}>Merken</button>)}
          </span>
        </div>
      )}
      {isHost && !mine && (
        <div className="lb-pop" role="menu" aria-label="Bot-Stärke" data-open={open} inert={!open}>
          {LEVELS.map(([l, text]) => (
            <button key={l} role="menuitemradio" aria-checked={s.kind === 'bot' && s.level === l} className="mi" onClick={() => pick(l)}>
              <span className="lb-kopf" style={{ backgroundImage: `url(${bild(`${FARBE[seat]}-${FIGUR[l]}`)})` }} aria-hidden="true" />
              {text}
            </button>
          ))}
          <button role="menuitem" className="mi lb-weg" onClick={() => pick(null)}>Entfernen</button>
        </div>
      )}
    </div>
  );
}
