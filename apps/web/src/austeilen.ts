import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { PlayerView } from '@tarok/engine';

/**
 * Das Austeilen: Der Stoß wird abgehoben, dann gehen reihum zweimal fünf Karten an jeden, wie am echten Tisch.
 * Die eigenen Karten landen verdeckt in der Hand und werden von links nach rechts aufgedeckt.
 * Nach dem Klopfen kommen die Karten vom gewählten Stapel. Ein Tippen oder eine Taste überspringt alles.
 */

const EASE = 'cubic-bezier(.23, 1, .32, 1)';
const EASE_IO = 'cubic-bezier(.77, 0, .175, 1)';
const PAKETE = 8; // 2 Runden × 4 Spieler
const FLUG = 420;
const TAKT = 105; // von einem Paket zum nächsten
const ABHEBEN = 620;
const AUFDECKEN = 340;
const POS = ['me', 'right', 'top', 'left'];

interface Punkt { x: number; y: number }
interface Geben { von: Punkt; breite: number; voll: boolean; abgehoben: boolean }

const mitte = (r: DOMRect): Punkt => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

/** Wurf in leichtem Bogen: schnell weg, weich ankommen. Als fertige Keyframes, damit der Browser sie ohne JavaScript abspielt. */
function wurf(dx: number, dy: number, bogen: number, zustand: (p: number) => string, umgekehrt = false): Keyframe[] {
  const len = Math.hypot(dx, dy) || 1;
  const n = 14;
  return Array.from({ length: n + 1 }, (_, i) => {
    const p = 1 - (1 - i / n) ** 3;
    const q = umgekehrt ? 1 - p : p;
    const b = Math.sin(Math.PI * p) * bogen;
    return { offset: i / n, transform: `translate(${dx * q - (dy / len) * b}px, ${dy * q + (dx / len) * b}px) ${zustand(p)}` };
  });
}

/** Lage im Stoß, 0 liegt oben */
const imStoss = (n: number) => `translate(0px, ${(n - (PAKETE - 1)) * 1.3}px)`;

