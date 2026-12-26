import type { CardId, Seat } from '@tarok/engine';
import { cardName } from '@tarok/engine';
import type { Look, SeatInfo } from '../../server/src/protocol';

export function CardImg({ id, className = '' }: { id: CardId; className?: string }) {
  return <img className={`pc ${className}`} src={`/karten/${id}.svg`} alt={cardName(id)} draggable={false} />;
}

export function initials(name: string): string {
  return name.slice(0, 2);
}

export function seatName(s: SeatInfo | undefined): string {
  if (!s || s.kind === 'frei') return 'Frei';
  return s.name;
}

export function Avatar({ info, seat, me, turn }: { info: SeatInfo | undefined; seat: Seat; me?: boolean; turn?: boolean }) {
  const look = info?.kind === 'mensch' ? info.look : undefined;
  if (look) return <LookAvatar look={look} name={seatName(info)} className={turn ? 'turn' : ''} />;
  const cls = me ? 'me' : `a${(seat % 3) + 1}`;
  return (
    <span className={`av ${cls}${turn ? ' turn' : ''}`} aria-hidden="true">
      {initials(seatName(info))}
    </span>
  );
}

/** Avatar mit eigener Farbe oder eigenem Foto */
export function LookAvatar({ look, name, className = '' }: { look: Look; name: string; className?: string }) {
  return (
    <span className={`av ${className}`} style={{ background: look.bg, color: look.fg }} aria-hidden="true">
      {look.photo ? <img className="avimg" src={look.photo} alt="" /> : initials(name || '?')}
    </span>
  );
}

/** Plätze am Tisch, von einem selbst aus gesehen */
export const POS = ['me', 'right', 'top', 'left'] as const;

/** Wo ein Sitz am Tisch liegt (Index in POS). Gespielt wird im Uhrzeigersinn: Der Nächste sitzt links. */
export function platz(seat: Seat, me: Seat): number {
  return (me - seat + 4) % 4;
}
