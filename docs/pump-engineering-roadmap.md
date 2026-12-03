# Pump Engineering und Hydraulic System Calculator

## Ausgangslage und Integration

Engineering-Hub verwendet React, TypeScript und Vite, Hash-Routing über React Router und Vitest. Das typisierte Tool-Register erzeugt Routen, Navigation und Karten. `OverviewPage`, `ToolPage` und das zentrale CSS-Designsystem liefern die gemeinsamen Seiten- und UI-Bausteine. Pump Engineering nutzt diese Struktur unter Pumpentechnik und bündelt den Projektzustand in einem eigenen Modul. [Tool-Register](../src/app/toolRegistry.ts) · [Designsystem](../src/styles/design-system.css)

Die Projektübersicht unter `#/pumpentechnik/pump-engineering/projekt` bündelt Eingaben, aktuelle Ergebnisse und Warnungen. Die Anlagenberechnung unter `#/pumpentechnik/pump-engineering/anlagenberechnung` enthält die Grundberechnung und aufklappbare Bereiche für Pumpenkennlinien und Betriebspunkt, Pumpenschaltungen, Ähnlichkeitsgesetze, NPSH und Kavitation, Druckberechnung und Druckverlauf, Laufradhydraulik und Euler-Gleichung, Leistung und Energie, Viskosität und Feststoffe sowie Druckstoss. Die bisherigen Direktlinks öffnen den zugehörigen Abschnitt. Weiterführende Rechenmodelle für diese Bereiche sind in den folgenden Ausbauschritten beschrieben.

## Entwicklungsphasen

| Phase | Umfang und Prüfkriterium |
| --- | --- |
| 1 · Grundlage | Modul, Projektübersicht, Navigation, gemeinsame Projektdaten, SI-Konvertierung, Validierungsmodell und Teststruktur. Änderungen an den Projektdaten wirken auf alle daraus abgeleiteten Ergebnisse. |
| 2 · Anlagenberechnung | Stationäre Energiebilanz für einen seriellen Anlagenpfad, dynamische Rohrabschnitte und Einbauten, Reynolds-Zahl, Darcy-Rohrreibung, ζ-Verluste, alternative Widerstandseingaben, Umkehraufgaben und Rechenwege. Prüfe analytische Grenzfälle und dokumentiere Annahmen. |
| 3 · Kennlinien und Betriebspunkt | Pumpendaten mit Metadaten und Q–H-, Q–η-, Q–P- und Q–NPSHerf-Kennlinien. Manuelle, tabellarische, CSV- und Gleichungseingabe, nachvollziehbare Interpolation im gültigen Bereich, alle relevanten Schnittpunkte von `HP(Q) = HA(Q)` sowie BEP und Abweichung. Interaktives Kennfeld auf numerischen Daten mit Kurvenwahl, Zoom, Punkten, Achsen, Einheiten und Kennlinientabellen. |
| 4 · Netzwerke und Schaltungen | Knoten-Kanten-Modell für Behälter, Druckreaktoren, Verzweigungen, Pumpen, Rohrleitungen, Verbraucher und Bypässe. Löse Massen- und Energiebilanzen mit Konvergenzprüfung. Erfasse ungleiche Parallelströme, Rückströmung, abgesperrte Leitungen, Rückschlagventile, geschlossene Kreisläufe und Schwerkraftförderung. Werte Pumpen in Serie und parallel mit ihren eigenen Zweigverlusten und gemeinsamen hydraulischen Bezugspunkten aus. Ergänze zunächst einen Tabelleneditor, danach einen visuellen Editor. |
| 5 · Drehzahl, NPSH, Druck und Leistung | Vollständige Kurven mit Drehzahlähnlichkeit transformieren, Betriebspunkt neu bestimmen und Ähnlichkeitsparabeln anhand frei gewählter Referenzpunkte anzeigen. Geometrische Ähnlichkeit und Laufradabdrehen getrennt behandeln. NPSH mit absoluten Drücken je Saugflansch, Reserve, Grenzförderstrom und Aufstellhöhe bestimmen. Statische, dynamische und totale Druckgrössen mit Höhendatum und Druckverlauf anzeigen. Hydraulische, Wellen- und elektrische Leistung mit getrennten Wirkungsgraden und Motorreserve berechnen. |
| 6 · Spezialrechnungen und Energie | Geschwindigkeitsdreiecke, Euler-Gleichung, Druck- und Förderziffer, spezifische Drehzahl je Stufe und Eintritt und inverse Laufradauslegung. Motorbetriebspunkte, Speicherfüllzeit aus zeitabhängigem `Q`, thermische Leistungsbilanz, Lastkollektive, Regelungs- und Szenarienvergleich, Energiekosten und Amortisation. |
| 7 · Viskosität, Feststoffe und Druckstoss | Viskositätsabhängige Anlagen- und Pumpenkennlinien. Manuelle oder dokumentierte Korrekturfaktoren, KSB und Hydraulic Institute mit eigenen Gültigkeitsgrenzen, Feststoffe und nichtnewtonsche Medien mit kenntlich gemachter Methode. Druckstossabschätzung mit Reflexionszeit `2·L/a` und `Δp = ρ·a·Δv` unter den dokumentierten Joukowsky-Voraussetzungen. |
| 8 · Referenzvalidierung und Abschluss | Originalskripte einschliesslich Skizzen, Tabellen, Diagrammen und Lösungswegen auswerten. Alle 19 Übungen reproduzieren und numerisch prüfen. Vorzeichen, Bilanzen, Gültigkeitsbereiche und die Bedienung auf Desktop, Tablet und Smartphone prüfen. Dokumentation vervollständigen und gefundene Abweichungen bearbeiten. |

