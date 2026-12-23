import { useEffect, useState } from 'react';
import { login, send, useNet } from './net';
import { Lobby } from './Lobby';
import { NamePage, ProfilPage } from './Profil';
import { getProfile, saveProfile, useProfile } from './profile';
import { Tisch } from './Tisch';
import { Datenschutz, Impressum } from './Rechtliches';
import { RegelnPage } from './Regeln';
import { Tutorial } from './Tutorial';
import { LookAvatar } from './ui';

/** iPhone oder iPad im Safari-Browser, nicht vom Home-Bildschirm gestartet */
function iosBrowser(): boolean {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = (navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
  return ios && !standalone;
}

function codeFromUrl(): string | null {
  const m = location.pathname.match(/^\/t\/([A-Za-z0-9]{4,8})$/);
  return m ? m[1]!.toUpperCase() : null;
}

export function App() {
  const net = useNet();
  const profile = useProfile();
  const [page, setPage] = useState<'start' | 'profil' | 'name' | 'regeln' | 'tutorial'>('start');
  const [name, setName] = useState(profile.name);
  const [code, setCode] = useState(codeFromUrl() ?? '');
  const [busy, setBusy] = useState(false);
  const [tipp, setTipp] = useState(() => iosBrowser() && localStorage.getItem('tarok.homeTipp') !== 'weg');
  const urlCode = codeFromUrl();

  // Mit gespeichertem Namen direkt über den Link beitreten
  useEffect(() => {
    if (urlCode && getProfile().name) {
      setBusy(true);
      login(urlCode);
    }
  }, []);

  // Name im Profil geändert, dann auch hier
  useEffect(() => setName(profile.name), [profile.name]);

  useEffect(() => {
    if (net.error || net.table) setBusy(false);
  }, [net.error, net.table]);

  if (page === 'tutorial') return <Tutorial onExit={() => setPage('start')} />;
  if (net.table?.started) return <Tisch table={net.table} emotes={net.emotes} error={net.error} />;
  if (net.table) return <Lobby table={net.table} error={net.error} />;

  if (location.pathname === '/datenschutz') return <Datenschutz />;
  if (location.pathname === '/impressum') return <Impressum />;
  if (page === 'regeln') return <RegelnPage onBack={() => setPage('start')} onTutorial={() => setPage('tutorial')} />;
  if (page === 'profil') return <ProfilPage onBack={() => setPage('start')} onEdit={() => setPage('name')} />;
  if (page === 'name') return <NamePage onDone={() => setPage(profile.name ? 'profil' : 'start')} />;

  const valid = name.trim().length > 0;
  /** Der eingetippte Name wird zum Profilnamen. */
  const ensureName = () => {
    const n = name.trim();
    if (n && n !== profile.name) saveProfile({ ...profile, name: n });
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
  const canJoin = valid && code.trim().length >= 4 && !busy;

  return (
    <main className="start">
      <button className="gb gl st-av" aria-label="Dein Profil" onClick={() => setPage('profil')}>
        <LookAvatar look={profile.look} name={name.trim() || profile.name || '?'} />
      </button>
      <div className="fan" role="img" aria-label="Die Trull: Sküs, XXI und Pagat">
        <img className="fc fc1" src="/karten/t21.svg" alt="" draggable={false} />
        <img className="fc fc2" src="/karten/sk.svg" alt="" draggable={false} />
        <img className="fc fc3" src="/karten/t1.svg" alt="" draggable={false} />
      </div>
      <div className="st-main">
        <header className="st-head">
          <h1 className="lt">Tarok</h1>
          <p className="st-sub">Zwanzigerrufen mit deiner Runde</p>
        </header>
        <form className="st-form" onSubmit={(e) => { e.preventDefault(); if (urlCode) join(); else if (valid && !busy) create(); }}>
          <label htmlFor="nm" className="ca mu st-lbl">Dein Name am Tisch</label>
          <input id="nm" className="f" value={name} maxLength={20} autoComplete="nickname" onChange={(e) => setName(e.target.value)} placeholder="z. B. Laurenz" />
          {urlCode ? (
            <button type="submit" className="b bp bw st-go" disabled={!valid || busy}>
              Tisch {urlCode} beitreten
            </button>
          ) : (
            <>
              <button type="submit" className="b bp bw st-go" disabled={!valid || busy}>
                Tisch eröffnen
              </button>
              <div className="st-or ca mu"><span />oder<span /></div>
              <div className="st-join">
                <input className="f code" value={code} maxLength={6} onChange={(e) => setCode(e.target.value.toUpperCase())}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (canJoin) join(); } }}
                  placeholder="ABCDE" aria-label="Tisch-Code" autoCapitalize="characters" autoComplete="off" />
                <button type="button" className="b bs" disabled={!canJoin} onClick={join}>Beitreten</button>
              </div>
            </>
          )}
          {net.error && <p className="err">{net.error}</p>}
          {!net.connected && busy && <p className="ca mu">Verbinde …</p>}
        </form>
        {!urlCode && (
          <nav className="st-links">
            <button className="lnk" onClick={() => setPage('tutorial')}>
              <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M10 8.5v7l5.5-3.5z" /></svg>
              Tutorial
            </button>
            <button className="lnk" onClick={() => setPage('regeln')}>
              <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5V5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2zM8 7h7" /></svg>
              Regeln
            </button>
          </nav>
        )}
        {tipp && (
          <div className="st-tipp ca">
            <span>Tipp: Über Teilen und „Zum Home-Bildschirm“ spielst du ohne Tableiste.</span>
            <button className="st-tx" aria-label="Tipp ausblenden" onClick={() => { localStorage.setItem('tarok.homeTipp', 'weg'); setTipp(false); }}>
              <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
