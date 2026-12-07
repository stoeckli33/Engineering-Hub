# PIPEBRAIN-Integration · STEP 2

Unter **Fluidmechanik → Anlagenauslegung** stehen die Projektverwaltung, zwei Anlagenvorlagen und der grafische Anlageneditor zur Verfügung. In der Anlagenberechnung führt **Zum Anlageneditor** zum aktiven Projekt. Im Editor führt **Zur Anlagenberechnung** zurück zum selben Datensatz.

## Komponenten und gemeinsame Daten

- Der durchsuchbare Bauteilkatalog steht in der Anlagenberechnung und im Editor zur Verfügung. Er umfasst unter anderem Ventile, Bögen, T-Stücke, Ein- und Ausläufe, Querschnittswechsel, Filter, Siebe und Apparate. Für geeignete Bauformen gibt es definierte Startwerte. Filter, Geräte und Armaturen ohne passende Geometriedaten benötigen Hersteller- oder Messwerte.
- Jedes Einsetzen erzeugt eine neue Bauteilinstanz. Projektbezogene Änderungen betreffen diese Instanz. **Als eigenes Bauteil speichern** legt eine separate Vorlage auf dem Gerät ab. Die Tabelle in der Anlagenberechnung zeigt Anzahl, ζ und das auf den Rohrquerschnitt umgerechnete Σζ.
- Je nach Bauteil stehen konstantes ζ, Crane, Hooper, Darby, geometrische Verengung und Erweiterung, Kv/Cv und Druckverlust bei Referenzstrom zur Verfügung. Für stellungsabhängige Armaturen werden Kvs, die tatsächliche Öffnung und die inhärente Herstellerkennlinie eingetragen. Gleichprozentige Kennlinien benötigen zusätzlich das Stellverhältnis. Die Modellierung gilt für die eingegebene Stellung. [Spirax Sarco · Kvs und Ventilkapazität](https://www.spiraxsarco.com/learn-about-steam/control-hardware-electric-pneumatic-actuation/control-valve-capacity) · [Herstellerbeispiel für lineare und gleichprozentige Kennlinien](https://content.spiraxsarco.com/-/media/spiraxsarco/international/documents/us/ti/k_series-ti-p305-11-us.ashx#page=1)
- Die Starterbibliotheken enthalten vier Schedule-40-Rohrgrössen mit DN, Abmessungen und abgeleitetem Innendurchmesser, Handelsstahl mit Referenzrauheit, Wasser bei 20 °C und eine synthetische Pumpenkennlinie. Rohrdaten lassen sich beim Bearbeiten einer Leitung übernehmen. Die Pumpenkennlinie und die Drehzahl können auf der Pumpenkomponente gewählt oder manuell erfasst werden. [ASME B36.10M · Rohrabmessungen](https://energy-steel.com/wp-content/uploads/2024/11/ASME-B36.10M.pdf#page=13) · [NIST · Stoffdaten](https://webbook.nist.gov/chemistry/fluid/)

## Editor und Speicherung

Komponenten lassen sich auf der Zeichenfläche platzieren, ziehen, auswählen, duplizieren und löschen. Leitungen und Bypässe werden in Fliessrichtung zwischen zwei Komponenten verbunden. Die Darstellung führt Leitungen orthogonal. Fangraster, Zoom, Verschieben, Rückgängig und Wiederholen sind über die Werkzeugleiste erreichbar. Die grafische Position und der hydraulische Rohrleitungsverlauf sind unabhängig. Längen, Innendurchmesser, Rauigkeit, Höhen und Einbauten werden im Eigenschaftenbereich manuell erfasst.

Ein Projekt enthält die gemeinsamen Eingaben für Rohre, Einbauten, Fördermedium, Randbedingungen und Pumpendaten. Die Zeichenfläche ergänzt Knoten, Positionen und Verbindungen. Ein eingezeichneter Einbau wird am einlaufenden Rohr geführt. Änderungen in der Anlagenberechnung und im Editor landen im selben Projekt. Mehrere Projekte, inklusive eines vorhandenen Projekts aus STEP 1, werden lokal versioniert gespeichert. Ein JSON-Import fügt ein Projekt hinzu. Ein Duplikat erhält eigene IDs, seine Verbindungen werden auf diese IDs abgebildet.

Berechnet werden durchgehende offene Stränge mit zwei Bilanzgrenzen sowie einzelne geschlossene Umläufe mit einer Pumpe. Offene Stränge können auch nur auf die erforderliche Förderhöhe ausgelegt werden. Mehrere Pumpenknoten, offene Verbindungen und Verzweigungen können gezeichnet und gespeichert werden. Der Editor meldet, wenn für das dargestellte Schema keine hydraulische Auswertung bereitsteht. Ein geschlossener Ventilquerschnitt und aktive Netzregelung setzen ein weiterführendes Netzmodell voraus. Die Projekte können schrittweise ergänzt werden. Die automatische Schemagenerierung gehört zu STEP 3.

## Prüfung

Die bereitgestellte HTML-Datei wurde lokal als technische Referenz für das Bauteilmodell, die Editorfunktionen und den Originalsolver verwendet. Die eingebettete Referenzbibliothek enthält 19 Übungen mit 37 Varianten. Neun Varianten aus sieben Übungen wurden mit dem isoliert ausgeführten Originalsolver kontrolliert. Sieben geeignete Anlagenanteile wurden zusätzlich als Schema gegen die vorhandene Anlagenberechnung geprüft. Diese Regression prüft die Übernahme der Eingaben und die Gleichheit des vom Hub berechneten Anlagenanteils. Pumpenbetriebspunkte aus verschiedenen Kennlinien und komplexeren Netzvarianten sind nur bei gleichen Randbedingungen direkt vergleichbar.

| Direkt vergleichbarer Fall | PIPEBRAIN | Engineering-Hub als Schema |
| --- | ---: | ---: |
| Übung 1 · Förderhöhe bei 79.2 m³/h | 0.49440 m | 0.49415 m |
| Übung 5 · Förderhöhe bei 15 m³/h | 116.05286 m | 116.01552 m |
| Übung 14 · Förderhöhe bei 400 m³/h | 23.06954 m | 23.06405 m |

Die Hub-Bilanz verwendet (g = 9.81,\mathrm{m/s^2}), der Originalsolver (g = 9.80665,\mathrm{m/s^2}). Bei Übung 1 unterscheiden sich ausserdem Diffusoransatz und kleine Verbindungsverluste, bei Übung 5 die Darstellung des prozentualen Saugverlustanteils. [STEP-1-Rechenvergleich](pipebrain-step-1.md)

Die automatisierten Tests decken Katalogvorgaben, eigene Vorlagen, Stellungskennlinien, Topologieprüfung, unveränderte Hydraulik beim Verschieben, Projektversionen und gemeinsam verwendete Referenzfälle ab. Die Produktionsprüfung in Chrome unter `/Engineering-Hub/` umfasst Projektverwaltung, Bedienung der Zeichenfläche, Bauteilsuche, Wechsel beider Arbeitsansichten sowie Dark Anthracite und Light Sand auf Desktop-, Tablet- und Mobilbreite. [STEP-2-Tests](../src/modules/pump-engineering/anlagenauslegung/step2.test.tsx)

## Geänderte Bereiche

- `src/hydraulics/` enthält Rechenkern, Projektdaten, Topologieprüfung, Referenzdaten und lokale Speicherung. Die bisherigen Importpfade der Anlagenberechnung verweisen auf dieselben Implementierungen.
- `src/modules/pump-engineering/anlagenauslegung/` enthält Projektverwaltung, Vorlagen, Zeichenfläche, Eigenschaftenbereich und Integrationstests.
- `ComponentPicker.tsx`, `PipeEditor.tsx`, `PipeSketch.tsx`, `ProjectInputs.tsx` und `SystemPage.tsx` verbinden die kompakte Anlagenberechnung mit dem Katalog und dem gemeinsamen Projekt. `registry.ts` und `paths.ts` registrieren die Navigationspfade.
