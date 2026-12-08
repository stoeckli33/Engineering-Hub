# Überarbeitung der Anlagenberechnung

## Bedienung und Dateien

| Bereich | Geänderte und ergänzte Dateien | Änderung |
| --- | --- | --- |
| Eingaben und Pumpenkennlinie | `ProjectInputs.tsx`, `PumpCurveEditor.tsx`, `PumpCalculationParts.tsx`, `pumpCharacteristics.ts`, `pump-layout.css`, `SystemPage.tsx` | Zweispaltige Eingaben mit fest sichtbarer Anlagenskizze, Volumenstrom vor Fördermedium und eingeklappten Ergänzungen. Die Kennlinientabelle behält drei initiale Stützpunkte, verwendet wählbare Einheiten und scrollt auf kleinen Bildschirmen in ihrem eigenen Bereich. |
| Widerstände und Rohrnetz | `ResistanceEditor.tsx`, `resistanceFormulas.ts`, `PipeEditor.tsx`, `PipeSketch.tsx`, `pipeOrder.ts`, `InstallationVisuals.tsx`, `TechnicalVisual.tsx`, `hydraulicVisualData.ts`, `pipe-layout.css` | Formeln und Rauigkeitsreferenz stehen zentral. Rohrnetz und Abschnittsliste führen zum ausgewählten Editor. Duplikate erhalten eigene Abschnitts- und Bauteil-IDs. Benannte Knoten bleiben beim Verschieben erhalten, mögliche Konflikte werden angezeigt. |
| Rohr- und Bauteilreferenzen | `rffPipeData.ts`, `rffMaterialData.ts`, `ksbRoughnessData.ts`, `ksbComponentData.ts`, `pipeReferenceValues.ts`, `fittingReferenceValues.ts`, `PipeReferenceFields.tsx`, `SystemFittingEditor.tsx`, `FittingFields.tsx`, `reference-layout.css` | Lokale Referenzdaten, D- und DN/NPS-Modi, manuelle Überschreibungen, Mengensteuerung und wiederverwendbare benutzerdefinierte Bauteile. |
| Bilanz und Höhen | `model.ts`, `elevation.ts`, `hydraulics.ts`, `curve.ts`, `parallel.ts`, `inverse.ts`, `InversePanel.tsx` | Das Knotenmodell prüft Höhenbeziehungen, die Hauptrechnung und die Anlagenkennlinie verwenden dieselbe Bilanz. Die Umkehrrechnung schreibt das Ergebnis in das aktive Durchmessermodell. Das optionale Prozentmodell ersetzt die detailberechnete Saugseite. |
| NPSH | `NpshPanel.tsx`, `npshInputs.ts`, `npshCalculation.ts`, `npsh-layout.css`, `formulas.ts`, `waterSaturation.ts` | Gemeinsame Eingabemaske für Behälter und Saugstutzen, verknüpfte Einzelwerte und lokales Wiederherstellen. Das Diagramm unterscheidet die berechenbare Kennlinie vom einzelnen gemessenen Flanschpunkt. |
| Projektdaten und Navigation | `projectStorage.ts`, `projectLibrary.ts`, `localProjectStore.ts`, `projectDefaults.ts`, `project.ts`, `ProjectPage.tsx`, `registry.ts`, `anlagenauslegung/designProjects.ts`, `ProjectsPage.tsx`, `EditorPage.tsx`, `DiagramInspector.tsx`, `diagramEditing.ts` | Unabhängige Projektablagen und unveränderte Anordnung der numerischen Projektübersicht. Der grafische Editor bearbeitet seine Stoffwerte am eigenen Projekt. |

Die Oberflächen verwenden `ToolPage`, `CalculationTemplate`, `FormulaPanel`, `QuantityField`, `InputField`, `SelectField`, `Button`, `DataTable`, die vorhandenen technischen SVG-Komponenten und die zentralen Designtokens. `IconButton` erhält ein Verknüpfungssymbol für die Wiederherstellung von NPSH-Werten. `TraceMath` übergibt React bei unbenannten MathML-Kindelementen keinen Schlüsselwert mehr. Damit entfällt der im Browser beobachtete doppelte Schlüssel `null`.

## Lokale Referenzdaten