Die erste Entwicklungsstufe umfasst Phase 1 und Phase 2. Projektverwaltung für mehrere dauerhaft gespeicherte Projekte, Duplizieren, Szenarien, JSON-Import und -Export sowie Druckberichte gehören zum weiteren Ausbau. Das Kennfeld erhält dann weitere Kurven für kombinierte Pumpen, Verbraucher und Ähnlichkeitsparabeln sowie synchronisierte Diagramme für Wirkungsgrad, Leistung und NPSH.

Nach jeder Phase `npm test`, `npm run typecheck` und `npm run build` ausführen. Änderungen an Routen, Editoren oder Ausgaben zusätzlich anhand der betroffenen Ansichten prüfen. Testresultate der Referenzübungen und gegebenenfalls abweichende Musterlösungen separat dokumentieren.

## Datenfluss der ersten Entwicklungsstufe

Ein Pumpenprojekt hält Medium, Randbedingungen, Berechnungsziel, Rohrabschnitte, Einbauten und gewähltes Widerstandsmodell. Der gemeinsame Zustand gilt für die laufende Browserinstanz. Editoren ändern genau diese Daten. Reine Funktionen bestimmen daraus Bilanz, abschnittsweise Ergebnisse, Warnungen und Rechenschritte. Für weitere Auswertungen bleibt dasselbe Projekt die Eingabe. Einzelberechnungen erhalten ihre Eingaben über eigene Parameter und lassen sich unabhängig testen. [Projektmodell](../src/modules/pump-engineering/model.ts) · [Projektzustand](../src/modules/pump-engineering/project.ts) · [Hydraulik](../src/modules/pump-engineering/hydraulics.ts)

