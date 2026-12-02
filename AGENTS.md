# Entwicklungsregeln für Engineering-Hub

## Gemeinsame Architektur

- Verwende vorhandene Komponenten, bevor du neue erstellst. Nutze `OverviewPage` für Übersichten auf jeder Hierarchieebene und `ToolPage` für Anwendungsseiten.
- Vermeide redundante Seitenlayouts und Designparameter. Verwende die zentralen UI-Komponenten und die Werte des gemeinsamen Designsystems. Definiere innerhalb einzelner Module keine eigenen Designsysteme.
- Registriere Kategorien, Unterkategorien und Anwendungen in `src/app/toolRegistry.ts`. Leite Navigation und Übersichtskarten aus diesem Register ab.
- Lege jede Anwendung in einem eigenen Modulordner ab. Trenne dort Benutzeroberfläche, Berechnungslogik, Datentypen, Eingabevalidierung, Referenzdaten und automatisierte Tests, sobald sie benötigt werden. Gemeinsame physikalische Funktionen und Einheitenumrechnungen dürfen als zentrale Hilfsfunktionen bereitgestellt werden.
- Halte Änderungen an einem einzelnen Tool grundsätzlich auf dessen Modul beschränkt. Ergänze bei neuen Tools den zugehörigen Eintrag im Register. Vermeide fachliche Abhängigkeiten zwischen Anwendungsmodulen.
- Begründe Änderungen an globalen Komponenten und prüfe ihre Auswirkungen auf andere Module.
- Nimm keine unbeauftragten Änderungen an anderen Anwendungen vor. Kläre grundlegende Architekturänderungen vor der Umsetzung ab.

## Prüfung vor Abschluss

Prüfe nach jeder Erweiterung die bestehenden Funktionen mit den automatisierten Tests und überprüfe die Typen sowie den Produktions-Build.

```bash
npm test
npm run typecheck
npm run build
```

Beziehe bei Änderungen an Navigation oder Seitenlayouts die betroffenen Pfade und Ansichten in die Funktionsprüfung ein.