| Referenz | Umfang | Quelle |
| --- | --- | --- |
| Rohrabmessungen und Wanddicken | 687 Kombinationen, davon 97 DIN, 99 ISO, 176 EN und 315 ASME. | rff-Grundlagenkatalog, gedruckte S. 82–83. |
| Rohrwerkstoffe | 115 Zuordnungen, davon 41 für Rohre, 34 für Flansche und 40 für Formstücke. | rff-Grundlagenkatalog, gedruckte S. 76–77. |
| Rohrrauigkeit | 26 graphisch abgelesene Bereiche. Der obere Referenzwert dient als Vorschlag in µm. | KSB, S. 20, Tabelle 3. |
| Armaturen | 21 Varianten mit 255 nach DN aufgelösten Wertebereichen und einem allgemeinen Wertebereich. | KSB, S. 22, Bild 13, und S. 23, Tabelle 5. |
| Formstücke | 75 geometrisch beschriebene Varianten, einschliesslich sechs Übergangsreihen mit je fünf Stützstellen. | KSB, S. 24–25, Tabellen 6–8. |
| Wasser bei Sättigung | 164 Temperaturstützstellen für Dampfdruck und Dichte, davon 25 mit separat tabellierter kinematischer Viskosität. | KSB, S. 42, Tabelle 12. |

