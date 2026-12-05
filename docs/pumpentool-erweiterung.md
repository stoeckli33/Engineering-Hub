# Erweiterung des Pumpentools

**Verfahrenstechnik** öffnet direkt die Übersicht **Fluidmechanik** mit Projektübersicht und Anlagenberechnung. Die drei Tabs bestimmen die Rechenart. Im geschlossenen Kreislauf deckt die Pumpe die Umlaufverluste. Bei offenen Behältern wirken die Spiegelhöhen, bei geschlossenen Behältern zusätzlich die eingegebenen Drücke. Die Schnittzeichnung und die Eingaben folgen dieser Auswahl. Abweichende Bilanzgrenzen, Stoffwerte und Aufstellhöhen sind unter **Ergänzungen** zugänglich. Die optionale **Pumpenkennlinie** steht direkt unter den Eingaben. **Weitere Berechnungen** enthält unter anderem die Geschwindigkeitsdreiecke, die Leistungsberechnung und die beiden NPSH-Bezüge. [Anlagenberechnung](../src/modules/pump-engineering/SystemPage.tsx)

## Berechnungen und Daten

| Bereich | Berechnung und Gültigkeit |
| --- | --- |
| Anlage | $H_A=(z_a-z_e)+(p_a-p_e)/(\rho g)+(v_a^2-v_e^2)/(2g)+\sum_i H_{v,i}$. Die stationäre Bilanz liefert auch die umgestellten Rechenwege für beide Randdrücke und den Gesamtverlust. Im geschlossenen Kreislauf beziehen sich Ein- und Austritt auf denselben Bilanzpunkt. Die Streichung verwendet bei Differenzen acht Maschinen-Epsilon relativ zu den Operanden. Fehlende Eingaben bleiben offen. |
| Rohr und Einbau | $\zeta_R=\lambda L/D$, $H_{v,R}=\zeta_R v^2/(2g)$, $H_{v,i}=N_i\zeta_i v_i^2/(2g)$, $\Delta p_v=\rho g H_v$. Rohr- und Einbauansicht verwenden die Verlustwerte und Rechenschritte aus der Anlagenfunktion. $v_i$ folgt aus dem Bezugsquerschnitt des Einbaus. |
| Druckprofil | $h_{tot}=z+p/(\rho g)+v^2/(2g)$. Der Verlauf zeigt $z$, die statische Druckhöhe $p/(\rho g)$, die hydraulische Druckhöhe $z+p/(\rho g)$ und die Totalenergiehöhe. Höhen und Drücke erscheinen an den jeweils bekannten Stationen. Der horizontale Abstand ist schematisch. |
| Kennlinien | Die Anlage wird für jeden Volumenstrom mit dem gewählten Widerstandsmodell ausgewertet. Die Pumpe wird zwischen Stützpunkten stückweise linear interpoliert. Jede optionale Messreihe hat ihren eigenen Q-Bereich. Ein Einzelwert gilt am zugehörigen Q. Die Interpolation endet an den Stützbereichsgrenzen. |
| Betriebspunkte | $BP_{Soll}=(Q_{Soll},H_A(Q_{Soll}))$, $H_P(Q_{Ist})=H_A(Q_{Ist})$. Die Suche wertet Stützintervalle mit Zwischenpunkten aus, löst Vorzeichenwechsel per Bisektion und prüft lokale Extrema auf Tangenten oder eng benachbarte Schnittpunkte. Mehrere Treffer erfordern eine Wahl für die Zusatzrechnungen. Gleichlauf über ein Intervall ist mehrdeutig. |
| Abweichung und BEP | $\Delta Q=Q_{Ist}-Q_{Soll}$. Relative Abweichungen verwenden $100\Delta Q/Q_{Soll}$ beziehungsweise $100(Q_{Ist}/Q_{BEP}-1)$. Bezugsströme von null ergeben keine Prozentangabe. Das eindeutige Wirkungsgradmaximum muss auf beiden Seiten von niedrigeren Messwerten begrenzt sein, damit es als BEP erscheint. |
| Laufrad und Drehzahl | $u=\pi Dn/60$ für $n$ in min⁻¹, $\vec c=\vec u+\vec w$, $H_{th}=(u_2c_{2u}-u_1c_{1u})/g$. $\alpha$ wird von $+u$ zu $c$ und $\beta$ von $-u$ zu $w$ gemessen. Drallfreier Eintritt setzt $c_{1u}=0$. Für die Drehzahlregelung skalieren Q und H näherungsweise mit $n_2/n_1$ beziehungsweise $(n_2/n_1)^2$. |
| Leistung | $P_{hyd}=\rho gQH$, $P_W=P_{hyd}/\eta_P$, $\eta_P=P_{hyd}/P_W$, $P_V=P_W-P_{hyd}$. Bei Nullförderung braucht die Wellenleistung einen tabellierten oder manuell eingegebenen Wert. Werden $P_W$ und $\eta_P$ unabhängig vorgegeben, gilt für den Vergleich $P_{hyd}$ gegen $P_W\eta_P$ eine Rundungstoleranz von 1 % des grösseren Werts, mindestens 1 W. |
| NPSH am Eintritt | $NPSH_{vorh}=(p_{e,abs}-p_{d,abs})/(\rho g)+v_e^2/(2g)+(z_e-z_S)-\sum_i H_{v,S,i}$. Am offenen Behälter ist $p_{e,abs}=p_{atm}$. Die automatisch ermittelten Saugverluste werden beim Q des gewählten Punkts ausgewertet. Für pauschale oder nur als Gesamtverlust verfügbare Modelle ist eine manuelle Saugverlusthöhe möglich. |
| NPSH am Flansch | $NPSH_{vorh}=(p_{S,abs}-p_{d,abs})/(\rho g)+v_S^2/(2g)$. Der statische Flanschdruck erfasst die vorgelagerten Verluste bereits. Der Relativdruck wird über $p_{abs}=p_{rel}+p_{atm}$ in Absolutdruck umgerechnet. |
| NPSH-Vergleich | $\Delta NPSH=NPSH_{vorh}-NPSH_{erf}$. Positiver Abstand erscheint grün, Gleichheit und Unterschreitung rot. Ohne Hersteller- oder manuelle Anforderung bleibt der Vergleich offen. $z_{S,max}=z_e+(p_{e,abs}-p_{d,abs})/(\rho g)+v_e^2/(2g)-\sum_i H_{v,S,i}-NPSH_{erf}$ ist der theoretische Grenzwert bei den angesetzten Saugverlusten. NPSH₃ kann zusätzlich als Herstellerwert erfasst werden. |