export function useAusteilen(g: PlayerView | null, tisch: RefObject<HTMLDivElement | null>, ebene: RefObject<HTMLDivElement | null>): boolean {
  const [geben, setGeben] = useState<Geben | null>(null);
  const vorher = useRef<string[]>([]);
  const stoss = useRef<DOMRect | null>(null);
  const stapel = useRef<DOMRect[]>([]);
  const hand = g?.hand ?? [];
  const blatt = hand.join(',');

  // Neues Blatt? Dann vor dem ersten Bild umschalten, damit nichts aufblitzt.
  useLayoutEffect(() => {
    const alt = vorher.current;
    vorher.current = hand;
    const root = tisch.current;
    if (!g || !root) return;
    const angesagt = g.log.some((l) => !['abheben', 'klopfen', 'stapel'].includes(l.action.type));
    if (hand.length !== 10 || angesagt || (alt.length === 10 && alt.every((c) => hand.includes(c as never)))) return;
    if (document.hidden) return;
    const voll = g.klopfer === null;
    const quelle = voll ? stoss.current : stapel.current[g.stapelBy.indexOf(g.seat)];
    const box = root.getBoundingClientRect();
    setGeben({
      von: quelle ? mitte(quelle) : { x: box.left + box.width / 2, y: box.top + box.height * 0.42 },
      breite: quelle?.width ?? Math.min(box.height * 0.25, 112) * 0.56,
      voll,
      abgehoben: voll && g.log.some((l) => l.action.type === 'abheben'),
    });
  }, [blatt, g?.phase]);

  // Wo Stoß und Stapel zuletzt lagen: von dort wird gegeben, auch wenn sie schon weg sind.
  // offsetWidth statt gemessener Breite, weil genommene Stapel gerade verkleinert wegwandern.
  useLayoutEffect(() => {
    tisch.current?.querySelectorAll<HTMLElement>('[data-stapel]').forEach((s, i) => {
      const b = s.parentElement!.getBoundingClientRect();
      stapel.current[i] = new DOMRect(b.left + (b.width - s.offsetWidth) / 2, b.top, s.offsetWidth, s.offsetHeight);
    });
    const el = tisch.current?.querySelector('.stoss');
    if (el) stoss.current = el.getBoundingClientRect();
    else if (g?.phase !== 'rufen' && g?.phase !== 'neugeben') stoss.current = null;
  });

  useLayoutEffect(() => {
    const root = tisch.current;
    const layer = ebene.current;
    if (!geben || !g || !root || !layer) return;
    const fertig = () => setGeben(null);
    const karten = [...root.querySelectorAll<HTMLElement>('.hand .hc')];
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const a = karten.map((k) => k.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease' }));
      const t = setTimeout(fertig, 200);
      return () => { clearTimeout(t); a.forEach((x) => x.cancel()); };
    }

    const { von, breite, voll, abgehoben } = geben;
    const anims: Animation[] = [];
    const lauf = (el: Element, k: Keyframe[], o: KeyframeAnimationOptions) => anims.push(el.animate(k, { fill: 'both', ...o }));
    const start = voll ? (abgehoben ? ABHEBEN : 200) : 0;
    const box = root.getBoundingClientRect();
    /** 0 = Vorhand; der wievielte beim Geben man selbst ist */
    const ich = (g.seat - g.vorhand + 4) % 4;

    if (voll) {
      const pakete = Array.from({ length: PAKETE }, () => {
        const el = document.createElement('div');
        el.className = 'paket';
        el.style.width = `${breite}px`;
        el.style.left = `${von.x - box.left}px`;
        el.style.top = `${von.y - box.top}px`;
        el.innerHTML = '<i></i><i></i><i></i>';
        layer.append(el);
        return el;
      });
      pakete.forEach((el, n) => {
        el.style.zIndex = String(PAKETE - n);
        if (abgehoben) {
          // Die obere Hälfte wandert zur Seite und kommt unter die andere
          const lage = (n + PAKETE / 2) % PAKETE;
          const oben = lage < PAKETE / 2;
          lauf(el, oben
            ? [
                { transform: imStoss(lage), zIndex: 20 - lage, easing: EASE_IO },
                { offset: 0.5, transform: `translate(${breite * 1.12}px, -8px) rotate(5deg)`, zIndex: 20 - lage, easing: EASE_IO },
                { offset: 0.501, transform: `translate(${breite * 1.12}px, -8px) rotate(5deg)`, zIndex: PAKETE - n, easing: EASE_IO },
                { transform: imStoss(n), zIndex: PAKETE - n },
              ]
            : [{ transform: imStoss(lage), easing: EASE_IO }, { offset: 0.5, transform: imStoss(lage), easing: EASE_IO }, { transform: imStoss(n) }],
          { duration: ABHEBEN - 60 });
        } else {
          lauf(el, [{ opacity: 0, transform: `${imStoss(n)} scale(.95)` }, { opacity: 1, transform: imStoss(n) }], { duration: 180, easing: EASE });
        }

        const platz = (g.vorhand + n) % 4;
        const r = (platz - g.seat + 4) % 4;
        const delay = start + n * TAKT;
        if (r === 0) {
          // Die eigenen Karten fliegen einzeln weiter, das Paket im Stoß verschwindet
          lauf(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 1, delay, fill: 'forwards' });
          return;
        }
        const avatar = root.querySelector<HTMLElement>(`.opp.${POS[r]} .av`);
        if (!avatar) return;
        const ziel = mitte(avatar.getBoundingClientRect());
        const dreh = r === 2 ? 14 : r === 1 ? 84 : -84;
        lauf(el, wurf(ziel.x - von.x, ziel.y - von.y, n < 4 ? 26 : 14, (p) => `translateY(${(1 - p) * (n - 7) * 1.3}px) rotate(${dreh * p}deg) scale(${1 - 0.58 * p})`), { duration: FLUG, delay, fill: 'forwards' });
        lauf(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 140, delay: delay + FLUG - 170, easing: 'ease', fill: 'forwards' });
        // Der Spieler nimmt sie auf
        lauf(avatar, [{ transform: 'scale(1)' }, { transform: 'scale(1.09)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 260, delay: delay + FLUG - 200, easing: 'ease', fill: 'none' });
      });
    }

    const letzte = voll ? start + (ich + 4) * TAKT + FLUG : FLUG;
    const auf = Math.max(letzte - 40, voll ? start + 7 * TAKT + FLUG * 0.6 : 0);
    karten.forEach((k, i) => {
      const r = k.getBoundingClientRect();
      const m = mitte(r);
      const delay = voll ? start + (ich + (i < 5 ? 0 : 4)) * TAKT + (i % 5) * 16 : i * 20;
      const mass = breite / r.width;
      const dreh = (i - 4.5) * -2.4;
      lauf(k, wurf(von.x - m.x, von.y - m.y, 18, (p) => `rotate(${dreh * (1 - p)}deg) scale(${mass + (1 - mass) * p})`, true), { duration: FLUG, delay });
      if (voll) lauf(k, [{ opacity: 0 }, { opacity: 1 }], { duration: 1, delay });
      const um = { duration: AUFDECKEN, delay: auf + i * 34, easing: EASE_IO };
      const front = k.querySelector('.pc');
      const back = k.querySelector('.hb');
      const seite = (a: number, b: number) => [
        { transform: `perspective(700px) translateY(0) rotateY(${a}deg)` },
        { transform: `perspective(700px) translateY(-10px) rotateY(${(a + b) / 2}deg)` },
        { transform: `perspective(700px) translateY(0) rotateY(${b}deg)` },
      ];
      if (front) lauf(front, seite(-180, 0), um);
      if (back) lauf(back, seite(0, 180), um);
    });

    // Tippen oder Taste: sofort fertig. Die Zeitgrenze fängt einen Tab ab, der dabei in den Hintergrund geht.
    const ende = auf + 9 * 34 + AUFDECKEN;
    addEventListener('pointerdown', fertig, true);
    addEventListener('keydown', fertig, true);
    const t = setTimeout(fertig, ende + 20);
    return () => {
      clearTimeout(t);
      removeEventListener('pointerdown', fertig, true);
      removeEventListener('keydown', fertig, true);
      anims.forEach((a) => a.cancel());
      layer.replaceChildren();
    };
  }, [geben]);

  // Beginnt inzwischen das Spiel oder verschwindet das Blatt, ist auch das Austeilen vorbei
  useEffect(() => { if (geben && hand.length < 10) setGeben(null); }, [hand.length]);
  return geben !== null;
}
