import type { CardId, Seat } from '@tarok/engine';
import { cardName } from '@tarok/engine';
import type { SeatInfo } from '../../server/src/protocol';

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
  const cls = me ? 'me' : `a${(seat % 3) + 1}`;
  return (
    <span className={`av ${cls}${turn ? ' turn' : ''}`} aria-hidden="true">
      {initials(seatName(info))}
    </span>
  );
}
