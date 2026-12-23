<div align="center">

<img src="apps/web/public/karten/t21.svg" alt="Tarock XXI, der Mond" width="104">&nbsp;
<img src="apps/web/public/karten/sk.svg" alt="Sküs" width="104">&nbsp;
<img src="apps/web/public/karten/t1.svg" alt="Tarock I, der Pagat" width="104">

# Tarok

**Zwanzigerrufen im Browser, live mit Freunden oder gegen Bots.**

[![Lizenz: GPL-3.0](https://img.shields.io/badge/Lizenz-GPL--3.0-b3261e)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)](tsconfig.base.json)
[![React 19](https://img.shields.io/badge/React-19-111111?logo=react)](apps/web)

### [Jetzt spielen: tarok.laurenz-rauscher.at](https://tarok.laurenz-rauscher.at)

</div>

![Der Spieltisch auf grünem Filz: drei Karten liegen im ersten Stich, unten die eigene Hand](docs/bilder/spieltisch.webp)

Zwanzigerrufen ist eine österreichische Tarockvariante für vier Personen. Zwei spielen gegen zwei, aber wer
mit wem spielt, weiß anfangs nur die Person, die den gerufenen Tarock auf der Hand hat.

Tarok bringt diese Runde ins Netz. Eine Person eröffnet einen Tisch und schickt den Link an die anderen, freie Plätze
übernehmen Bots. Es braucht keine Installation und kein Konto, und gespielt wird nur um Punkte.

## Was das Spiel kann

- **Private Tische:** Mitspielen per Link oder fünfstelligem Code, live und ohne Anmeldung.
- **Bots in drei Stärken:** Leicht spielt zufällig, Mittel spielt mit dem Partner zusammen, Stark zählt zusätzlich die Karten mit.
- **Das ganze Spiel:** Rufspiel, Farbler und Schwarzer, dazu Prämien, Kontra von Fleck bis Resupre und die Abrechnung für alle vier.
- **Hausregeln:** Jede Runde spielt ein bisschen anders, deshalb lassen sich strittige Regeln pro Tisch einstellen.
- **Tutorial:** Eine geführte Übungsrunde erklärt das Spiel Schritt für Schritt.
- **Handy und Computer:** Der Tisch ist fürs Querformat gebaut, wahlweise in Weiß, Holz oder grünem Filz.
- **Ohne Konto:** Statistik und Freundesliste liegen nur im eigenen Browser.

| Rufen und ansagen | Abrechnung nach jedem Spiel |
| :---: | :---: |
| ![Rufen: Die Vorhand wählt zwischen dem Ruf des XX, Farbler und Schwarzem](docs/bilder/rufen.webp) | ![Abrechnung: Tabelle mit allen Posten für alle vier Spieler](docs/bilder/abrechnung.webp) |

## Die Karten

Alle Karten sind eigene, vereinfachte Zeichnungen im Stil des traditionellen Industrie-und-Glück-Blatts.

<p align="center">
<img src="apps/web/public/karten/t20.svg" alt="Tarock XX" width="92">
<img src="apps/web/public/karten/t17.svg" alt="Tarock XVII" width="92">
<img src="apps/web/public/karten/t14.svg" alt="Tarock XIV" width="92">
<img src="apps/web/public/karten/t8.svg" alt="Tarock VIII" width="92">
<img src="apps/web/public/karten/herz-K.svg" alt="Herz-König" width="92">
<img src="apps/web/public/karten/karo-D.svg" alt="Karo-Dame" width="92">
<img src="apps/web/public/karten/pik-R.svg" alt="Pik-Reiter" width="92">
<img src="apps/web/public/karten/kreuz-B.svg" alt="Kreuz-Bube" width="92">
</p>

## So wird gespielt

Gespielt wird mit 40 Karten, alle bekommen zehn. Die Vorhand, also die Person nach dem Geber, ruft den XX. Wer ihn hat,
spielt geheim mit ihr gegen die anderen zwei. Mit 45 von 88 Punkten ist das Spiel gewonnen.

<details>
<summary><b>Spiele, Prämien und Kontra im Überblick</b></summary>

<br>

| Spiel | Wert | Beschreibung |
| --- | :---: | --- |
| Normalspiel | 1 | Zwei gegen zwei. Hat die Vorhand den XX selbst, ruft sie den XIX, dann XVIII bis XVI. |
| Farbler | 4 | Allein gegen drei, Tarock ist kein Trumpf. |
| Schwarzer | 4 | Allein gegen drei, Tarock ist Trumpf. |

| Prämie | Bedingung |
| --- | --- |
| Pagat ultimo | Den letzten Stich mit dem Pagat machen |
| Absolut | Mindestens 56 Punkte erreichen |
| Valat | Alle zehn Stiche machen |
| Trull | Sküs, Mond und Pagat auf der Hand |
| Vier Könige | Alle vier Könige auf der Hand |
| Mondfang | Den Mond mit dem Sküs fangen |

Kontra geht in vier Stufen: Fleck (×2), Retour (×4), Supre (×8) und Resupre (×16). Im Solo ist bei Retour Schluss.

</details>

## Unter der Haube

```mermaid
flowchart LR
    W["<b>apps/web</b><br/>React-App im Browser"] <-->|WebSocket| S["<b>Spielserver</b><br/>apps/cloudflare oder apps/server"]
    S --> E["<b>packages/engine</b><br/>Regeln, Abrechnung, Bots"]
```

Der Server entscheidet, was gespielt werden darf. Er kennt als Einziger alle Karten, prüft jeden Zug und führt die Bots.
Der Browser bekommt nur, was die Person am jeweiligen Platz sehen darf.

Beim Betrieb ist jeder Tisch ein eigenes Durable Object bei Cloudflare in der EU. Sitzt niemand mehr am Tisch, wird er
nach etwa 30 Minuten gelöscht. Alles ist in TypeScript geschrieben, und die Regeln stecken in einem eigenen Paket ohne
Laufzeitabhängigkeiten. Automatische Tests lassen die Bots Hunderte ganze Spiele gegeneinander spielen und prüfen, ob sie regelkonform ablaufen.

| Bereich | Technik |
| --- | --- |
| [Web-App](apps/web) | React, Vite |
| [Spielserver](apps/cloudflare) | Cloudflare Workers, Durable Objects, WebSockets, alternativ [Node.js](apps/server) |
| [Regeln und Bots](packages/engine) | TypeScript, Vitest |

Wer den Code selbst starten möchte, findet alles Nötige unter [Entwickeln und online stellen](docs/entwicklung.md).

## Lizenz

Der Code steht unter der [GNU General Public License v3.0](LICENSE).