Kanonische Werte verwenden SI. Eingaben akzeptieren Dezimalkomma und Dezimalpunkt. Die Anzeige verwendet zwei Nachkommastellen mit Punkt und für kleine Werte eine Exponentialdarstellung, etwa `2.50e-2` für λ = 0,025. Beim Bearbeiten zeigt das Feld den ungerundeten Wert. Einheitenauswahl und Anzeigerundung erhalten den physikalischen Wert. Relative Drücke werden mit dem einstellbaren Atmosphärendruck in absolute Drücke umgerechnet. Der Standardwert für `g` ist `9,81 m/s²`. Die Vorlage für Wasser enthält editierbare Stoffwerte für 20 °C. Die dynamische und kinematische Viskosität hängen über `ν = μ/ρ` zusammen. Temperatur und Stoffwerte lassen sich unabhängig bearbeiten. [Einheiten](../src/modules/pump-engineering/units.ts) · [Referenzdaten](../src/modules/pump-engineering/referenceData.ts) · [NIST Chemistry WebBook, Fluid Properties](https://webbook.nist.gov/chemistry/fluid/)

Die Bilanz verwendet `Q ≥ 0` in der gewählten Förderrichtung entlang eines stationären Pfads mit inkompressibler newtonscher Flüssigkeit. Aktivierte Abschnitte stehen hydraulisch in Serie. Der Projekteditor erlaubt offene Behälter, Druck- und Vakuumbehälter, freie Strahlen, Rohrquerschnitte und einen geschlossenen Kreislauf entlang eines seriellen Pfads. Start- und Endbezug, Saug- und Druckseite sowie die Zwischenleitung machen die spätere Überführung ins Netzmodell möglich. Negative Höhen- und Relativdruckdifferenzen sind zulässig. Leere Eingaben behalten den Status «fehlend». Der gewählte Zielparameter erscheint als Ergebnis. Jede Plausibilitätsmeldung benennt den betroffenen Wert oder die zugrunde liegende Annahme.

## Rechenmodelle der Anlagenberechnung

Das H/Q-Diagramm, die optionale Berechnung von Volumenstrom, Durchmesser oder Rauheit aus einer Förderhöhe und das parallele Teilstrommodell stehen auf der Anlagenseite. Die Übungsfälle laufen als Referenztests. Die Zuordnung und der Soll-Ist-Abgleich stehen im separaten Bericht. [Validierungsbericht](anlagenberechnung-validierung.md)

| Rechnung | Formel und Anwendung |
| --- | --- |
| Geometrie, Kontinuität und Strömungszustand | `A = π·D²/4`, `v = Q/A`, `ṁ = ρ·Q`, `Re = v·D/ν = ρ·v·D/μ`. Jeder Rohrabschnitt hat seinen eigenen Innendurchmesser, Einbauten können einen eigenen Bezugsquerschnitt verwenden. |
| Energiebilanz | `Hstat = (za − ze) + (pa − pe)/(ρ·g)`. `Hdyn = (va² − ve²)/(2·g) + ΣHvi`. `HA = Hstat + Hdyn`. Der statische Druckanteil und die Geschwindigkeitshöhe werden getrennt angezeigt. Beim freien Rohrstrahl liegt die Bilanzgrenze am Strahl und enthält dessen Geschwindigkeitshöhe. Beim grossen Behälter liegt sie im ruhenden Behälter und der Rohrstrahl wird als Austrittsverlust bilanziert. [DOE Fluid Flow, Gleichung 3-12](https://www.energy.gov/sites/default/files/2026-04/DOE-HDBK-1012-92_VOL3.pdf#page=47) · [USBR Design Standards No. 14, Abschnitt 4.6.1.2, Fussnote 15](https://www.usbr.gov/tsc/techreferences/designstandards-datacollectionguides/finalds-pdfs/DS14-4wMIR.pdf#page=81) |
| Darcy-Rohrreibung | `ζR = λ·L/D`, `HvR = ζR·v²/(2·g)`, `ΔpvR = ρ·g·HvR`. Für `0 < Re ≤ 2320` gilt `λ = 64/Re`. Die Grenze `2320` stammt aus KSB, S. 19, und TU Graz, Beispiel 18. Ab `Re = 4000` löst die Bisektion in `x = 1/√λ` die implizite Colebrook-Gleichung `1/√λ = −2·log₁₀(k/(3,7·D) + 2,51/(Re·√λ))`. Dazwischen interpoliert das Modul linear zwischen den beiden Grenzwerten und zeigt die Näherung an. Bei `Q = 0` ist der geschwindigkeitsabhängige Verlust null und der automatische Reibungsbeiwert undefiniert. Der automatische Wert wird an jedem Kennlinienpunkt neu berechnet. [Colebrook, 1939](https://doi.org/10.1680/ijoti.1939.13150) |
| Einzelverluste | `Hvi = Anzahl·ζi·vi²/(2·g)` und `Δpvi = ρ·g·Hvi`. Die Geschwindigkeit `vi` bezieht sich auf den hydraulisch massgebenden Querschnitt. TU Graz, *Auslegung*, S. 70, gibt für den scharfkantigen Rohreintritt `ζ = 0,5` und für die Dissipation der Austrittsgeschwindigkeit `ζ = 1,0` an. Beim freien Rohrstrahl endet die Bilanz am Strahl und erfasst seine Geschwindigkeitshöhe. Beim grossen Behälter endet sie im ruhenden Behälter und erfasst die dissipierte Energie als Austrittsverlust. Andere Beiwerte benötigen Eingaben für die konkrete Geometrie, siehe KSB, S. 22–25. [EPA EPANET 2.2, Tabelle 3.3](https://nepis.epa.gov/Exe/ZyPURL.cgi?Dockey=P10113EM.txt) |
| Alternative Verluste | Eine vorgegebene Druckdifferenz wird über `Hv = Δpv/(ρ·g)` in Verlusthöhe umgerechnet. Ein direkt eingegebener Verlust gilt für den angegebenen Bezugspunkt. Eine bekannte quadratische Widerstandskennlinie verwendet `Hv = K·Q²` und führt die Bezugsdurchflusseinheit mit. Tabellierte Verlusthöhen werden innerhalb ihres Datenbereichs linear interpoliert. Der kinetische Grenzterm der Energiebilanz bleibt bei diesen Widerstandsmodellen separat. Ein prozentualer Saugverlust bezieht sich auf die druckseitigen Verluste und ersetzt die Verluste der explizit erfassten Saugabschnitte. Beim Diffusor gilt `Hvi = (1 − ηd)·(v1² − v2²)/(2·g)` für eine Querschnittserweiterung mit vorgegebenem Gütegrad. |
| Umkehraufgaben | Die Energiebilanz liefert aus den bekannten Grössen `HA`, `pa`, `pe` oder die implizite gesamte Verlusthöhe. Lokale Beziehungen liefern separat `v`, `D`, `λ` oder `ζ`, sofern die Eingaben eine eindeutige Berechnung zulassen. Spätere Phasen ergänzen Kennlinienbetriebspunkt, Drehzahl, Aufstellhöhe, Leistung und Stufenanzahl. |

Die Rechenwege dokumentieren Formel, Parameter und Einheiten, Umrechnungen, eingesetzte Zahlen, Zwischenergebnisse sowie Ergebnis und Herkunft. Modellannahmen, etwa der feste Verlust an einem Bezugspunkt, die Interpolation im Übergangsbereich oder die Wahl der Bilanzgrenze, gehören direkt zum Rechenweg. Validierung und Rechenverfahren verwenden dieselben Projektdaten wie die Ergebnisanzeige.

Das Beispielprojekt demonstriert den Rechenweg für ein gerades Rohr mit `D = 0,1 m`, `L = 50 m`, `v = 2 m/s` und manuell vorgegebenem `λ = 0,025`. Daraus ergeben sich `ζR = 12,5` und `HvR ≈ 2,548 m`. Die Werte stammen aus dem Rechenwegbeispiel der Spezifikation. Der Abgleich mit den nummerierten Übungen ist ein eigener Arbeitsschritt.

## Referenzunterlagen

Die sieben bereitgestellten PDFs wurden lokal ausgewertet. Die ausgewählten Diagramme, Schemata und Musterlösungen dienen als Referenz für die unten aufgeführten Testfälle. Die Originaldateien und Auszüge bleiben ausserhalb der Projektversionierung. PDF-Seiten zählen ab der ersten PDF-Seite, während «S.» die gedruckte Seitennummer bezeichnet.

| Unterlage | Abgleich mit der Anlagenberechnung |
| --- | --- |
| TU Graz, *Auslegung von Pumpen und Anlagen* | S. 64 bestätigt den statischen und dynamischen Anteil der Energiebilanz. S. 70 bestätigt die Ein- und Austrittsbeiwerte, S. 74–76 die Addition der Verluste im seriellen Strang. |
| TU Graz, *Berechnungen, Beispiele und Lösungen* | Beispiel 1 bestätigt den Diffusoransatz und `Hᵥ = K·Q²`. Beispiel 5 bestätigt den prozentualen Saugverlust. Beispiel 18 bestätigt `Re = v·D/ν`, `λ = 64/Re`, `Re_krit = 2320` und die lineare laminare Verlustkennlinie. |
| KSB, *Auslegung von Kreiselpumpen* | S. 16–26 bestätigen Querschnitt, Strömungsgeschwindigkeit, Bernoulli-Bilanz, Druckumrechnung, Darcy-Beiwert, Bezugsgeschwindigkeit für Einzelverluste und Grenzen des quadratischen Ansatzes. Die inversen Gleichungen folgen durch Umstellen derselben Beziehungen. S. 76–77 enthalten die numerischen Referenzen. |
| TU Graz, *Berechnung NPSH-Anlage* | S. 1 bestätigt die konsistente Bezugsdruckwahl und den separaten Höhen- und Geschwindigkeitsanteil der Totalenergie. Die Prüfung des statischen Randdrucks auf Dampfdruck ist bereits vorhanden. Eine NPSH-Bilanz bis zum Saugflansch folgt in Phase 5. |
| TU Graz, *Drehzahlregelung von Kreisel- und Verdrängerpumpen* | S. 2 bestätigt die Pumpenförderhöhe als Totalenergiedifferenz. Die drehzahlabhängige Modellierung folgt in Phase 5. |
| TU Graz, *Zähe Medien und Feststoffe* | S. 1 bestätigt die Energiebilanz und die Abhängigkeit des Anlagenwiderstands von `ν`. Rheologie und Feststoffmodelle folgen in Phase 7. |
| TU Graz, *Druckstoss* | S. 2 bestätigt die stationäre Energiebilanz. Druckwellen und transiente Effekte folgen in Phase 7. |

Die tabellierte Widerstandskennlinie verwendet als eigene Modellannahme lineare Interpolation im eingegebenen Bereich. Bei direkt eingegebenem Druck- oder Höhenverlust bleibt das Ergebnis an den vorgegebenen Förderstrom gebunden. Aus diesen Eingaben baut das Modul keine Volumenstromkennlinie auf.

KSB, S. 24–25, führt auch vorzeichenbehaftete Beiwerte mit Bezug auf den Gesamtstrom eines Abzweigs auf. Diese Beiwerte gehören in die spätere Netzberechnung. Der serielle Strang verwendet passive Einzelverluste für den gewählten Bezugsquerschnitt.

Beispiel 1 nennt für Wasser bei 20 °C einen Dampfdruck von 0,02062 bar (PDF-S. 60). KSB, Tabelle 12 auf S. 42, ordnet diesen Wert 18 °C zu und nennt für 20 °C einen Dampfdruck von 0,02337 bar. Die Wasservorlage behält ihren NIST-basierten Wert von 0,02339 bar. Die Abweichung betrifft den Kavitationsteil des Beispiels. [NIST Chemistry WebBook](https://webbook.nist.gov/chemistry/fluid/)

## Validierung der 19 Übungsbeispiele

Die automatisierten Referenzen decken die stationären Anlagenbilanzen der Beispiele 1, 5 und 18 sowie drei KSB-Beispiele ab. Die vollständigen Übungen und die Modellierung von Pumpenkennlinien und Netzwerken bleiben Teil der weiteren Phasen.

| Quelle | Geprüfte Rechnung | Skriptwert | Berechnet |
| --- | --- | --- | --- |
| TU Graz, Beispiel 1, PDF-S. 21 und 59 | Diffusor und Krümmergruppe bei 22 l/s | Je rund 0.25 m, zusammen 0.49 m | 0.25 m + 0.25 m, ungerundet addiert 0.49 m |
| TU Graz, Beispiel 5, PDF-S. 29 und 69 | Behälterdrücke, Leitungs- und Armaturenverluste, 30 % Saugverlust | 116 m Förderhöhe | 116.02 m |
| TU Graz, Beispiel 18, PDF-S. 54–55 und 97–98 | Laminarer Druckverlust und Anlagenhöhe | Re 95.49 bei 18 l/min, rund 150 m grafisch bei 16.4 l/min | Re 95.49, 151.74 m bei 16.4 l/min |
| KSB, Beispiele 8.5 und 8.9, S. 76 | Energiebilanz und Rohrreibung mit vorgegebenem λ aus dem Diagramm | 57.50 m und 0.060 m | 57.50 m und 0.060 m, mit numerischem Colebrook 0.061 m |
| KSB, Beispiel 8.15, S. 77 | Verluste mehrerer Einbauten | 0.328 m | 0.329 m mit ungerundeter Strömungsgeschwindigkeit |

Die Differenz in Beispiel 18 betrifft eine grafisch abgelesene Näherung. Der Test berechnet die Anlagenkennlinie analytisch bei vorgegebenem Volumenstrom. Die KSB-Differenzen entstehen durch grafisch abgelesenes λ und die Rundung der Geschwindigkeit. [TU-Graz-Referenztests](../src/modules/pump-engineering/scriptReferences.test.ts) · [KSB-Referenztests](../src/modules/pump-engineering/ksbReferences.test.ts)

Die folgende Übersicht hält die Anforderungen für die vollständige Validierung aller 19 Übungen fest. Die Vergleichswerte in dieser Übersicht stammen aus der Spezifikation.

| Nr. | Übung | Benötigte Eingaben und Prüfungen | In der Spezifikation genannter Vergleichswert |
| ---: | --- | --- | --- |
| 1 | Kleinprüfstand | Geschlossener Kreislauf, Venturigeometrie und Diffusorverluste, Förderhöhe, Druck- und Förderziffer, Laufraddurchmesser, Drehzahl, lokaler Kavitationsbeginn. | `H ≈ 0,49 m` |
| 2 | Wasserversorgungsanlage | Zwei Verbraucher mit eigenen Höhen, Leitungen und Pumpenkennlinie. Teilströme und reduzierte Kennlinie gegen gemeinsamen Bezugspunkt prüfen. NPSH bestimmen. | `QA ≈ 56 m³/h`, `QB ≈ 45 m³/h`, `H ≈ 82 m` |
| 3 | Heizungsumwälzpumpe | Wärmebedarf, Temperaturspreizung, Stoffwerte, Kennlinien, Drossel- und Drehzahlregelung, Lastkollektiv und Investitionsdaten. Förderstrom aus thermischer Bilanz und Amortisation prüfen. | Offen |
| 4 | Pumpstation | Zwei Pumpen in Serie, Rohrabschnitte mit unterschiedlichen Durchmessern, prozentuale Verlustansätze. Betriebspunkt und Totalenergielinie prüfen. | `Q ≈ 103 m³/h`, `H ≈ 130 m` |
| 5 | Kondensatpumpe | Druckbehälter, Dampfdruck, Saughöhe, Saugverluste, Stufenkennlinie und Wirkungsgrad. NPSH, Aufstellgrenze, Stufenanzahl und Leistung prüfen. | `H ≈ 116 m`, `9 Stufen`, `zP ≈ 4,05 m` |
| 6 | Bewässerungsanlage | Anlagen- und Pumpenkennlinie sowie Leistungs-Drehzahl-Kennlinie des Motors. Gemeinsamen Betriebspunkt prüfen. | Offen |
| 7 | Wasserspeicher | Speichergeometrie, Anfangs- und Endfüllhöhe und Pumpenkennlinie. Volumenstrom in Abhängigkeit der Füllhöhe berechnen und Füllzeit numerisch integrieren. | Offen |
| 8 | Pumpenauslegung | `φ`, `ψ`, Dichte, Betriebspunkt und Wirkungsgrad. Förderhöhe, Laufraddurchmesser, Drehzahl und Leistung prüfen. | `H ≈ 112,94 m` |
| 9 | Pumpenähnlichkeit | Ausgangskennlinie, Referenz- und Zielpunkt sowie Angaben zum Abdrehen. Ähnlichkeitsparabel, gesuchte Drehzahl und Durchmesseränderung prüfen. | Offen |
| 10 | Asynchronmotor | Drehmoment-Drehzahl-Kennlinie und Pumpenlast. Gemeinsamen Motor- und Pumpenbetriebspunkt bestimmen. | Offen |
| 11 | Trinkwassertransportleitung | Höhen, Rohrrauheit, Leitungslänge, geforderter Förderstrom und Betriebsannahmen. Schwerkraftförderung, gesuchten Durchmesser und zusätzliche Pumpenleistung prüfen. | Offen |
| 12 | Trinkwasseranlage | Pumpen- und Laufradkennlinien, Betriebsstunden, Energietarife und Nutzungsdauer. Auswahl und langfristige Förderkosten vergleichen. | Offen |
| 13 | Parallelbetrieb | Kennlinien zweier unterschiedlicher Pumpen, individuelle Saug- und Druckverluste. Reduzierte Kurven, Einzel- und Gesamtförderstrom prüfen. | `Qges ≈ 209 m³/h` |
| 14 | Kesselspeisepumpe | Druckbehälter, Rohrdaten, spezifische Kennzahlen und Wirkungsgrade. Rohrreibung, Auslegung und Anlagenwirkungsgrad prüfen. | Offen |
| 15 | Ausstattung einer Pumpanlage | Varianten mit verschiedenen Drehzahlen, Kennlinien und Saugdaten. Wirkungsgrad, spezifische Drehzahl und NPSH vergleichen. | Offen |
| 16 | Trinkwasserbehälter | Parallele Leitungen, Höhen, Drücke, Rohrdaten und Drosselstelle. Teilströme, Schwerkraftförderung, umgekehrte Förderrichtung und Drossel-ζ prüfen. | `ζDrossel ≈ 36,9` |
| 17 | Bypassregelung | Pumpen- und Verbraucherkennlinien, Bypasswiderstand und Wirkungsgrade. Verbraucher- und Pumpenvolumenstrom sowie Anlagenwirkungsgrad prüfen. | `QBP ≈ 1050 m³/h` ohne Bypass |
| 18 | Zahnradpumpe | Hochviskoses Medium, Rohrdaten und Kennlinie der Verdrängerpumpe. Laminarität, nichtparabolische Verlustkennlinie, Betriebspunkt und Leistung prüfen. | `Q ≈ 16,4 l/min`, `H ≈ 150 m` |
| 19 | Drei parallele Verbraucher | Verschachtelte Reihen- und Parallelleitungen, Druckreaktor, unterschiedliche Verbraucherrandbedingungen. Teilströme, Gesamtbetriebspunkt und Anlagenwirkungsgrad prüfen. | `Q ≈ 0,0285 m³/s`, `H ≈ 126 m` |

Jeder spätere Testdatensatz hält Beispielnummer, Quelle mit Seiten- oder Diagrammbezug, Eingabedaten mit Einheiten, Sollwert, berechneten Istwert, Abweichung und Status fest. Für analytische Werte gelten begründete Rundungs- und Numeriktoleranzen. Für digitalisierte Kurven und grafisch abgelesene Werte wird eine eigene Toleranz aus Achsenauflösung, Linienbreite und Ableseunsicherheit festgelegt. Digitalisierte Kurven werden als Näherung gekennzeichnet. Abweichungen der Musterlösung werden dokumentiert. Der Solver wird anhand der fachlichen Bilanz geprüft.

## Implementierung und Prüfstand

| Pfad | Änderung |
| --- | --- |
| [`src/app/toolRegistry.ts`](../src/app/toolRegistry.ts) | Pump Engineering eingebunden und den doppelten Pumpenkennlinien-Eintrag bereinigt. |
| [`src/modules/pump-engineering/`](../src/modules/pump-engineering/) | Projektübersicht, Anlagenberechnung, Eingabeeditoren und Ergebnistabellen. Datenmodell, Einheiten, Katalog, Projektzustand und numerische Funktionen liegen in eigenen Dateien. |
| [`src/styles/design-system.css`](../src/styles/design-system.css) | Gemeinsame Farbwerte für erfüllte und kritische Berechnungsbedingungen ergänzt. |
| [`README.md`](../README.md) | Modulstand, Einstieg und Roadmap verlinkt. |

Nach Phase 1 waren 14 Tests, Typprüfung und Produktions-Build erfolgreich. Nach Phase 2 waren 31 Tests, Typprüfung und Produktions-Build erfolgreich. Die automatisierten Prüfungen umfassen analytische Verlustberechnungen, die Colebrook-Beziehung, Stillstand, Druckbezüge, Umkehraufgaben, lokale Bezugsquerschnitte, tabellierte Verluste, Einheiten und die registrierten Ansichten.

Das Rohrreibungsbeispiel aus der Spezifikation ergibt bei `L = 50 m`, `D = 0,1 m`, `v = 2 m/s` und `λ = 0,025` eine Verlusthöhe von `2,54842 m`. Der lokale Chromium-Test bestätigte die Neuberechnung bei geändertem Durchfluss, den SI-erhaltenden Einheitenwechsel, das Duplizieren und Deaktivieren eines Rohrabschnitts, die Wertetabelle und die Übernahme des Ergebnisses in die Projektübersicht.

Nach dem Skriptabgleich waren 38 Tests, Typprüfung und Produktions-Build erfolgreich. Chrome bestätigte die einheitlichen Zeilenhöhen der Formularfelder bei 390, 820 und 1200 Pixeln Breite, die Anzeige der gerundeten Werte, die ungerundete Eingabe und den Einheitenwechsel bei gleichem physikalischem Wert.