Die Rechnung verwendet SI-Einheiten. Die Tabelle für Kennlinienpunkte nimmt Q in m³/h, H und NPSH in m, η in Prozent und Wellenleistung in kW an. Excel-Zeilen können tabulator- oder semikolongetrennt in dieser Reihenfolge eingefügt werden. Drei vollständige Q-H-Punkte genügen, zusätzliche Zeilen sind frei ergänzbar. Beim Sollpunkt stammt H aus der Energiebilanz. Optionale Pumpendaten werden bei demselben Q aus der Kennlinie übernommen. [Kennlinienmodell](../src/modules/pump-engineering/pumpCharacteristics.ts) · [Einheitensystem](../src/modules/pump-engineering/units.ts)

## Komponenten und Design

- `CalculationTemplate`, `CalculationStatus` und `CalculationValues` sind gemeinsame Bausteine mit optionalen Bereichen für Skizze, Eingaben, Formeln, Ergebnisse, Prüfung, Rechenweg und Diagramme. Das Layout passt sich der verfügbaren Breite an. Breite Tabellen wie die Pumpenkennlinie bekommen eine volle Zeile. [Berechnungstemplate](../src/components/CalculationTemplate.tsx)
- `FormulaPanel` führt die Zeichen und SI-Einheiten gemeinsam auf. `CalculationStep` und `TraceMath` stellen Gleichungen, Zahlenwerte und Einheiten mit MathML dar. Die hydraulische Logik liefert die Werte für den Rechenweg. [Formelpanel](../src/components/FormulaPanel.tsx) · [Rechenweg](../src/components/CalculationStep.tsx) · [Bernoulli-Daten](../src/modules/pump-engineering/calculationSteps.ts)
- `SystemPage` verbindet die bestehende Projektverwaltung mit der Kennlinieneingabe, den Ergebnisansichten und den separaten Rechnern. Stoffwerte, Randbedingungen, Rohr- und Einbauansicht, lokale Gleichungen, inverse Rechnungen sowie Teilstrommodell verwenden das gemeinsame Layout. [Anlagenberechnung](../src/modules/pump-engineering/SystemPage.tsx)
- `PumpCurveEditor`, `PowerPanel`, `NpshPanel` und `ImpellerPanel` haben eigene Eingaben und verwenden die zentralen Formularfelder. Die Berechnungen liegen in `pumpCharacteristics.ts`, `pumpPower.ts`, `npshCalculation.ts`, `npshCurve.ts` und `impeller.ts`. SVG-Symbole, Visualisierungsdaten und Darstellung befinden sich in separaten Dateien. [Visualisierungsübersicht](pumpentool-visualisierungen.md)
- Dark Anthracite und Light Sand beziehen Formeloberflächen, Eingabegrössen, Statusfarben, Diagrammpalette und Spaltenbreiten aus dem zentralen Designsystem. Der Anhang enthielt die Designbeschreibung. Der darin erwähnte Screenshot der Leistungsberechnung lag nicht vor. [Designsystem](../src/styles/design-system.css)

