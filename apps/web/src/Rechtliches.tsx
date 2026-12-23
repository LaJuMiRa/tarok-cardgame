/**
 * Datenschutzerklärung und Impressum. Wortlaut aus der Rechtsklärung vom 23.12.2026.
 * Hosting: Seite bei Vercel, Spielserver bei Cloudflare (apps/cloudflare). Ändert sich dort etwas, muss der Text mit.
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
        Name, Bild, Einstellungen, Statistik, Partien, Freundesliste und zwei zufällige Kennungen (Spieler und Freunde) speichert die App im lokalen Speicher deines
        Browsers. Das ist nötig, damit dein Profil erhalten bleibt und du nach einem Verbindungsabbruch an deinen Tisch zurückkommst. Statistik,
        Partien und Freundesliste verlassen dein Gerät nicht. Du kannst alles auf der Profilseite oder über die Browserdaten löschen. Es gibt keine
        Werbung und keine Analyse-Tools.
      </p>

      <h2 className="hd">Was beim Spielen übertragen wird</h2>
      <p>
        Name, Bild, beide Kennungen, Spielzüge und Sprüche gehen über den Server. Name, Bild, Sprüche und gespielte Karten sehen die anderen am
        Tisch. Ihre App erhält auch deine Freundes-Kennung, damit sie dich als Freund merken und auf ihrem Gerät speichern können. Der
        Spielserver speichert die Daten, solange es den Tisch gibt, und löscht sie spätestens 30 Minuten, nachdem der letzte Spieler weg ist. In
        automatischen Sicherungen von Cloudflare können sie bis zu 30 Tage länger bestehen. Ohne einen Namen kannst du
        nicht mitspielen, er muss aber nicht dein echter sein. Ein Bild ist freiwillig.
      </p>

      <h2 className="hd">Hosting</h2>
      <p>
        Die Spieloberfläche liegt bei Vercel Inc. (USA), der Spielserver bei Cloudflare, Inc. (USA). Beide verarbeiten technisch notwendige Daten
        wie deine IP-Adresse und Angaben zu deinem Browser, um das Spiel auszuliefern und zu schützen. Die Tische selbst laufen in der EU.
        Verbindungsdaten können auch in den USA verarbeitet werden. Grundlage dafür sind das EU-US Data Privacy Framework und, soweit nötig, die
        Standardvertragsklauseln der EU.
      </p>
      <p>
        <a href="https://vercel.com/legal/privacy-notice" target="_blank" rel="noopener noreferrer">Datenschutz bei Vercel</a>
        <br />
        <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener noreferrer">Datenschutz bei Cloudflare</a>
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

/** Das Impressum steht auf Laurenz' Homepage. */
export const IMPRESSUM_URL = 'https://laurenz-rauscher.at/impressum/';

/** Alte Adresse /impressum leitet auf die Homepage weiter. */
export function Impressum() {
  location.replace(IMPRESSUM_URL);
  return null;
}

/** Kleine Links unten auf der Profilseite */
export function LegalLinks() {
  return (
    <nav className="ca mu legal-links" aria-label="Rechtliches">
      <a href="/datenschutz">Datenschutz</a>
      <a href={IMPRESSUM_URL} target="_blank" rel="noopener noreferrer">Impressum</a>
    </nav>
  );
}
