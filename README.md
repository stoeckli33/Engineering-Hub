# Engineering-Hub

Engineering-Hub ist eine modulare Web-App für technische und wissenschaftliche Anwendungen. Das Grundgerüst umfasst das Dashboard, die Kategorienavigation, Anwendungsseiten und gemeinsame UI-Komponenten.

## Zielsetzung

Die Plattform soll wiederkehrende Berechnungen und Datenanalysen im Browser bündeln. Eigenständige Module lassen sich schrittweise ergänzen und nutzen gemeinsame Komponenten für Eingabe und Darstellung. Lokale Speicherung ist geplant.

## Geplante Funktionen

- Technische Berechnungen mit nachvollziehbaren Eingaben, Einheiten und Ergebnissen.
- Analyse lokal ausgewählter PDF-, Excel- und weiterer Dateien.
- Interaktive Diagramme zum Erkunden und Vergleichen von Mess- und Berechnungsdaten.
- Offline-Nutzung ausgewählter Module und Wiederverwendung lokal gespeicherter Daten.

## Anwendungskategorien

| Bereich | Geplanter Einsatz |
| --- | --- |
| Pumpentechnik | Hydraulische Anlagenberechnung, Pumpenauslegung und Kennlinienvergleich |
| Plant Guide | Beleuchtungsberechnungen für Pflanzenvitrinen |
| Maschinenbau | Technische Berechnungen für Anwendungen im Maschinenbau |
| Dateianalyse | Auswertung von PDF-, Excel- und weiteren Dateien |
| Datenvisualisierung | Interaktive Diagramme und Datenvergleiche |

## Technologie-Stack

| Einsatz | Technologie | Stand |
| --- | --- | --- |
| Benutzeroberfläche | React, TypeScript und CSS | Eingerichtet |
| Entwicklung und Build | Node.js, npm und Vite | Eingerichtet |
| Navigation | React Router mit Hash-Routing | Eingerichtet |
| Automatisierte Tests | Vitest | Eingerichtet |
| Interaktive Diagramme | Plotly.js | Geplant |
| Lokale Datenspeicherung | IndexedDB | Geplant |
| Offline-Nutzung | Progressive Web App (PWA) | Geplant |
| Veröffentlichung | GitHub Pages | Geplant |

## Architektur

Dark Anthracite ist das Startdesign. Der Schalter in der Kopfzeile wechselt zu Light Sand und speichert die Auswahl im Browser. Farbpaletten, Kartengrössen und Animationen sind zentral definiert. [Designsystem](src/styles/design-system.css)

Navigation und lokale Suche übernehmen neue Registereinträge automatisch. Optional ergänzen `searchTerms`, `synonyms` und `searchContent` den Suchindex. Die Suche lässt sich auch mit `Ctrl+K` oder `Cmd+K` öffnen. [Tool-Register](src/app/toolRegistry.ts)

Das zentrale, typisierte Tool-Register bildet die Hierarchie der Kategorien, Unterkategorien und Anwendungen ab. Einträge beschreiben ID, Titel, Beschreibung, Symbol und Pfad. `category` verweist auf die ID der übergeordneten Kategorie. Kategorien können untergeordnete Einträge enthalten, Tools können ein Anwendungsmodul referenzieren. Routing, Navigation und Karten verwenden dieselben Registerdaten. Beim Hash-Routing steht der Pfad hinter `#` in der URL, damit sich auch tiefe Links auf einem statischen Host öffnen lassen. [Tool-Register](src/app/toolRegistry.ts)

Eine Kategorie mit `defaultChildId` öffnet an ihrem Pfad direkt den angegebenen Eintrag aus ihrer `children`-Liste. Weitere Einträge sind über den aufklappbaren Navigationszweig erreichbar. [Beispiele im Tool-Register](src/app/toolRegistry.ts)

`OverviewPage` rendert das Dashboard und jede weitere Übersicht aus den übergebenen Einträgen. Die Kartenzahl folgt der Eintragsliste und hängt weder von der Kategorie noch von der Hierarchieebene ab.

`ToolPage` stellt das gemeinsame Layout für Anwendungen bereit. Über `slots` können Module Eingaben, Einstellungen, Ergebnisse, Diagramme, Tabellen, Formeln, Warnungen, Quellen sowie Import und Export als React-Inhalte übergeben. Die Seite zeigt die belegten Bereiche an. Zusätzliche individuelle Inhalte lassen sich als `children` einfügen.

| Pfad | Verantwortung |
| --- | --- |
| `src/main.tsx` | Browser-Einstieg mit Hash-Router |
| `src/app/` | Tool-Register, Routen und Navigation |
| `src/pages/` | `OverviewPage` und `ToolPage` |
| `src/components/` | Gemeinsame Karten, Formularfelder, Ergebnis- und Darstellungsbausteine sowie Seitenlayout |
| `src/styles/design-system.css` | Gemeinsame Designwerte und Komponentenstile |
| `src/modules/` | Eigenständige Anwendungsoberflächen und Moduldateien |

