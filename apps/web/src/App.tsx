import { useEffect, useState } from 'react';
import { login, send, useNet } from './net';
import { Lobby } from './Lobby';
import { NamePage, ProfilPage } from './Profil';
import { getProfile, saveProfile, useProfile } from './profile';
import { Tisch } from './Tisch';
import { Datenschutz, Impressum, LegalLinks } from './Rechtliches';
import { LookAvatar } from './ui';

function codeFromUrl(): string | null {
  const m = location.pathname.match(/^\/t\/([A-Za-z0-9]{4,8})$/);
  return m ? m[1]!.toUpperCase() : null;
}

export function App() {
  const net = useNet();
  const profile = useProfile();
  const [page, setPage] = useState<'start' | 'profil' | 'name'>('start');
  const [name, setName] = useState(profile.name);
  const [code, setCode] = useState(codeFromUrl() ?? '');
  const [busy, setBusy] = useState(false);
  const urlCode = codeFromUrl();

  // Mit gespeichertem Namen direkt über den Link beitreten
  useEffect(() => {
    if (urlCode && getProfile().name) {
      setBusy(true);
      login(urlCode);
    }
  }, []);

  useEffect(() => {
    if (net.error || net.table) setBusy(false);
  }, [net.error, net.table]);

  if (net.table?.started) return <Tisch table={net.table} emotes={net.emotes} error={net.error} />;
  if (net.table) return <Lobby table={net.table} error={net.error} />;

  if (location.pathname === '/datenschutz') return <Datenschutz />;
  if (location.pathname === '/impressum') return <Impressum />;
  if (page === 'profil') return <ProfilPage onBack={() => setPage('start')} onEdit={() => setPage('name')} />;
  if (page === 'name') return <NamePage onDone={() => setPage(profile.name ? 'profil' : 'start')} />;

  const valid = (profile.name || name).trim().length > 0;
  /** Beim ersten Mal wird der eingetippte Name zum Profil. */
  const ensureName = () => {
    if (!profile.name) saveProfile({ ...profile, name });
  };
  const create = () => {
    ensureName();
    setBusy(true);
    login();
    send({ t: 'create' });
  };
  const join = () => {
    ensureName();
    setBusy(true);
    login(code.trim().toUpperCase());
  };

  return (
    <main className="page">
      <div className="topbar">
        <div>
          <h1 className="lt">Tarok</h1>
          <p className="mu">Zwanzigerrufen mit deiner Runde</p>
        </div>
        {profile.name && (
          <button className="avbtn" aria-label="Dein Profil" onClick={() => setPage('profil')}>
            <LookAvatar look={profile.look} name={profile.name} className="lg" />
          </button>
        )}
      </div>
      {profile.name ? (
        <div className="card row" style={{ borderTop: '1px solid var(--hl)' }}>
          <span className="ca mu" style={{ flex: 1 }}>Du spielst als <strong style={{ color: 'var(--ink)' }}>{profile.name}</strong></span>
          <button className="pick sm" onClick={() => setPage('name')}>Ändern</button>
        </div>
      ) : (
        <label className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="ca mu">Dein Name am Tisch</span>
          <input className="f" value={name} maxLength={20} autoComplete="nickname" onChange={(e) => setName(e.target.value)} placeholder="z. B. Laurenz" />
          <span className="ca mu" style={{ marginTop: 4 }}>
            Wird auf diesem Gerät gespeichert. <a href="/datenschutz">Datenschutz</a>
          </span>
        </label>
      )}
      {urlCode ? (
        <button className="b bp bw" disabled={!valid || busy} onClick={join}>
          Tisch {urlCode} beitreten
        </button>
      ) : (
        <>
          <button className="b bp bw" disabled={!valid || busy} onClick={create}>
            Tisch eröffnen
          </button>
          <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <span className="ca mu">Oder mit Code beitreten</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <input className="f code" style={{ fontSize: 20 }} value={code} maxLength={6} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABCDE" aria-label="Tisch-Code" />
              <button className="b bs" disabled={!valid || code.trim().length < 4 || busy} onClick={join}>
                Beitreten
              </button>
            </div>
          </div>
        </>
      )}
      {net.error && <p className="err">{net.error}</p>}
      {!net.connected && busy && <p className="ca mu">Verbinde …</p>}
      <LegalLinks />
    </main>
  );
}