## Fachliche Quellen

| Lokal verfügbare Unterlage | Fachlicher Abgleich |
| --- | --- |
| TU Graz, *Auslegung von Pumpen und Anlagen* | Druck-, Geschwindigkeits- und Höhenanteile auf S. 64, Ein- und Austritt auf S. 70, Summe der Anlagenverluste auf S. 74–76. |
| TU Graz, *Berechnungen, Beispiele und Lösungen* | Aufgaben ab PDF-S. 21, Lösungen ab PDF-S. 59. Beispiele 1, 5 und 18 zeigen Diffusor, pauschalen Saugverlust und Rohrreibung. Die weiteren Referenzfälle sind im Validierungsbericht erfasst. [Bestehender Validierungsbericht](anlagenberechnung-validierung.md) |
| TU Graz, *Berechnung NPSH-Anlage* | PDF-S. 1 für Dampfdruck, Totaldruck am Saugflansch, Höhenbezug und saugseitige Verlustanteile. |
| Helmut Jaberg, *Drehzahlregelung von Kreisel- und Verdrängerpumpen* | PDF-S. 2–8 für Totalenergie, Geschwindigkeit am Laufrad und Ähnlichkeitsgesetze. |
| *Hydraulische Grundlagen Kreiselpumpen* | PDF-S. 58–62 für Geschwindigkeitsdreiecke und Euler-Gleichung. |
| KSB, *Auslegung von Kreiselpumpen* | S. 16–26 für Darcy, Verlusthöhen und Bezugsquerschnitte. S. 76–77 für Rechenbeispiele. |
| TU Graz, *Zähe Medien und Feststoffe* und *Druckstoss* | Vorhandene Referenzen der Zusatzrechner für Viskosität, Mischung und schnelle Druckänderungen. |

