import {
  Action, applyAction, BotLevel, chooseBotAction, IllegalActionError, MatchState, newMatch, nextGame,
  RuleOptions, Seat, viewFor, withRules,
} from '@tarok/engine';
import { Look, SeatInfo, TableView } from './protocol.js';

const BOT_NAMES: Record<BotLevel, string[]> = {
  leicht: ['Franzi', 'Poldi', 'Resi', 'Hansi'],
  mittel: ['Ferdl', 'Gusti', 'Mitzi', 'Schurl'],
  stark: ['Hofrat', 'Vroni', 'Pepi', 'Fritzi'],
};

export interface TableEvents {
  changed(table: Table): void;
}

/** Alles, was man braucht, um einen Tisch später weiterzuspielen (reine Daten). */
export interface TableSnapshot {
  code: string;
  hostId: string;
  rules: RuleOptions;
  seats: SeatInfo[];
  match: MatchState | null;
  ready: Seat[];
  seed: number;
  botDelayMs: number;
}

/** Ein privater Tisch. Der Server ist die einzige Instanz, die alle Karten kennt. */
export class Table {
  readonly code: string;
  hostId: string;
  rules: RuleOptions;
  seats: SeatInfo[] = [{ kind: 'frei' }, { kind: 'frei' }, { kind: 'frei' }, { kind: 'frei' }];
  match: MatchState | null = null;
  ready = new Set<Seat>();
  private botTimer: ReturnType<typeof setTimeout> | null = null;
  private seed: number;

  constructor(code: string, hostId: string, private events: TableEvents, opts: { rules?: Partial<RuleOptions>; seed?: number; botDelayMs?: number } = {}) {
    this.code = code;
    this.hostId = hostId;
    this.rules = withRules(opts.rules);
    this.seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
    this.botDelayMs = opts.botDelayMs ?? 900;
  }
  botDelayMs: number;

  snapshot(): TableSnapshot {
    const { code, hostId, rules, seats, match, seed, botDelayMs } = this;
    return { code, hostId, rules, seats, match, ready: [...this.ready], seed, botDelayMs };
  }

  static restore(s: TableSnapshot, events: TableEvents): Table {
    const t = new Table(s.code, s.hostId, events, { rules: s.rules, seed: s.seed, botDelayMs: s.botDelayMs });
    t.seats = s.seats;
    t.match = s.match;
    t.ready = new Set(s.ready);
    return t;
  }

  /** Nach dem Wiederherstellen: wer ist wirklich noch verbunden? */
  syncConnected(present: Set<string>): void {
    for (const s of this.seats) if (s.kind === 'mensch') s.connected = present.has(s.playerId);
  }

  /** Ist nach dem Wiederherstellen ein Bot am Zug, spielt er weiter. */
  resume(): void {
    this.scheduleBot();
  }

  seatOf(playerId: string): Seat | null {
    const i = this.seats.findIndex((s) => s.kind === 'mensch' && s.playerId === playerId);
    return i < 0 ? null : (i as Seat);
  }

  /** Setzt einen Menschen auf einen freien Platz (oder wechselt vor dem Start den Platz). */
  sit(playerId: string, name: string, seat: Seat, look?: Look, friendId?: string): void {
    const target = this.seats[seat]!;
    const current = this.seatOf(playerId);
    if (current === seat) return;
    if (target.kind !== 'frei') throw new Error('Platz ist besetzt');
    if (this.match && current !== null) throw new Error('Während der Partie kann man den Platz nicht wechseln');
    if (current !== null) this.seats[current] = { kind: 'frei' };
    this.seats[seat] = { kind: 'mensch', playerId, name, connected: true, look, friendId };
    this.changed();
  }

  /** Mensch betritt den Tisch: alter Platz wird wieder verbunden, sonst erster freier Platz. */
  join(playerId: string, name: string, look?: Look, friendId?: string): void {
    const s = this.seatOf(playerId);
    if (s !== null) {
      const info = this.seats[s] as Extract<SeatInfo, { kind: 'mensch' }>;
      info.connected = true;
      info.name = name;
      info.look = look;
      info.friendId = friendId;
      this.changed();
      return;
    }
    const free = this.seats.findIndex((x) => x.kind === 'frei');
    if (free >= 0 && !this.match) this.sit(playerId, name, free as Seat, look, friendId);
    else this.changed();
  }

  disconnect(playerId: string): void {
    const s = this.seatOf(playerId);
    if (s === null) return;
    (this.seats[s] as Extract<SeatInfo, { kind: 'mensch' }>).connected = false;
    this.changed();
  }

  leave(playerId: string): void {
    const s = this.seatOf(playerId);
    if (s === null) return;
    // Während der Partie übernimmt ein Bot den Platz, damit die anderen weiterspielen können
    this.seats[s] = this.match ? { kind: 'bot', level: 'mittel', name: this.botName('mittel') } : { kind: 'frei' };
    if (this.hostId === playerId) {
      const next = this.seats.find((x) => x.kind === 'mensch') as Extract<SeatInfo, { kind: 'mensch' }> | undefined;
      if (next) this.hostId = next.playerId;
    }
    this.changed();
    this.scheduleBot();
  }

