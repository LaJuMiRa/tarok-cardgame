import { useEffect, useState } from 'react';
import { login, send, storedName, useNet } from './net';
import { Lobby } from './Lobby';
import { Tisch } from './Tisch';

function codeFromUrl(): string | null {
  const m = location.pathname.match(/^\/t\/([A-Za-z0-9]{4,8})$/);
  return m ? m[1]!.toUpperCase() : null;
}

export function App() {
  const net = useNet();
  const [name, setName] = useState(storedName());
  const [code, setCode] = useState(codeFromUrl() ?? '');
  const [busy, setBusy] = useState(false);
  const urlCode = codeFromUrl();

  // Mit gespeichertem Namen direkt über den Link beitreten
  useEffect(() => {
    if (urlCode && storedName()) {
      setBusy(true);
      login(storedName(), urlCode);
    }
  }, []);

  useEffect(() => {
    if (net.error || net.table) setBusy(false);
  }, [net.error, net.table]);

  if (net.table?.started) return <Tisch table={net.table} emotes={net.emotes} error={net.error} />;
  if (net.table) return <Lobby table={net.table} error={net.error} />;

  const valid = name.trim().length > 0;
  const create = () => {
    setBusy(true);
    login(name);
    send({ t: 'create' });
  };
  const join = () => {
    setBusy(true);
    login(name, code.trim().toUpperCase());
  };

  return (
    <main className="page">
      <div style={{ marginTop: 24 }}>
        <h1 className="lt">Tarok</h1>
        <p className="mu">Zwanzigerrufen mit deiner Runde</p>
      </div>
      <label className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="ca mu">Dein Name am Tisch</span>
        <input className="f" value={name} maxLength={20} autoComplete="nickname" onChange={(e) => setName(e.target.value)} placeholder="z. B. Laurenz" />
      </label>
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
    </main>
  );
}
