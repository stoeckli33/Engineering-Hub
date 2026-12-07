# PIPEBRAIN-Integration · STEP 1

Die bestehende Anlagenberechnung verwendet weiterhin die Energiebilanz des Engineering-Hubs für stationäre inkompressible Strömung. Die Erweiterungen sitzen in den vorhandenen Bedienbereichen für Rohre, Einzelwiderstände und Pumpenschaltungen. Die Rechenkerne werden aus der React-Oberfläche unabhängig aufgerufen.

## Prüfung der Umsetzung

| Prüfpunkt | Status | Nachweis und Umfang |
| --- | --- | --- |
| PIPEBRAIN-HTML vollständig analysiert | teilweise umgesetzt | Die HTML-Struktur mit drei Skriptblöcken wurde erfasst. Der eigenständige Rechenkern wurde aus dem lokalen Original isoliert ausgeführt. Hydraulik, Tabellenprofile und ausgewählte Übungen wurden für STEP 1 untersucht. Der Editor, die eingebetteten Dokumente und sämtliche Übungsvarianten wurden dabei nur inventarisiert oder lagen ausserhalb der Detailprüfung. |
| Berechnungsengines verglichen | vollständig umgesetzt | Die nachstehenden Vergleiche decken die STEP-1-Modelle mit identischen Eingabedaten ab, einschliesslich dokumentierter Abweichungen bei der Rohrreibung, Interpolation und NPSH. |
| Gemeinsame Hydraulikbibliothek erstellt und angebunden | vollständig umgesetzt | Anlagenbilanz, Rohr- und Einzelverlust, lokale Berechnungen, NPSH und Pumpenkennlinien greifen auf die Modulberechnungen zu. Die bestehenden Eingaben, Formeln und Ergebnisse verwenden sie direkt. |
| Rohrabschnitte hinzufügen, löschen, duplizieren und verschieben | vollständig umgesetzt | Unter **Rohrabschnitte und Armaturen** lassen sich Abschnitte hinzufügen und im Schema bearbeiten. Duplikate erhalten neue IDs, auch für ihre Einbauten. Die Reihenfolge und die Saug- oder Druckseite sind änderbar. |
| Armaturen und Einzelwiderstände je Abschnitt zuordnen | vollständig umgesetzt | **Einbauten bearbeiten** öffnet die Bauteilauswahl des gewählten Abschnitts. Typ, Anzahl, Kennwerte und Bezugsquerschnitt sind bearbeitbar. In der Hauptleitung lassen sich Einbauten zwischen Abschnitten verschieben. |
| PIPEBRAIN-Komponentenbibliothek integriert | teilweise umgesetzt | Die für STEP 1 geeigneten Komponenten und Verfahren sind nativ verfügbar. Der Originalkatalog enthält 47 Einträge. Spezialbauformen, die Blechblende nach ISO 5167 und aktive Netzarmaturen sind noch offen. |
| Abhängige Berechnungen aktualisieren automatisch | vollständig umgesetzt | Für die vorhandenen Modelle aktualisieren Änderungen die jeweilige Bilanz, die Ergebnisfelder, die Formeln und die Kennlinie. Eine aktivierte Pumpenschaltung steuert den Ist-Betriebspunkt im Hauptdiagramm. Parallele Rohrstränge verwenden ihre eigene Teilstrombilanz. NPSH im Pumpenparallelbetrieb benötigt pumpenspezifische Saugdaten. |
| Berechnungen mit Referenzaufgaben validiert | teilweise umgesetzt | Zwei Originalvarianten, synthetische Vergleichsfälle und vorhandene TU-Graz- und KSB-Referenztests wurden gerechnet. Die vollständige Prüfung aller 37 PIPEBRAIN-Varianten gehört zu STEP 3. |

Im geprüften Git-Stand lagen die STEP-1-Änderungen nur im Arbeitsverzeichnis. Auf `main` konnten ausserdem der Vite- und der Jekyll-Workflow beide eine Pages-Veröffentlichung auslösen. Der alte Jekyll-Workflow wurde entfernt. Der vorhandene Vite-Workflow veröffentlicht `dist/` und umfasst die erforderlichen Pages-Berechtigungen. Die Prüfung erfolgte mit dem lokalen Produktionsbuild unter `/Engineering-Hub/`.

## Vergleich mit PIPEBRAIN v1.1.0