Die lokal verfügbare deutsche KSB-Ausgabe ist die 5. Auflage von 2005. Tabellen und Skizzen wurden als gerenderte PDF-Seiten geprüft. Für Rohrmasse und Werkstoffe war der benannte zweiseitige rff-Auszug im Arbeitsbereich nicht vorhanden. Verwendet wurden die entsprechenden gerenderten Tabellen im deutschen rff-Grundlagenkatalog von 2019. Die beiden Sollwerte betragen 107,10 mm für ISO DN 100 Reihe 3 und 102,26 mm für ASME NPS 4 Schedule 40. [KSB-Ausgabe](https://files.vogel.de/vogelonline/vogelonline/companyfiles/11257.pdf) · [rff-Grundlagenkatalog](https://wlw-1-company-facts-media20191122174836234900000006.s3.eu-central-1.amazonaws.com/af67c948-b732-4113-8fed-f51e41f805ce.pdf)

Leere Tabellenfelder bleiben leer. EN-10253-2-Reihen gelten für Formstücke nach EN 10253-2. Werkstoffbezeichnungen dokumentieren die Vergleichstabelle. Rauigkeiten beschreiben eine hydraulische Referenz in der angegebenen Werkstoffgruppe und im angegebenen Oberflächenzustand. Für die Armaturen gelten unter anderem gleichmässige Anströmung, Kaltwasser sowie vollständige Öffnung. Im Beiwert enthaltene Nachlaufverluste erscheinen einmal in der Bilanz.

## Rechenverfahren

- Die Rohrdimension liefert `Dᵢ = Dₐ − 2s`. `A = π Dᵢ² / 4`, `v = Q/A` und `Re = vDᵢ/ν` verwenden denselben wirksamen Innendurchmesser. Bis `Re = 2320` gilt `λ = 64/Re`. Ab `Re = 4000` löst die Standardschaltung Colebrook mit Bisektion in `1/√λ`. Dazwischen interpoliert das Modul linear. Vorhandene, intern vorgegebene Reibungsbeiwerte bleiben auswertbar.
- `ζᵣ = λ L/Dᵢ`, `Hᵥ,ᵣ = ζᵣ v²/(2g)` und `Hᵥ,ᵢ = Nᵢ ζᵢ vᵢ²/(2g)` verwenden die jeweiligen lokalen Querschnitte. Die Berechnung summiert die Verlusthöhen und bildet `Δpᵥ = ρgHᵥ`. Stützstellen der KSB-Übergänge werden linear über das zulässige Durchmesserverhältnis interpoliert. Benutzerdefinierte Verluste mit einem ausdrücklich eingegebenen Referenzvolumenstrom verwenden das gewählte quadratische Gesetz. Direkte Punktwerte erscheinen am Berechnungspunkt.
- Das pauschale Modell setzt `Hᵥ,S = x/100 · Hᵥ,D`. Die gespeicherte Saugseite bleibt beim Umschalten verfügbar. Das Modell gilt für die Bernoulli-Bilanz, die Anlagenkennlinie und die saugseitige NPSH-Auswertung.
- Das Höhenmodell prüft `|Δzᵢ| ≤ Lᵢ`, gemeinsame Knoten und geschlossene Höhenzyklen. Es nutzt die Endpunkthöhen des verbundenen Netzes und konfigurierte Anschlussversätze. Eine bekannte manuelle Gesamthöhe wirkt auf den geodätischen Term der Hauptbilanz. Der NPSH-Zulauf benötigt eine separat zuordenbare Saugflanschhöhe. Bestehende Projekte mit zwei absoluten Grenzhöhen können diese Eingaben weiterhin verwenden.
- Die NPSH-Berechnung wählt bei eindeutigen Daten den Ist- und sonst den Soll-Betriebspunkt. Die Saugverluste werden für den ausgewählten Volumenstrom neu berechnet. Bei Wasser werden Sättigungsdampfdruck, Dichte und kinematische Viskosität zwischen den jeweils publizierten Temperaturstützstellen linear interpoliert. Der Saugstutzenansatz nutzt den statischen Absolutdruck und die Geschwindigkeitshöhe am Stutzen, mit einem optionalen geometrischen Abstand zur Bezugsebene. Für `ΔNPSH = NPSHᵥₒᵣₕ − NPSHₑᵣ𝒻` gilt bei vorhandener Anforderung eine positive Differenz als erfüllt.

## Migration und funktionale Trennung

Das lokale Version-2-Format nimmt optionale Felder für Abmessungen, Referenz-IDs, Höhen, Saugverluste und NPSH auf. Direkte Durchmesser, Rauigkeiten, manuelle ζ-Werte, Mengen, die Abschnittsreihenfolge und bestehende Knotenbezeichnungen werden weiter gelesen. Hydraulisch eindeutige Zeichnungsprojekte aus der früheren gemeinsamen Ablage können einmalig als numerische Momentaufnahme übernommen werden. Die Zeichnung bleibt separat im grafischen Editor gespeichert. Zeichnungsprojekte ohne eindeutigen Pfad bleiben im Editor zugänglich. Die beiden neuen lokalen Speicherschlüssel werden unabhängig geschrieben.

Für eine mögliche spätere Integration sind zwei Varianten vorgesehen. Ein gemeinsames Projekt könnte zwei verknüpfte Arbeitsblätter im Projektüberblick führen, mit Erstellen, Öffnen, Speichern, Duplizieren und Löschen. Alternativ könnte ein gemeinsamer Einstieg «Anlagenberechnung» Tabs für den grafischen Editor und die numerische Rechnung anbieten. Die jetzige Implementierung hat je einen eigenständigen Einstieg.

## Fachliche Grenzen und Referenzprüfung

- Für verzweigte Netze prüft die Höhenrechnung die Übereinstimmung gemeinsamer Knoten. Die Einzelstrangrechnung weist erkannte Verzweigungen zurück. Für hydraulische Teilströme steht der bestehende Parallelrechner zur Verfügung.
- Die KSB-Tabelle mit T-Stück-Werten enthält vom Volumenstromverhältnis und Strömungsweg abhängige Druckumverteilung, teils mit vorzeichenbehafteten Beiwerten. Diese benötigt ein passendes Knotenmodell. Die dynamische Hydrostop-Kennlinie und die Öffnungsdiagramme sind keine universellen Einzelbeiwerte. Die bisherigen Eingabemöglichkeiten für bekannte Beiwerte und Herstellerdaten bleiben verfügbar.
- Die bekannten Abweichungen in den TU-Graz-Musterlösungen bleiben dokumentiert, etwa die widersprüchlichen Leitungslängen in Übungen 13 und 16. Die vorhandenen Sollwerte, Ablesetoleranzen und analytischen Vergleichsrechnungen werden weiter verwendet. [Referenzbericht](anlagenberechnung-validierung.md)
- Bei einer öffentlichen Weitergabe der umfangreichen Datenauszüge sind die Nutzungsrechte zu klären. Die PDF-Dateien wurden ausserhalb der versionierten Änderungen geprüft.

## Ausgeführte Prüfungen

| Prüfung | Ergebnis |
| --- | --- |
| `npm test` | 313 Tests in 38 Dateien bestanden, einschliesslich der bestehenden Referenz- und Regressionstests. Neue Prüffälle stehen in `elevation.test.ts`, `npsh.test.tsx`, `resistanceSettings.test.tsx` und `technicalCatalog.test.ts`. |
| `npm run typecheck` | Bestanden. |
| `npm run build` | Bestanden. Vite meldet einen minifizierten JavaScript-Chunk von rund 697 kB. |
| Chromium | Eingabespalten, mobile Kennlinientabelle, drei initiale Zeilen und Zeilenaktionen, Rohrnetzskizze mit Drag-and-drop, Duplizieren, D/DN/NPS, Rauigkeitsreferenz, Bauteilsuche, Mengen, pauschaler Saugverlust, NPSH-Verknüpfung und Routen geprüft. Der Seitenreload erhielt Abschnitte, Reihenfolge, DN und Mengen. Die Darstellung wurde auf Desktop, Tablet und Smartphone in Dark Anthracite und Light Sand kontrolliert. |
| Lint | Im Projekt ist kein Lint-Skript eingerichtet. |

Lokale Screenshots liegen unter `tmp/engineering-inputs-dark-1440.png`, `tmp/engineering-curve-light-390.png`, `tmp/anlagenberechnung-einstellungen-light.png`, `tmp/anlagenberechnung-rohrabschnitt-mobil.png` und `tmp/npsh-dark-1366.png`.