  setBot(playerId: string, seat: Seat, level: BotLevel | null): void {
    this.requireHost(playerId);
    if (this.match) throw new Error('Die Partie läuft schon');
    const cur = this.seats[seat]!;
    if (cur.kind === 'mensch') throw new Error('Platz ist von einem Menschen besetzt');
    // Beim Ändern der Stärke bleibt es derselbe Bot mit demselben Namen
    this.seats[seat] = level ? { kind: 'bot', level, name: cur.kind === 'bot' ? cur.name : this.botName(level) } : { kind: 'frei' };
    this.changed();
  }

  setRules(playerId: string, rules: Partial<RuleOptions>): void {
    this.requireHost(playerId);
    if (this.match) throw new Error('Regeln kann man nur vor der Partie ändern');
    this.rules = withRules({ ...this.rules, ...rules });
    this.changed();
  }

  start(playerId: string): void {
    this.requireHost(playerId);
    if (this.match) return;
    if (this.seats.some((s) => s.kind === 'frei')) throw new Error('Es braucht vier Spieler (freie Plätze mit Bots füllen)');
    this.match = newMatch(this.seed, this.rules, Math.floor((this.seed % 4)) as Seat);
    this.afterChange();
  }

  act(playerId: string, action: Action): void {
    const seat = this.seatOf(playerId);
    if (seat === null || !this.match) throw new Error('Du sitzt nicht am Tisch');
    this.apply(seat, action);
  }

  /** Nach Spielende: wenn alle Menschen bereit sind, wird neu gegeben. */
  next(playerId: string): void {
    const seat = this.seatOf(playerId);
    if (seat === null || !this.match) return;
    const g = this.match.game;
    if (g.phase !== 'ende' && g.phase !== 'neugeben') return;
    this.ready.add(seat);
    const humans = this.seats.flatMap((s, i) => (s.kind === 'mensch' ? [i as Seat] : []));
    if (humans.every((h) => this.ready.has(h))) {
      this.ready.clear();
      this.match = nextGame(this.match);
    }
    this.afterChange();
  }

  view(playerId: string): TableView {
    const mySeat = this.seatOf(playerId);
    const m = this.match;
    return {
      code: this.code,
      isHost: playerId === this.hostId,
      rules: this.rules,
      seats: this.seats.map((s) => (s.kind === 'mensch' ? { ...s, playerId: s.playerId === playerId ? s.playerId : '' } : s)),
      mySeat,
      started: !!m,
      gameNumber: m?.gameNumber ?? 0,
      scores: m?.scores ?? [0, 0, 0, 0],
      history: (m?.history ?? []).map((h) => ({
        dealer: h.dealer,
        deltas: h.result.deltas,
        contract: h.result.contract,
        declarer: h.result.declarer,
        partner: h.result.partner,
        gameWon: h.result.gameWon,
      })),
      doubleGamesLeft: m?.doubleGamesLeft ?? 0,
      game: m && mySeat !== null ? viewFor(m.game, mySeat) : null,
      ready: [...this.ready],
    };
  }

  isEmpty(): boolean {
    return this.seats.every((s) => s.kind !== 'mensch' || !s.connected);
  }

  dispose(): void {
    if (this.botTimer) clearTimeout(this.botTimer);
  }

  private apply(seat: Seat, action: Action): void {
    const m = this.match!;
    try {
      m.game = applyAction(m.game, seat, action);
    } catch (e) {
      if (e instanceof IllegalActionError) throw new Error('Dieser Zug ist nicht erlaubt');
      throw e;
    }
    this.afterChange();
  }

  private afterChange(): void {
    this.changed();
    this.scheduleBot();
  }

  /** Bots ziehen mit kurzer Verzögerung, damit Menschen mitlesen können. */
  private scheduleBot(): void {
    if (this.botTimer || !this.match) return;
    const g = this.match.game;
    if (g.phase === 'neugeben') {
      // Zusammengeworfen: derselbe Geber gibt nach kurzer Pause neu
      this.botTimer = setTimeout(() => {
        this.botTimer = null;
        if (this.match && this.match.game === g) {
          this.match = nextGame(this.match);
          this.afterChange();
        }
      }, this.botDelayMs * 4.5);
      return;
    }
    if (g.phase === 'ende') return; // Bots sind immer bereit, es wartet auf die Menschen
    const seat = g.turn;
    const info = this.seats[seat]!;
    if (info.kind !== 'bot') return;
    // Nach einem vollen Stich länger warten, damit man ihn sieht und er eingesammelt wird.
    // Vor der ersten Ansage ebenso: da werden bei allen noch die Karten ausgeteilt.
    const frisch = g.phase === 'rufen' && g.log.every((l) => l.action.type === 'abheben' || l.action.type === 'klopfen' || l.action.type === 'stapel');
    const delay = this.botDelayMs * (frisch ? 3.2 : g.currentTrick.length === 0 && g.tricks.length > 0 ? 2.2 : 1);
    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      if (!this.match || this.match.game !== g) return this.scheduleBot();
      const action = chooseBotAction(viewFor(g, seat), info.level, this.seed + g.log.length);
      this.apply(seat, action);
    }, delay);
  }

  private botName(level: BotLevel): string {
    const used = new Set(this.seats.map((s) => (s.kind !== 'frei' ? s.name : '')));
    return BOT_NAMES[level].find((n) => !used.has(n)) ?? 'Bot';
  }

  private requireHost(playerId: string): void {
    if (playerId !== this.hostId) throw new Error('Nur wer den Tisch eröffnet hat, darf das');
  }

  private changed(): void {
    this.events.changed(this);
  }
}
