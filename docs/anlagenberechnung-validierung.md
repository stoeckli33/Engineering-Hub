# Validierungsbericht zur Anlagenberechnung

## Umfang und Quellen

Grundlage sind die lokal lesbaren TU-Graz-Unterlagen *Berechnungen, Beispiele und Lösungen* und *Auslegung von Pumpen und Anlagen*. Die Aufgaben beginnen auf PDF-S. 21, die Lösungen auf PDF-S. 59. Für ausgewählte Nettohöhen, Querschnitte und Anlagenverschaltungen wurden auch die Skizzen und grafischen Lösungswege geprüft. Beispielsweise zeigen die Skizzen auf PDF-S. 23, 51 und 56 zwei freie Ausläufe, zwei zusammengeführte Leitungen beziehungsweise eine verschachtelte Verbraucheranlage. Die Originaldateien und Auszüge bleiben lokal.

Die Matrix umfasst 19 Übungen. Kombinierte Fragen sind nach ihren fachlichen Anteilen aufgeteilt. [Teilaufgaben und Status](anlage-relevanzmatrix.md)

| Priorität | Teilaufgaben |
| --- | ---: |
| A · direkt relevant | 6 |
| B · erweitert relevant | 4 |
| C · modulübergreifend | 34 |
| D · anderes Modul | 11 |

## Ausgeführte Referenzrechnungen

Die automatisierten Referenztests rufen `calculateSystem`, `solveInverse`, `solveParallel`, `balanceThrottle` und `solveLocal` auf. Dieselben Funktionen versorgen die Eingabemasken, Rechenwege und Diagramme. Die Referenzprojekte und Sollwerte bleiben Teil der automatisierten Prüfung. [Referenztests](../src/modules/pump-engineering/validation.test.ts) · [Übungsdaten](../src/modules/pump-engineering/exerciseProjects.ts)