Der mitgelieferte Rechenkern wurde lokal getrennt von Oberfläche und Übungsbibliothek mit synthetischen Eingaben ausgeführt. Beide Programme rechneten mit Q = 0.010 m³/s, ρ = 1000 kg/m³, μ = 0.001 Pa·s, D = 0.10 m, L = 50 m und k = 0.10 mm. Die Einzelwiderstände waren zweimal ζ = 0.5, ein Kv = 25 und ein Apparat mit 4000 Pa bei Q_ref = 0.005 m³/s. Für den Pumpenfall waren die Höhen 2 und 8 m und die beiden Relativdrücke 0 und 15 kPa. Die Bilanzquerschnitte waren gleich gross. Die Zahlen stammen aus den eingegebenen Daten und dem jeweiligen Rechenverfahren.

| Vergleichsgrösse | PIPEBRAIN | Engineering-Hub | Ursache oder Entscheidung |
| --- | ---: | ---: | --- |
| Geschwindigkeit, m/s | 1.273239545 | 1.273239545 | Gleicher Kreisquerschnitt und Volumenstrom |
| Reynolds-Zahl | 127323.9545 | 127323.9545 | Äquivalente Formulierungen über Massenstrom und dynamische bzw. Volumenstrom und kinematische Viskosität |
| Darcy-λ nach Colebrook | 0.02170863546 | 0.02170863546 | Newton und Bisektion lösen dieselbe Gleichung. Die vorhandene monotone Bisektion bleibt Standard. |
| λ bei Re = 2200 und k/D = 0.001 | 0.032891039 | 0.029090909 | PIPEBRAIN interpoliert ab Re = 2000. Der bisherige Hub-Ansatz verwendet bis Re = 2320 die laminare Form. |
| λ nach Churchill bei Re = 3000 und k/D = 0.001 | 0.043691541 | 0.043691541 | Durchgängige Näherung in allen drei Regimen als Auswahl |
| Rohrreibung, Pa | 8798.179 | 8798.179 | Darcy–Weisbach |
| Summe der Einzelverluste, Pa | 224170.569 | 224170.569 | ζ, Kv und Referenzdruckverlust sind äquivalent bei identischen Bezugsdaten |
| Geodätische Höhe Δz, m | 6.000 | 6.000 | Gemeinsames Höhenniveau für Randbedingungen |
| Erforderliche Förderhöhe, m | 31.285775 | 31.277140 | g = 9.80665 bzw. 9.81 m/s². Die Hub-Skriptreferenzen verwenden 9.81. |
| Hydraulische Leistung, W | 3068.086 | 3068.287 | Gleicher Ansatz ρ·g·Q·H. Die Abweichung folgt aus dem geodätischen Druckanteil. |
| Wellenleistung bei η = 0.72, W | 4261.231 | 4261.510 | Beide teilen die hydraulische Leistung durch η |
| NPSH vorhanden am Saugflansch, m | 10.093763 | 10.172943 | PIPEBRAIN verwendet in diesem Fall den statischen Saugdruck. Zum gleichen statischen Druck gehört im Hub zusätzlich v²/(2g). |
| Verschaltung in Serie bei H = 36 m, m³/s | 0.010000 | 0.010000 | Förderhöhen bei gleichem Durchfluss addiert |
| Parallelverschaltung bei H = 16 m, m³/s | 0.024000 | 0.024000 | Teilströme bei gleicher Förderhöhe addiert |

