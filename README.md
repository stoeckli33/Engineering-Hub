# Engineering-Hub

Engineering-Hub ist als modulare, öffentlich zugängliche Web-App für technische und wissenschaftliche Anwendungen geplant.

## Zielsetzung

Die Plattform soll wiederkehrende Berechnungen und Datenanalysen im Browser bündeln. Eigenständige Module sollen sich schrittweise ergänzen lassen und gemeinsame Komponenten für Eingabe, Darstellung und lokalef Speicherung nutzen.

## Geplante Funktionen

- Technische Berechnungen mit nachvollziehbaren Eingaben, Einheiten und Ergebnissen.
- Analyse lokal ausgewählter PDF-, Excel- und weiterer Dateien.
- Interaktive Diagramme zum Erkunden und Vergleichen von Mess- und Berechnungsdaten.
- Offline-Nutzung ausgewählter Module und Wiederverwendung lokal gespeicherter Daten.

## Anwendungskategorien

| Bereich | Geplanter Einsatz |
| --- | --- |
| Pumpentechnik | Pumpenauslegung und Vergleich von Pumpenkennlinien |
| Pflanzenvitrine | Beleuchtungsberechnungen für Pflanzenvitrinen |
| Maschinenbau | Technische Berechnungen für Anwendungen im Maschinenbau |
| Dateianalyse | Auswertung von PDF-, Excel- und weiteren Dateien |
| Datenvisualisierung | Interaktive Diagramme und Datenvergleiche |

## Technologie-Stack

| Einsatz | Geplante Technologie |
| --- | --- |
| Benutzeroberfläche | React, TypeScript und CSS |
| Entwicklung und Build | Node.js, npm und Vite |
| Interaktive Diagramme | Plotly.js |
| Lokale Datenspeicherung | IndexedDB |
| Offline-Nutzung | Progressive Web App (PWA) |
| Automatisierte Tests | Vitest |
| Veröffentlichung | GitHub Pages |

## Geplante modulare Ordnerstruktur

```text
Engineering-Hub/
├── public/                    # Statische Dateien und PWA-Manifest
├── src/
│   ├── app/                   # Einstieg und Navigation
│   ├── modules/
│   │   ├── pumps/             # Pumpentechnik
│   │   ├── plant-lighting/    # Beleuchtung für Pflanzenvitrinen
│   │   ├── mechanical/       # Maschinenbau
│   │   ├── file-analysis/     # Dateianalyse
│   │   └── visualization/    # Diagramme und Datenvergleiche
│   └── shared/                # Gemeinsame Komponenten und Datenzugriff
└── tests/                     # Modulübergreifende Tests
```

## Installation und lokale Entwicklung

Für die Initialisierungsphase genügt Git. Die npm-Befehle werden verfügbar, sobald das Vite-Grundgerüst und die Paketkonfiguration angelegt sind. Dafür sind Node.js und npm vorgesehen.

| Geplanter Befehl | Zweck |
| --- | --- |
| `npm ci` | Abhängigkeiten aus der Paket-Lockdatei installieren |
| `npm run dev` | Lokalen Entwicklungsserver starten |
| `npm test` | Automatisierte Tests mit Vitest ausführen |
| `npm run build` | Statischen Build erzeugen |

## Offline-Funktionalität

Ein Service Worker soll die Anwendungsdateien beim Online-Aufruf zwischenspeichern. Danach sollen ausgewählte Module mit den lokal verfügbaren Dateien und Daten offline nutzbar sein. Die Offline-Funktionalität ist geplant.

## Lokale Datenspeicherung

IndexedDB soll Eingaben, Einstellungen und ausgewählte Ergebnisse im jeweiligen Browserprofil speichern. Eine geräteübergreifende Synchronisierung ist derzeit nicht vorgesehen. Browserdaten können durch das Löschen von Websitedaten verloren gehen.

## Geplante Veröffentlichung über GitHub Pages

Der statische Vite-Build soll später über GitHub Pages bereitgestellt werden. Dazu soll der Vite-Basispfad für die Zieladresse konfiguriert und der Build per GitHub Actions veröffentlicht werden.

## Entwicklungsroadmap

1. Git-Repository und Projektdokumentation initialisieren.
2. Vite-, React- und TypeScript-Grundgerüst mit Vitest einrichten.
3. Erste Berechnungsmodule mit Testfällen und Diagrammen entwickeln.
4. Dateianalyse, lokale Speicherung und Offline-Nutzung umsetzen.
5. Den statischen Build über GitHub Pages veröffentlichen.

## Aktueller Entwicklungsstatus

Das Projekt befindet sich in der Initialisierungsphase. Vorhanden sind die Projektdokumentation und die Git-Regeln für zu ignorierende Dateien. Anwendungsgrundgerüst, Module, Tests, Offline-Unterstützung und Veröffentlichung sind geplant.