| Übung · überprüfter Anteil | Skriptwert | Engineering-Hub | Absolute Abweichung | Relativ | Status |
| --- | ---: | ---: | ---: | ---: | --- |
| 1 · Diffusor und Krümmer, H (m) | 0.49 | 0.49415 | 0.00415 m | 0.85 % | BESTANDEN |
| 2 · Teilstrom A (m³/h), vorgegebenes Qges = 101 | 56 | 56.03634 | 0.03634 m³/h | 0.06 % | BESTANDEN MIT NÄHERUNG |
| 2 · Teilstrom B (m³/h), gleiche Randbedingung | 45 | 44.96366 | 0.03634 m³/h | 0.08 % | BESTANDEN MIT NÄHERUNG |
| 2 · H (m), gleiche Randbedingung | 82 | 82.34641 | 0.34641 m | 0.42 % | BESTANDEN MIT NÄHERUNG |
| 3 · H (m) bei Q aus der Wärmebilanz | 13.64 | 13.63592 | 0.00408 m | 0.03 % | BESTANDEN |
| 4 · H (m) bei 100 m³/h | 125.60 | 125.60440 | 0.00440 m | 0.004 % | BESTANDEN |
| 5 · H (m) bei 15 m³/h | 116 | 116.01552 | 0.01552 m | 0.01 % | BESTANDEN |
| 6 · H (m) bei 100 m³/h | 68 | 68.00000 | 0.00 m | 0.00 % | BESTANDEN |
| 7 · Verlusthöhe (m) bei 100 m³/h, Δz = 0 | 6.95 | 6.94647 | 0.00353 m | 0.05 % | BESTANDEN |
| 8 · statische Förderhöhe (m) | 112.94 | 112.93680 | 0.00320 m | 0.003 % | BESTANDEN |
| 11.1 · maximaler Schwerkraftstrom (m³/h) | 162 | 162.01863 | 0.01863 m³/h | 0.01 % | BESTANDEN MIT NÄHERUNG |
| 11.2 · Rohrinnendurchmesser (mm) | 193.5 | 194.61557 | 1.11557 mm | 0.58 % | BESTANDEN MIT NÄHERUNG |
| 11.3 · kalibrierte Rauheit des alten Rohrs (mm) | 1.5 | 1.48542 | 0.01458 mm | 0.97 % | BESTANDEN MIT NÄHERUNG |
| 11.3 · erforderliche Förderhöhe bei 200 m³/h (m) | 480 | 477.19707 | 2.80293 m | 0.58 % | BESTANDEN MIT NÄHERUNG |
| 12 · H bei grafisch bestimmten 2070 m³/h (m) | 126.25 | 126.11560 | 0.13440 m | 0.11 % | BESTANDEN MIT NÄHERUNG |
| 12 · H bei 450 mm und grafisch bestimmten 2030 m³/h (m) | 101 | 101.46476 | 0.46476 m | 0.46 % | BESTANDEN MIT NÄHERUNG |
| 13 · K der Leitung A–B in m/(m³/h)² | 0.0012751 | 0.001275106 | 0.000000006 | 0.0005 % | BESTANDEN, Einzelstrecke |
| 13 · K der Leitung B–3 bei 42.3 m in m/(m³/h)² | 0.0011425 | 0.001142495 | 0.000000005 | 0.0005 % | BESTANDEN, Einzelstrecke |
| 14 · Förderhöhe bei 400 m³/h (m) | 23.06 | 23.06 | < 0.02 m | < 0.09 % | BESTANDEN, Anlagenanteil |
| 16.1 · v₁ mit Aufgabenlänge L₂ = 250 m (m/s) | 12.163 | 12.35398 | 0.19098 m/s | 1.57 % | Abweichung der Vorlage |
| 16.1 · v₂ mit Aufgabenlänge L₂ = 250 m (m/s) | 9.616 | 8.73558 | 0.88042 m/s | 9.16 % | Abweichung der Vorlage |
| 16.1 · v₁ und v₂ mit L₂ = 200 m (m/s) | 12.163 / 9.616 | 12.16328 / 9.61592 | 0.00028 / 0.00008 m/s | 0.002 / 0.001 % | BESTANDEN, rekonstruierte Variante |
| 16.2 · Drossel-ζ mit L₂ = 250 m | 36.9 | 46.5 | 9.6 | 26.02 % | Abweichung der Vorlage |
| 16.2 · Drossel-ζ mit L₂ = 200 m | 36.9 | 36.9 | 0.00 | 0.00 % | BESTANDEN, rekonstruierte Variante |
| 16.3 · Drossel-ζ mit λ₁ = 0.015 und L₂ = 200 m | 36.525 | 36.525 | 0.00 | 0.00 % | BESTANDEN, rekonstruierte Variante |
| 16.4 · Nachtbetrieb, H mit L₂ = 200 m (m) | 102.375 | 102.37513 | 0.00013 m | 0.0001 % | BESTANDEN MIT NÄHERUNG |
| 16.4 · Leistung bei η = 0.7 und L₂ = 200 m (kW) | 4507.3 | 4507.28786 | 0.01214 kW | 0.0003 % | BESTANDEN MIT NÄHERUNG |
| 17 · H bei geschlossenem Bypass und 1000 m³/h (m) | 120.41 | 120.40895 | 0.00105 m | 0.001 % | BESTANDEN |
| 18 · H bei grafisch bestimmten 16.4 l/min (m) | ca. 150 | 151.73903 | 1.73903 m | 1.16 % | BESTANDEN MIT NÄHERUNG |
| 19 · H von Leitung 4 bei 10 l/s (m) | 69.87 | 69.87111 | 0.00111 m | 0.002 % | BESTANDEN, nur Einzelstrang |

### Zwischenergebnisse und Toleranzen

- Übung 1 ergibt 0.24731 m am Diffusor und 0.24684 m an den Krümmern. Das Skript rundet beide auf 0.247 m. Für die Gesamtförderhöhe gilt eine halbe Hundertstelstelle.
- Übung 2 prüft ΣQᵢ − Q mit einem Rest unter 10⁻⁸ m³/s und die gleiche wirksame Förderhöhe an beiden Zweigen. Die Referenzen sind grafisch abgelesene Ganzzahlen. Zulässig sind 0.5 m³/h bzw. 0.5 m.
- Übung 4 zerlegt 125.60440 m in 45 m statische und 80.60440 m dynamische Höhe. Der im Skript berücksichtigte Dissipationsterm am Austritt erscheint im Modell einmal. Die Toleranz 0.08 m lässt die Rundung des vorgegebenen tabellarischen Durchflusses zu.
- Übung 5 liefert 1.00 MPa absoluten Austrittsdruck, null Geschwindigkeitshöhendifferenz, 5.83 m Druckseitenverlust und 7.58 m Gesamtverlust. Der ausgewiesene Gesamtwert des Skripts ist auf ganze Meter gerundet.
- Übung 11 verwendet Colebrook und eine erneute Bilanzkontrolle am zurückgerechneten Q bzw. D. Die grafisch bestimmte Zahl λ = 0.034 führt zum Skriptdurchmesser. Die numerische Gleichung verwendet λ aus dem tatsächlichen Re und k/D. Die Prüfbänder sind 1 m³/h, 1.2 mm, 0.05 mm und 5 m.
- Übung 13 nennt in der Aufgabe 42.3 m für Leitung 2 und setzt im Lösungsweg 43.2 m ein. Der angegebene K-Wert stimmt mit 42.3 m überein. Bei 43.2 m ergibt sich K = 0.00116545 m/(m³/h)². Für beide gedruckten K-Werte gilt die halbe Einheit der siebten Nachkommastelle.
- Übung 16 stellt auf PDF-S. 51 L₂ = 250 m. Auf PDF-S. 92–93 lassen sich v₁, v₂, ζ sowie die nächtliche Förderhöhe mit L₂ = 200 m reproduzieren. Beide Varianten werden gerechnet. Für den Nachtbetrieb mit den Aufgabendaten ergeben sich 102.86442 m und 4528.83 kW. Die Referenzdaten enthalten das Schema mit 250 m.
- Übung 18 prüft Hstat = 116.26 m, Re = 95.49 bei 18 l/min und die lineare Rohrreibung mit etwa 2.163 m Verlust pro l/min. Die grafische Förderhöhe erhält 2 m Toleranz.
- Die übrigen tabellierten Referenzen werden mit veröffentlichten Präzisionen und Ableseannahmen geprüft. Die Toleranz pro Vorlage ist neben den Eingabedaten definiert.

