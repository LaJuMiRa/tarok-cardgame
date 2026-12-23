import { useRef, useState } from 'react';
import { COLORS, deleteAllData, FLAECHEN, photoFromFile, Profile, removeFriend, saveProfile, saveSettings, textOn, useFriends, useMatches, useProfile, useSettings, useStats } from './profile';
import { LegalLinks } from './Rechtliches';
import { LookAvatar } from './ui';

function dateLabel(t: number): string {
  const d = new Date(t);
  const today = new Date();
  const y = new Date(today.getTime() - 86400_000);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (same(d, today)) return 'Heute';
  if (same(d, y)) return 'Gestern';
  return d.toLocaleDateString('de-AT', { day: 'numeric', month: 'long', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}

function pct(w: number, n: number): string {
  return n ? `${Math.round((w / n) * 100)} %` : '–';
}

function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <button className="backb" onClick={onBack}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
      Zurück
    </button>
  );
}

/** Profil: Avatar, Name und die eigene Statistik, alles nur auf diesem Gerät. */
export function ProfilPage({ onBack, onEdit }: { onBack: () => void; onEdit: () => void }) {
  const p = useProfile();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const s = useStats();
  const friends = useFriends();
  const matches = useMatches();
  const settings = useSettings();
  const rows: [string, string, string][] = [
    ['Normalspiel', `${s.contracts.normal.n} ${s.contracts.normal.n === 1 ? 'Spiel' : 'Spiele'}`, pct(s.contracts.normal.w, s.contracts.normal.n)],
    ['Farbler', `${s.contracts.farbler.n} ${s.contracts.farbler.n === 1 ? 'Spiel' : 'Spiele'}`, pct(s.contracts.farbler.w, s.contracts.farbler.n)],
    ['Schwarzer', `${s.contracts.schwarzer.n} ${s.contracts.schwarzer.n === 1 ? 'Spiel' : 'Spiele'}`, pct(s.contracts.schwarzer.w, s.contracts.schwarzer.n)],
    ['Pagat ultimo', `${s.pagat.n} Mal angesagt`, pct(s.pagat.w, s.pagat.n)],
  ];
  return (
    <main className="page">
      <div><BackButton onBack={onBack} /></div>
      <div className="pf-head">
        <LookAvatar look={p.look} name={p.name} className="xl" />
        <h1 className="t2">{p.name || 'Noch kein Name'}</h1>
        <button className="pick" onClick={onEdit}>Name und Bild ändern</button>
      </div>
      <div className="tiles">
        <div className="card tile"><div className="v">{s.partien}</div><div className="ca mu">{s.partien === 1 ? 'Partie' : 'Partien'}</div></div>
        <div className="card tile"><div className="v">{s.spiele}</div><div className="ca mu">{s.spiele === 1 ? 'Spiel' : 'Spiele'}</div></div>
        <div className="card tile"><div className="v">{s.punkte > 0 ? `+${s.punkte}` : s.punkte}</div><div className="ca mu">Punkte gesamt</div></div>
        <div className="card tile"><div className="v">{pct(s.gewonnen, s.spiele)}</div><div className="ca mu">Spiele gewonnen</div></div>
      </div>
      <section>
        <h2 className="hd" style={{ marginBottom: 8 }}>Deine Spiele</h2>
        <div className="card">
          {rows.map(([label, count, rate]) => (
            <div className="row" key={label}>
              <span className="hd" style={{ flex: 1 }}>{label}</span>
              <span className="ca mu">{count}</span>
              <span className="hd" style={{ width: 52, textAlign: 'right' }}>{rate}</span>
            </div>
          ))}
        </div>
      </section>
      <section>
        <h2 className="hd" style={{ marginBottom: 8 }}>Partien</h2>
        {matches.length === 0 ? (
          <p className="ca mu">Hier stehen deine gespielten Partien mit dem Endstand.</p>
        ) : (
          <div className="card">
            {matches.slice(0, 10).map((m) => {
              const mine = m.scores[m.mySeat] ?? 0;
              const best = Math.max(...m.scores);
              const leader = m.names[m.scores.indexOf(best)] ?? '';
              return (
                <div className="row" key={m.code + m.startedAt}>
                  <div style={{ flex: 1 }}>
                    <div className="hd">{dateLabel(m.lastAt)}</div>
                    <div className="ca mu">{m.spiele} {m.spiele === 1 ? 'Spiel' : 'Spiele'}, {leader === 'Du' ? 'du hast geführt' : `${leader} hat geführt`}</div>
                  </div>
                  <span className="hd" style={{ color: mine > 0 ? 'var(--free)' : mine < 0 ? 'var(--danger)' : 'var(--ink)' }}>{mine > 0 ? `+${mine}` : mine < 0 ? `−${-mine}` : '0'}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>
      <section>
        <h2 className="hd" style={{ marginBottom: 8 }}>Freunde</h2>
        {friends.length === 0 ? (
          <p className="ca mu">Nach einer Partie kannst du dir Mitspieler als Freunde merken. Eingeladen wird weiter mit dem Link.</p>
        ) : (
          <div className="card">
            {friends.map((f) => (
              <div className="row" key={f.id}>
                <LookAvatar look={f.look ?? { bg: '#dde9e1', fg: '#1f4d36' }} name={f.name} />
                <div style={{ flex: 1 }}>
                  <div className="hd">{f.name}</div>
                  <div className="ca mu">{f.spiele} {f.spiele === 1 ? 'Spiel' : 'Spiele'} zusammen</div>
                </div>
                <button className="pick sm" onClick={() => removeFriend(f.id)}>Entfernen</button>
              </div>
            ))}
          </div>
        )}
      </section>
      <section>
        <h2 className="hd" style={{ marginBottom: 8 }}>Einstellungen</h2>
        <div className="card" style={{ padding: 16 }}>
          <p className="ca mu" style={{ marginBottom: 10 }}>Tischfläche beim Spielen</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} role="radiogroup" aria-label="Tischfläche">
            {FLAECHEN.map(([k, nm]) => (
              <button key={k} className="pick flpick" role="radio" aria-checked={settings.flaeche === k} aria-pressed={settings.flaeche === k} onClick={() => saveSettings({ flaeche: k })}>
                <span className={`flsw tbl-${k}`} aria-hidden="true" />{nm}
              </button>
            ))}
          </div>
        </div>
      </section>
      <p className="ca mu">Profil, Statistik und Freunde sind nur auf diesem Gerät gespeichert. Löschst du die Browserdaten, sind sie weg.</p>
      {confirmDelete ? (
        <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p className="hd">Profil, Statistik und Freunde von diesem Gerät löschen?</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="b bs" style={{ flex: 1 }} onClick={() => setConfirmDelete(false)}>Abbrechen</button>
            <button className="b bp" style={{ flex: 1, background: 'var(--danger)' }} onClick={() => { deleteAllData(); onBack(); }}>Löschen</button>
          </div>
        </div>
      ) : (
        <button className="b bs bw" style={{ color: 'var(--danger)' }} onClick={() => setConfirmDelete(true)}>Profil und Daten löschen</button>
      )}
      <LegalLinks />
    </main>
  );
}

/** Name und Profilbild: Foto oder Farbe, dazu der Name am Tisch. */
export function NamePage({ onDone }: { onDone: () => void }) {
  const saved = useProfile();
  const [draft, setDraft] = useState<Profile>(saved);
  const [err, setErr] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const preset = COLORS.findIndex(([bg]) => bg === draft.look.bg);
  const ring = '0 0 0 2px var(--surface), 0 0 0 4px var(--ink)';
  const thin = 'inset 0 0 0 1px rgba(17,17,17,.08)';
  const valid = draft.name.trim().length > 0;

  const pickPhoto = async (f: File | undefined) => {
    if (!f) return;
    try {
      const photo = await photoFromFile(f);
      setDraft({ ...draft, look: { ...draft.look, photo } });
      setErr(null);
    } catch {
      setErr('Dieses Bild lässt sich nicht öffnen.');
    }
  };

  return (
    <main className="page">
      <div><BackButton onBack={onDone} /></div>
      <h1 className="t2">Name und Profilbild</h1>
      <div className="pf-head">
        <LookAvatar look={draft.look} name={draft.name} className="xl" />
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="pick" onClick={() => file.current?.click()}>Foto wählen</button>
          {draft.look.photo && (
            <button className="pick" onClick={() => setDraft({ ...draft, look: { bg: draft.look.bg, fg: draft.look.fg } })}>Foto entfernen</button>
          )}
        </div>
        <p className="ca mu">Nimm nur ein Bild von dir oder eines, das du verwenden darfst.</p>
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => pickPhoto(e.target.files?.[0])} />
      </div>
      <section className="card" style={{ padding: 16 }}>
        <p className="ca mu" style={{ marginBottom: 10 }}>Farbe</p>
        <div className="swatches" role="radiogroup" aria-label="Farbe">
          {COLORS.map(([bg, fg, nm]) => (
            <button
              key={bg}
              className="sw"
              role="radio"
              aria-checked={draft.look.bg === bg}
              aria-label={nm}
              style={{ background: bg, boxShadow: draft.look.bg === bg ? ring : thin }}
              onClick={() => setDraft({ ...draft, look: { ...draft.look, bg, fg } })}
            />
          ))}
          <label
            className="sw"
            title="Eigene Farbe"
            style={{
              background: preset < 0 ? draft.look.bg : 'conic-gradient(#b3261e,#e6b422,#3e8a63,#2f7f86,#3f6ea6,#6a4fa3,#c4577f,#b3261e)',
              boxShadow: preset < 0 ? ring : thin,
            }}
          >
            <input
              type="color"
              aria-label="Eigene Farbe"
              value={preset < 0 ? draft.look.bg : '#c4577f'}
              onChange={(e) => setDraft({ ...draft, look: { ...draft.look, bg: e.target.value, fg: textOn(e.target.value) } })}
            />
          </label>
        </div>
        {draft.look.photo && <p className="ca mu" style={{ marginTop: 10 }}>Die Farbe sieht man, wenn du das Foto entfernst.</p>}
      </section>
      <label className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="ca mu">Name am Tisch</span>
        <input className="f" value={draft.name} maxLength={20} autoComplete="nickname" onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="z. B. Laurenz" />
        <span className="ca mu">So sehen dich die anderen am Tisch.</span>
      </label>
      {err && <p className="err">{err}</p>}
      <button
        className="b bp bw"
        disabled={!valid}
        onClick={() => {
          saveProfile(draft);
          onDone();
        }}
      >
        Speichern
      </button>
    </main>
  );
}
