/**
 * Datenschutzerklärung und Impressum. Wortlaut aus der Rechtsklärung vom 23.12.2026.
 * Der Hosting-Absatz stimmt nur, solange die App bei Render läuft.
 */

// Kontaktangaben für Datenschutz und Impressum, von Laurenz am 23.12.2026 angegeben. Nur hier ändern.
export const KONTAKT = {
  name: 'Laurenz Rauscher',
  wohnort: '2522 Oberwaltersdorf, Österreich',
  email: 'laurenz.rauscher@gmail.com',
};

function Back() {
  return (
    <div>
      <a className="backb" href="/" style={{ textDecoration: 'none' }}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
        Zurück
      </a>
    </div>
  );
}

export function Datenschutz() {
  return (
    <main className="page legal">
      <Back />
      <h1 className="t2">Datenschutz</h1>

      <h2 className="hd">Wer verantwortlich ist</h2>
      <p>{KONTAKT.name}, {KONTAKT.wohnort}, {KONTAKT.email}</p>

      <h2 className="hd">Was auf deinem Gerät bleibt</h2>
      <p>
        Name, Bild, Statistik, Freundesliste und zwei zufällige Kennungen (Spieler und Freunde) speichert die App im lokalen Speicher deines
        Browsers. Das ist nötig, damit dein Profil erhalten bleibt und du nach einem Verbindungsabbruch an deinen Tisch zurückkommst. Statistik
        und Freundesliste verlassen dein Gerät nicht. Du kannst alles auf der Profilseite oder über die Browserdaten löschen. Es gibt keine
        Werbung und keine Analyse-Tools.
      </p>

      <h2 className="hd">Was beim Spielen übertragen wird</h2>
      <p>
        Name, Bild, beide Kennungen, Spielzüge und Sprüche gehen über den Server. Name, Bild, Sprüche und gespielte Karten sehen die anderen am
        Tisch. Ihre App erhält auch deine Freundes-Kennung, damit sie dich als Freund merken und auf ihrem Gerät speichern können. Die Daten
        liegen nur im Arbeitsspeicher und werden spätestens 30 Minuten, nachdem der letzte Spieler weg ist, gelöscht. Ohne einen Namen kannst du
        nicht mitspielen, er muss aber nicht dein echter sein. Ein Bild ist freiwillig.
      </p>

      <h2 className="hd">Hosting</h2>
      <p>
        Die App läuft bei Render Services, Inc. (USA). Beim Aufruf verarbeitet Render technisch notwendige Daten wie deine IP-Adresse. Dabei
        können Daten in die USA gelangen. Grundlage dafür sind das EU-US Data Privacy Framework und, falls dieses wegfällt, die
        Standardvertragsklauseln der EU. Wie lange Render solche Daten aufbewahrt, steht in der{' '}
        <a href="https://render.com/privacy" target="_blank" rel="noopener noreferrer">Datenschutzerklärung von Render</a>.
      </p>

      <h2 className="hd">Rechtsgrundlage</h2>
      <p>Berechtigtes Interesse nach Art. 6 Abs. 1 lit. f DSGVO: das Spiel, das du aufrufst, bereitzustellen und sicher zu betreiben.</p>

      <h2 className="hd">Deine Rechte</h2>
      <p>
        Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung und Datenübertragbarkeit.{' '}
        <strong>Du kannst der Verarbeitung aus Gründen, die sich aus deiner besonderen Situation ergeben, jederzeit widersprechen.</strong> Eine
        E-Mail genügt. Du kannst dich auch bei der{' '}
        <a href="https://dsb.gv.at/eingabe-an-die-dsb/beschwerde" target="_blank" rel="noopener noreferrer">Österreichischen Datenschutzbehörde</a>{' '}
        beschweren: Barichgasse 40-42, 1030 Wien, dsb@dsb.gv.at. Automatisierte Entscheidungen über dich gibt es nicht.
      </p>
    </main>
  );
}

export function Impressum() {
  return (
    <main className="page legal">
      <Back />
      <h1 className="t2">Impressum</h1>
      <h2 className="hd">Offenlegung nach § 25 Mediengesetz</h2>
      <p>Medieninhaber: {KONTAKT.name}, {KONTAKT.wohnort}</p>
      <p>Kontakt: {KONTAKT.email}</p>
      <p>Privates, kostenloses Kartenspiel ohne Werbung.</p>
    </main>
  );
}

/** Kleine Links unten auf der Startseite */
export function LegalLinks() {
  return (
    <nav className="ca mu legal-links" aria-label="Rechtliches">
      <a href="/datenschutz">Datenschutz</a>
      <a href="/impressum">Impressum</a>
    </nav>
  );
}