## Technische Änderungen und Grenzen

- Die numerische Umkehrrechnung löst Volumenstrom, Rohrdurchmesser und absolute Rauheit in einem vorgegebenen Intervall. Sie verwendet Bisektion nach einer Suche nach Vorzeichenwechseln. Bereiche mit mehreren erkannten Lösungen, fehlender Einschliessung und fehlgeschlagener Bilanz erscheinen als Meldung. Die Suche garantiert keine Erkennung isolierter Berührpunkte ohne Vorzeichenwechsel.
- Der Parallelrechner bilanziert eine gemeinsame Hauptleitung und mehrere Zweige mit eigenen Rohrfolgen. Er unterstützt einen Sammler oder getrennte Endgrenzen, vorgegebenen Gesamtstrom oder vorgegebene Förderhöhe sowie einen Drosselabgleich für zwei Stränge. Rückströmungen sind in diesem Netzmodell gesperrt. Umgekehrte Einzelfälle werden über umgekehrte Bilanzgrenzen modelliert. Mehrere verschachtelte Abzweigknoten, Pumpenkennlinien und Rückfluss durch Netzäste bedürfen weiterer Modellierung.
- Colebrook sowie die Reibungsfunktion weisen unzulässige Re- und Rauheitswerte ab. Der Rechenweg benennt für die laminare automatische Rohrreibung die tatsächlich verwendete algebraische Form. Die numerische Rechnung und die angezeigte Rundung bleiben getrennt.
- Das H/Q-Diagramm verwendet die jeweilige hydraulische Bilanz je Stützpunkt. Fehlende Werte unterbrechen die Linie. Bei festen Einzelverlusten ohne Durchflussgesetz wird keine Kurve erzeugt. CSV enthält die ungerundeten Werte der Stützstellen. SVG übernimmt die Farben des aktiven Themes.
- Die neue Formelsammlung rendert Brüche, Indizes und Wurzeln in MathML. Das optionale Seitenfach in `ToolPage` und die gemeinsamen Diagrammfarben sind die bewusst vorgenommenen Änderungen am zentralen Layout. Vorhandene Anwendungen verwenden weiterhin ihre jeweiligen Seiten-Slots.
- Offene Modulanteile umfassen unter anderem Pumpenkennlinien und Betriebspunkte, NPSH, Motor und Zeitintegration. Dort werden keine bestanden-Status für vollständige Aufgaben vergeben. Die Matrix führt die noch offenen Fälle einzeln auf.

## Abschlussprüfung

| Prüfung | Ergebnis |
| --- | --- |
| Vitest | 64 ausgeführt, 64 bestanden, 0 fehlgeschlagen, 0 übersprungen. Davon 24 Tests in `validation.test.ts`. |
| Relevanzmatrix | 21 Prüfpunkte mit bestandenem Rechenanteil, 23 fachliche Anteile mit noch unvollständiger Implementierung und 11 Zuordnungen zu anderen Modulen. |
| TypeScript und Produktions-Build | `npm run typecheck` und `npm run build` erfolgreich. |
| Browser | Chrome prüfte MathML, Seitenleiste bei 1280 bzw. 390 Pixeln, Anlagenpunkt und Kurvenreaktion, bestätigtes Laden von Übungen, Teilstromrechnung sowie erzeugte CSV- und SVG-Daten. |
| Lint | Das Projekt hat kein Lint-Skript. |