Die Herstellerdefinitionen für NPSH, Geschwindigkeitsdreiecke und Wirkungsgrad sind mit den frei verfügbaren Fachartikeln abgeglichen. Die Achsen und Betriebspunktdarstellung orientieren sich an Pumpen- und Anlagenkennlinien des Hydraulic Institute. Die PDF-Originale bleiben im lokalen Ordner. [KSB NPSH](https://www.ksb.com/en-global/centrifugal-pump-lexicon/article/npsh-1116954) · [KSB Geschwindigkeitsdreieck](https://www.ksb.com/en-global/centrifugal-pump-lexicon/article/velocity-triangle-1116038) · [KSB Wirkungsgrad](https://www.ksb.com/en-global/centrifugal-pump-lexicon/article/pump-efficiency-1116510) · [Hydraulic Institute Pumpenkennlinien](https://datatool.pumps.org/pump-fundamentals/pump-curves.html) · [Hydraulic Institute Anlagenkennlinien](https://datatool.pumps.org/pump-fundamentals/sys-curves.html)

## Prüfungen

| Prüfung | Ergebnis |
| --- | --- |
| `npm test` | 97 Tests bestanden. Darunter sind die bestehenden TU-Graz- und KSB-Referenzrechnungen und 20 neue Tests für Bernoulli, Interpolation, Schnittpunkte, BEP, Leistung, NPSH, Skizzen und Darstellung. |
| `npm run typecheck` | Bestanden. |
| `npm run build` | Bestanden. |
| `node scripts/check-pump-browser.mjs` nach dem Build | Chromium prüft Aufklappen, Excel-Einfügen, Diagrammumschaltung, Sollverschiebung, lokale Resets, Rohrabschnitte und Einbauten, gültige und ungültige Ergebnisse, NPSH-Bezüge und beide Vektordreiecke. Die Prüffälle decken beide Themes bei 320, 390, 768, 820, 1024, 1280 und 1600 px ab. Seiten, sichtbare Formeln und Tabellen zeigten dabei keinen horizontalen Überlauf. |

Die Browser-Prüfung startet den Build lokal mit einem temporären Profil. Falls Chromium oder Chrome an einem anderen Ort installiert ist, kann der Pfad zur ausführbaren Datei über `ENGINEERING_HUB_CHROME` gesetzt werden. [Browser-Prüfung](../scripts/check-pump-browser.mjs)

Die Zwischenprüfungen fanden eine Regression beim Verschieben eines Abschnitts auf die Saugseite. Ein fehlender Pauschalwert überdeckte dort den detaillierten Verlust. Die Datenstruktur unterscheidet jetzt den fehlenden Pauschalwert von einer eingegebenen Null. Die Tests für die bisherige quadratische Annäherung wurden auf die stückweise lineare Interpolation umgestellt. Die Abschlussprüfungen enthalten keine fehlgeschlagenen Tests.

## Grenzen und offene Unterlagen

- Eine echte Herstellerkennlinie und Messdaten einer konkreten Anlage lagen für diese Erweiterung nicht vor. Die neuen analytischen Testwerte prüfen die Rechenlogik. Einzelne Herstellerwerte bleiben als Einzelpunkte erkennbar.
- Der stationäre Schnittpunkt beantwortet die Bilanzgleichung. Die Stabilität mehrerer Punkte und das Verhalten beim Anfahren brauchen ein weiterführendes dynamisches Modell und hinreichend dichte Kennliniendaten.
- Bei direkt vorgegebenen, konstanten Verlusthöhen gilt der angesetzte Anlagenpunkt für den zugehörigen Volumenstrom. Die dynamische NPSH-Anlagenkurve braucht auswertbare Verluste und ein Geschwindigkeitsmodell am Eintritt. Bei einer einzelnen Flanschmessung erscheint der Messpunkt.
- Der theoretische NPSH-Grenzwert gilt für die berechneten Saugverluste. Wenn sich Leitungslänge, Querschnitt oder Einbauten durch eine andere Aufstellhöhe ändern, sind die Saugabschnitte neu auszuwerten. Ein positiver Abstand allein garantiert keinen kavitationsfreien Betrieb.
- Die ergänzenden Tests lösen die dokumentierten stationären und analytischen Fälle. Teile der 19 Übungen erfordern noch Daten oder Modelle für vollständige Netze, Speicher und Spezialanwendungen. [Status je Übungsaufgabe](anlage-relevanzmatrix.md)
