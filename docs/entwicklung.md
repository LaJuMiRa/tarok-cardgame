# Entwickeln und online stellen

[Zurück zur Projektübersicht](../README.md)

## Entwickeln

Voraussetzungen: [Node.js](https://nodejs.org) ab 22.19 und [pnpm](https://pnpm.io) 10.

```sh
git clone https://github.com/LaJuMiRa/tarok-cardgame.git
cd tarok-cardgame
pnpm install
pnpm dev
```

Danach läuft das Spiel auf <http://localhost:5173>, der Spielserver auf Port 8787.

| Befehl | Wirkung |
| --- | --- |
| `pnpm dev` | Web-App und Spielserver mit automatischem Neuladen starten |
| `pnpm start` | Web-App bauen und alles zusammen auf <http://localhost:8787> ausliefern |
| `pnpm test` | Alle Tests für Regeln, Bots und Server ausführen |
| `pnpm typecheck` | Alle Pakete mit TypeScript prüfen |

## Online stellen

Die Web-App liegt bei Vercel, der Spielserver bei Cloudflare. Für eine eigene Instanz zuerst den Server einrichten,
weil die Web-App dessen Adresse braucht.

### 1. Spielserver bei Cloudflare

Das Repository als Worker importieren und so einstellen:

| Einstellung | Wert |
| --- | --- |
| Name | `tarok-server` |
| Root directory | `apps/cloudflare` |
| Deploy command | `npx wrangler deploy` |

Der Server ist danach unter einer Adresse wie `https://tarok-server.NAME.workers.dev` erreichbar.

Lokal ausprobieren, in zwei Terminals:

```sh
pnpm --filter @tarok/cloudflare start
pnpm --filter @tarok/web dev
```

### 2. Web-App bei Vercel

1. Das Repository als neues Projekt importieren. Die Build-Einstellungen kommen aus [`vercel.json`](../vercel.json).
2. Die Umgebungsvariable `VITE_SPIELSERVER` auf die Adresse des Cloudflare-Servers setzen.
3. Web Analytics und Speed Insights ausgeschaltet lassen, weil die Datenschutzerklärung Analyse-Tools ausschließt.
4. Impressum und Datenschutzerklärung in [`Rechtliches.tsx`](../apps/web/src/Rechtliches.tsx) an den eigenen Betrieb anpassen.