Jede implementierte Anwendung erhält einen eigenen Ordner unter `src/modules/`. Ergänze dort bei Bedarf getrennte Dateien für Oberfläche, Berechnung, Typen, Validierung, Referenzdaten und Tests. Wiederverwendbare Physikfunktionen und Einheitenumrechnungen können zentral bereitgestellt werden. Die verbindlichen Regeln für Änderungen stehen in [AGENTS.md](AGENTS.md).

## Register erweitern

1. Ergänze einen Eintrag mit `kind: 'category'` in `children` des Dashboards oder einer bestehenden Kategorie. Trage unter `category` die ID des übergeordneten Eintrags ein. Vergib eine eindeutige ID und einen eindeutigen Pfad unter dem Pfad der übergeordneten Kategorie. Ergänze Titel, Beschreibung, Symbol und eine `children`-Liste. Der Entwicklungsstatus ist für Kategorien optional.
2. Lege für ein neues Tool einen eigenen Ordner unter `src/modules/` an. Exportiere eine React-Komponente mit `ToolModuleProps`, verwende `ToolPage` und übergib die benötigten Inhalte. Setze im zugehörigen Eintrag `kind: 'tool'`, `status` und `module`. Ein Eintrag mit `status: 'planned'` kann vorab ohne `module` angelegt werden. Die Statuswerte `in-development` und `available` setzen ein Modul voraus. [Beispiel Pumpenauslegung](src/modules/pump-sizing/PumpSizingPage.tsx)
3. Prüfe, ob Navigation, Übersichtskarte und Direktaufruf zum neuen Eintrag führen. Führe die automatisierten Tests, die Typprüfung und den Produktions-Build aus.

## Installation und lokale Entwicklung

Verwende Node.js 22 ab Version 22.12 oder Node.js 24 und neuer. Installiere die Abhängigkeiten mit `npm ci`. Starte anschliessend den Entwicklungsserver mit `npm run dev`.

| Befehl | Zweck |
| --- | --- |
| `npm ci` | Abhängigkeiten aus der Paket-Lockdatei installieren |
| `npm run dev` | Lokalen Entwicklungsserver starten |
| `npm test` | Automatisierte Tests mit Vitest ausführen |
| `npm run typecheck` | TypeScript-Typen prüfen |
| `npm run build` | Statischen Produktions-Build in `dist/` erzeugen |
| `npm run preview` | Produktions-Build lokal ansehen |

## Offline-Funktionalität

Ein Service Worker soll die Anwendungsdateien beim Online-Aufruf zwischenspeichern. Danach sollen ausgewählte Module mit den lokal verfügbaren Dateien und Daten offline nutzbar sein. Die Offline-Funktionalität ist geplant.

## Lokale Datenspeicherung

IndexedDB soll Eingaben, Einstellungen und ausgewählte Ergebnisse im jeweiligen Browserprofil speichern. Eine geräteübergreifende Synchronisierung ist derzeit nicht vorgesehen. Browserdaten können durch das Löschen von Websitedaten verloren gehen.

## Geplante Veröffentlichung über GitHub Pages

Der Vite-Build verwendet relative Asset-Pfade. Die spätere Veröffentlichung über GitHub Pages soll per GitHub Actions erfolgen.

## Entwicklungsroadmap

1. Git-Repository und Projektdokumentation initialisieren.
2. Vite-, React- und TypeScript-Grundgerüst mit Vitest, Tool-Register, Navigation und gemeinsamen Seitenkomponenten einrichten.
3. Erste Berechnungsmodule mit Testfällen und Diagrammen entwickeln.
4. Dateianalyse, lokale Speicherung und Offline-Nutzung umsetzen.
5. Den statischen Build über GitHub Pages veröffentlichen.

## Aktueller Entwicklungsstatus

Die Anlagenberechnung führt vom Projektnamen über Berechnungsziel und Eingaben zum Rohrnetz und zum gesuchten Ergebnis. Der Bernoulli-Rechenweg setzt die berechneten Werte ein und markiert entfallende Terme. Rohrabschnitte lassen sich in der Skizze zwischen Saug- und Druckseite verschieben. Anfangs- und Endhöhen der Abschnitte liefern Bezugspunkte für den lokalen Druckverlauf. [Umsetzung und Prüfbericht](docs/pumpentool-erweiterung.md) · [Übersicht der Visualisierungen](docs/pumpentool-visualisierungen.md)

Ab drei Q-H-Stützpunkten zeigt das gemeinsame Diagramm die stückweise linear interpolierte Pumpenkennlinie und die Schnittpunkte mit der Anlagenkennlinie. Wirkungsgrad, Wellenleistung und NPSH erforderlich lassen sich als optionale Herstellerdaten ergänzen. Weitere aufklappbare Bereiche enthalten die Geschwindigkeitsdreiecke, die Leistungsrechnung, NPSH, Drehzahlregelung und Teilstromrechnung. Die Referenztests prüfen die modellierbaren Teilaufgaben aus den TU-Graz- und KSB-Unterlagen. [Validierungsbericht](docs/anlagenberechnung-validierung.md) · [Relevanzmatrix](docs/anlage-relevanzmatrix.md) · [Technische Roadmap](docs/pump-engineering-roadmap.md)

Dateiverarbeitung, dauerhafte Speicherung, Offline-Unterstützung und Veröffentlichung gehören zum weiteren Ausbau von Engineering-Hub.
