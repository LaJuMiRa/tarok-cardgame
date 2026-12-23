# Tarok

Österreichisches Tarock in der Variante **Zwanzigerrufen** als Web-App: privater Tisch per Link,
freie Plätze mit Bots füllen, live mit Freunden spielen. Lizenz: GPL-3.0.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `packages/engine` | Spielregeln ohne Abhängigkeiten: Karten, Geben, Rufen, Ansagerunde, Stiche, Abrechnung, Bots |
| `apps/server` | Node-Server mit WebSockets. Er allein kennt alle Karten, prüft jeden Zug und lässt die Bots spielen |
| `apps/cloudflare` | Derselbe Server für den Online-Betrieb bei Cloudflare: jeder Tisch ist ein eigenes Durable Object in der EU |
| `apps/web` | React-Client (Vite), am Handy zum Startbildschirm hinzufügbar, Spieltisch im Querformat |

## Entwickeln

Voraussetzung: Node ab 22.19 und pnpm 10.

```sh
pnpm install
pnpm dev        # Server auf :8787 und Web auf http://localhost:5173
pnpm test       # Regel- und Servertests
pnpm start      # Web bauen, Server liefert alles auf http://localhost:8787 aus
```

## Online stellen

Die Seite liegt bei Vercel, der Spielserver bei Cloudflare, beides im Gratis-Plan. Beide bauen bei jedem Push auf `main` neu.

- **Cloudflare:** Repository als Worker importieren, Name `tarok-server`, Root directory `apps/cloudflare`,
  Deploy command `npx wrangler deploy`. Ergibt eine Adresse wie `https://tarok-server.NAME.workers.dev`.
- **Vercel:** Repository als neues Projekt importieren, die Einstellungen kommen aus `vercel.json`. Umgebungsvariable
  `VITE_SPIELSERVER` auf die Cloudflare-Adresse setzen. Web Analytics und Speed Insights aus lassen, die
  Datenschutzerklärung schließt Analyse-Tools aus.

Den Cloudflare-Server am eigenen Rechner ausprobieren: `pnpm --filter @tarok/cloudflare start`, dazu `pnpm --filter @tarok/web dev`.

## Regeln

Standard sind die Regeln der Runde (Stand 16.12.2026): 40 Karten, Vorhand ruft den XX (sonst XIX bis XVI),
jeder darf mit Farbler oder Schwarzem überbieten, Prämien Absolut, Pagat ultimo, Valat, Trull, Vier Könige,
Mondfang mit Doppelrunde, Kontra-Stufen Fleck, Retour, Supre, Resupre. Abweichende Hausregeln stellt man
pro Tisch ein (`packages/engine/src/rules.ts`).

Die Kartenbilder in `apps/web/public/karten` sind eigene, vereinfachte Zeichnungen im Stil des
Industrie-und-Glück-Blatts.