Die erweiterte Bernoulli-Gleichung trennt im Engineering-Hub geodätische Höhe, Druckhöhendifferenz, Geschwindigkeitshöhendifferenz und dissipative Verluste. In diesem Vergleich ist die Geschwindigkeitshöhendifferenz null. Der dynamische Anteil beträgt 23.748088 m. Rohrhöhen dienen dem lokalen Druckverlauf. Die Anlagenbilanz berücksichtigt die Höhendifferenz der Bilanzgrenzen einmal. [KSB · Anlagenkennlinie](https://www.ksb.com/en-global/centrifugal-pump-lexicon/article/system-characteristic-curve-1116274) · [KSB · NPSH](https://www.ksb.com/en-global/centrifugal-pump-lexicon/article/npsh-1116954)

| Kennlinienvergleich | PIPEBRAIN | Engineering-Hub |
| --- | ---: | ---: |
| Pumpenförderhöhe bei Q = 0.005 m³/s, m | 22.375 | 22.000 |
| Förderhöhe am zugehörigen Punkt bei n₂/n₁ = 1.2, m | 32.220 | 31.680 |
| Ist-Betriebspunkt mit obiger Anlage, m³/s | 0.007470598 | 0.007403178 |
| Förderhöhe am Ist-Betriebspunkt, m | 20.801083 | 20.558093 |

Für diese vier Vergleiche lauteten die Q-H-Stützpunkte (0, 25), (0.01, 19) und (0.02, 10) in m³/s und m. PIPEBRAIN passt ein Polynom an. Der Hub interpoliert stückweise linear und sucht Betriebspunkte im belegten Kennlinienbereich. Das Affinitätsgesetz skaliert dieselbe Ausgangshöhe jeweils mit 1.2². Für den Verschaltungsvergleich waren die Kennlinien linear mit drei Stützpunkten bei Q = 0, 0.01 und 0.02 m³/s und H₁ = 30, 20, 10 m sowie H₂ = 24, 16, 8 m. Die Zahlen unterscheiden die erforderliche Förderhöhe bei vorgegebenem Q vom Schnittpunkt der Pumpen- und Anlagenkennlinie. [KSB · Kennlinie](https://www.ksb.com/en-global/centrifugal-pump-lexicon/article/characteristic-curve-1117926) · [KSB · Serienbetrieb](https://www.ksb.com/en-global/centrifugal-pump-lexicon/article/series-operation-1115590)

Zusätzlich wurden zwei vorhandene Übungsvarianten aus der lokalen PIPEBRAIN-Referenzbibliothek gerechnet. Die Ergebnisse wurden mit den bestehenden Hub-Tests verglichen.

| Übung | PIPEBRAIN | Engineering-Hub | Einordnung |
| --- | ---: | ---: | --- |
| 1 · Förderhöhe bei 79.2 m³/h | 0.494395 m | 0.49415 m | Der Hub bilanziert den Diffusor separat. PIPEBRAIN verwendet einen Ersatzwiderstand und kleine Verluste in den Verbindungsleitungen. Dazu kommt der Unterschied bei g. |
| 5 · Förderhöhe bei 15 m³/h | 116.052861 m | 116.01552 m | Der prozentuale Saugverlust entspricht im Netz einem zusätzlichen ζ. Die verbleibende Abweichung folgt aus unterschiedlichen Werten für g. |

[Bestehende ausführbare Übungstests](../src/modules/pump-engineering/scriptReferences.test.ts) · [Bisheriger Validierungsbericht](anlagenberechnung-validierung.md)

| Zusätzlicher Vergleich | PIPEBRAIN | Engineering-Hub |
| --- | ---: | ---: |
| Langradiusbogen nach Crane bei D = 100 mm | 0.229137134 | 0.229137134 |
| Geschraubter 90°-Bogen nach Hooper bei D = 100 mm und Re = 100 000 | 0.509600000 | 0.509600000 |
| Langradiusbogen nach Darby bei D = 50.8 mm, NPS 2 und Re = 100 000 | 0.321213665 | 0.321213665 |
| Verengung von D = 100 mm auf 50 mm bei 90° Gesamtwinkel, ζ bezogen auf den Eintritt | 5.045378492 | 5.045378492 |

Bei Darby verwendet PIPEBRAIN den Rohrinnendurchmesser in Zoll. Der Hub erfasst die Nennweite ausdrücklich. Im Vergleich sind beide gleich. Hooper verwendet den Bezugsinnendurchmesser. Der viskose Anteil beider Modelle wird im Hub als linearer Anteil der Verlusthöhe ausgewertet und bleibt bei Stillstand definiert. [Hooper- und Darby-Korrelationen](https://fluids.readthedocs.io/fluids.fittings.html)

## Umsetzung

- Die gemeinsame SI-Bibliothek bündelt Rohrquerschnitt, Geschwindigkeit, Reynolds-Zahl, Massenstrom, Geschwindigkeitsdruckhöhe, Druckbezug und hydraulische Leistung. Colebrook, Churchill, Haaland und Swamee–Jain verwenden dieselbe Schnittstelle. Manuelles λ bleibt je Abschnitt möglich. Die Wahl erscheint in den vorhandenen Ergänzungen zum Rohrabschnitt. [Churchill (1977)](https://jglobal.jst.go.jp/en/detail?JGLOBAL_ID=201002062933769869)
- Rohrabschnitte bleiben frei hinzufügbar, verschiebbar, umbenennbar, duplizierbar und entfernbar. Pro Abschnitt sind v, Re, λ, Rohrreibung, Einzelverluste, gesamter Druckverlust und die auf den Rohrquerschnitt bezogene Summe ζ sichtbar. Die Summe berücksichtigt unterschiedliche Bezugsgeschwindigkeiten. Bei Stillstand kann ein äquivalentes ζ aus einem Verlustquotienten offen sein.
- Der Katalog ergänzt unter anderem Regel- und Drosselventile, Langradiusbögen, Düsen, Absperrklappen und Apparate. Für Flüssigkeiten stehen Kv und Cv (US) zur Verfügung. Der Apparateverlust wird aus Δp bei Q_ref quadratisch skaliert. Dazu kommen Borda–Carnot für die plötzliche Erweiterung, Crane für die Verengung und Ersatzlänge sowie Hooper 2-K und Darby 3-K. Direkte Druckverluste bleiben für einen vorgegebenen Betriebspunkt nutzbar. Kennwerte und Bezugsquerschnitte können angepasst werden. [Spirax Sarco · Kv und Cv](https://www.spiraxsarco.com/learn-about-steam/control-hardware-electric-pneumatic-actuation/control-valve-sizing-for-water-systems) · [EPA · EPANET 2.2](https://nepis.epa.gov/Exe/ZyPURL.cgi?Dockey=P10113EM.TXT)
- Unter **Pumpenkennlinien verschalten** lassen sich zwei Kennlinien im gemeinsamen Messbereich verschalten. Die Option **Gemeinsame Kennlinie im Hauptdiagramm verwenden** übernimmt die kombinierte Kennlinie und den Ist-Betriebspunkt in die Hauptansicht. Für den Parallelfall braucht es streng fallende Kennlinien und zwei fördernde Pumpen. Die verfügbare gemeinsame Wellenleistung und der Gesamtwirkungsgrad ergeben sich aus den Betriebspunkten beider Pumpen. In Serie wird NPSH automatisch für die erste Pumpensaugseite ausgewertet. Für die zweite Pumpe oder im Parallelbetrieb sind die jeweiligen Hersteller- und Saugdaten erforderlich.
- Das gemeinsame `HydraulicProject` hält Pumpen, Kennlinien, Drehzahlen, Stränge, Randbedingungen, Rohrabschnitte und Einbauten als Eingaben. Pumpen, Kurvenpunkte, Rohre und Einbauten haben IDs. Die vorhandenen Start- und Endknoten bilden die Anschlussreferenzen von Rohrabschnitten. Ergebnisse werden abgeleitet. Der Browser speichert das aktive Projekt versioniert, und der Leser akzeptiert auch die bisherige Eingabestruktur ohne Versionshülle. Die Oberfläche und die Berechnung arbeiten nach dem Laden lokal.

## Dateien und Validierung

- Gemeinsame Zahlenfunktionen und Rechenwege in `hydraulicPrimitives.ts`, `hydraulics.ts`, `localHydraulics.ts` und `npshCalculation.ts`.
- Projektdaten und Speicherung in `model.ts`, `project.ts`, `projectStorage.ts`, `ProjectPage.tsx`, `ParallelPanel.tsx` und `parallel.ts`.
- Komponenten und Eingabeansichten in `referenceData.ts`, `HydraulicSymbols.tsx`, `PipeEditor.tsx`, `PumpCurveEditor.tsx`, `PumpGroupPanel.tsx` und `SystemPage.tsx`. Verschaltungslogik in `pumpCharacteristics.ts`, Suchbegriffe in `registry.ts`.
- Der Ausgangszustand bestand 252 Tests. Nach der Nachprüfung bestanden 261 Tests, Typprüfung und Produktionsbuild. Die bestehenden TU-Graz-Referenzfälle decken unter anderem die Diffusorbilanz, parallele Stränge, die Kondensatpumpe und viskose Rohrströmung ab. Die neuen Regressionstests prüfen numerische Vergleichswerte, Verlustansätze, Betriebspunkte und Speicherung. Im Chrome-Produktionsbuild wurden die Bedienwege für Rohrabschnitte, Einbauten, Pumpenschaltungen und das erneute Laden des gespeicherten Projekts in beiden Themes geprüft. [STEP-1-Tests](../src/modules/pump-engineering/pipebrainStep1.test.ts) · [Referenzfälle](anlagenberechnung-validierung.md)

## Fachliche Grenzen und Anschluss an die nächste Phase

Kv/Cv und der quadratische Apparateverlust gelten für die passende Flüssigkeitskennlinie bei vergleichbarem Betrieb. Kompressible Medien, Kavitation im Ventil, geregelte Netzarmaturen, Rückströmung und Pumpenwechsel beim Schliessen eines Rückschlagventils sind in diesen Modellen ausserhalb des Berechnungsumfangs. Für die Verschaltung wird die gemeinsame Q-H-Kennlinie ausgewertet. NPSH, Wirkungsgrad und Wellenleistung sind je Pumpe anhand ihrer eigenen Daten und Einbaubedingungen zu prüfen. Die Verzweigungen des bestehenden Strangmodells und die Anschlussreferenzen sind Ausgangspunkte für ein späteres frei vermaschtes Netz. Die 37 Varianten der privaten Referenzbibliothek gehören zur späteren Netzwerkvalidierung.
