import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import type { ToolModuleProps } from '../../app/toolRegistryTypes';
import { Button } from '../../components/Button';
import { InputField, SelectField } from '../../components/FormFields';
import { WarningBox } from '../../components/ToolContent';
import { ToolPage } from '../../pages/ToolPage';
import { loadCare, saveCare } from './careCalendar';
import { readCabinet, saveCabinet } from './persistence';
import { parsePlantBackup, preparePlantGuideData, stringifyPlantBackup, writePlantGuideData, type PlantGuideData, type PreparedPlantImport } from './plantBackup';
import { importedPlantRecords, loadImportedPlantRecords, replaceImportedPlantRecords } from './plantCatalogStorage';
import { PlantPrintReport } from './PlantPrintReport';
import { buildPlantReport, reportFileDate } from './plantReport';
import { createPlantWorkbook } from './plantWorkbook';
import './plant-export.css';

function downloadFile(content: BlobPart, type: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}

async function localData(): Promise<PlantGuideData> {
  const [care] = await Promise.all([loadCare(), loadImportedPlantRecords()]);
  return { cabinet: readCabinet(), catalog: importedPlantRecords(), care };
}

export function ExportImportPage({ tool }: ToolModuleProps) {
  const [data, setData] = useState<PlantGuideData>();
  const [pending, setPending] = useState<PreparedPlantImport>();
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [busy, setBusy] = useState(false);
  const [readCount, setReadCount] = useState(0);
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();
  const importRevision = useRef(0);
  const report = data && buildPlantReport(data);
  const restricted = data?.catalog.filter(({ exportable }) => exportable !== true).length ?? 0;

  useEffect(() => {
    let mounted = true;
    void localData().then((loaded) => { if (mounted) setData(loaded); }, () => {
      if (mounted) setError('Die Vitrinendaten konnten aus dem Browserspeicher nicht geladen werden.');
    });
    return () => { mounted = false; };
  }, [readCount]);

  function backup() {
    if (!data) return;
    const date = new Date();
    try {
      downloadFile(stringifyPlantBackup(data, date), 'application/json', `pflanzen-guide-${reportFileDate(date)}.json`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Die Datensicherung konnte nicht heruntergeladen werden.');
    }
  }

  async function readImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    const revision = ++importRevision.current;
    setError(undefined);
    setMessage(undefined);
    setPending(undefined);
    setMode('merge');
    try {
      const candidate = parsePlantBackup(await file.text());
      if (revision === importRevision.current) setPending(candidate);
    } catch (cause) {
      if (revision === importRevision.current) setError(cause instanceof Error ? cause.message : 'Die Datei konnte nicht gelesen werden.');
    }
  }

  async function applyImport() {
    if (!pending || !data || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const current = await localData();
      const next = preparePlantGuideData(current, pending, mode);
      await writePlantGuideData(current, next, {
        cabinet: saveCabinet,
        catalog: (records) => replaceImportedPlantRecords([...records]),
        care: saveCare,
      });
      setData(next);
      setPending(undefined);
      setMessage(`Sicherung übernommen. Die Vitrine enthält ${next.cabinet.plants.length} ${next.cabinet.plants.length === 1 ? 'Pflanze' : 'Pflanzen'}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Die Sicherung konnte nicht übernommen werden.');
    } finally {
      setBusy(false);
    }
  }

  return <ToolPage title={tool.title} description={tool.description} className="plant-guide-export">
    <section className="tool-section plant-export-stack" aria-labelledby="plant-guide-export-heading">
      <h2 className="tool-section-title" id="plant-guide-export-heading">Export</h2>
      <div className="plant-export-actions">
        <Button variant="secondary" disabled={!report || busy} onClick={() => window.print()}>PDF drucken oder speichern</Button>
        <Button variant="secondary" disabled={!report || busy} onClick={() => {
          if (report) downloadFile(createPlantWorkbook(report.sheets), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            `pflanzen-guide-${reportFileDate(new Date())}.xlsx`);
        }}>Excel-Datei herunterladen</Button>
        <Button variant="secondary" disabled={!data || busy} onClick={backup}>JSON-Sicherung herunterladen</Button>
      </div>
      {restricted > 0 && <p className="field-description">Bei {restricted} lokalen Katalogeinträgen ist der Export gesperrt. Die individuellen Exemplare werden mit ihren eigenen Daten gesichert.</p>}
      {!data && !error && <p className="field-description" role="status">Lokale Vitrinendaten laden …</p>}
      {!data && error && <div><Button variant="secondary" onClick={() => { setError(undefined); setReadCount((count) => count + 1); }}>Daten erneut laden</Button></div>}
    </section>
    <section className="tool-section plant-export-stack" aria-labelledby="plant-guide-import-heading">
      <h2 className="tool-section-title" id="plant-guide-import-heading">Import</h2>
      <InputField type="file" label="JSON-Sicherung auswählen" accept=".json,application/json" disabled={!data || busy} onChange={readImport} />
      {pending && <div className="plant-export-stack">
        <p className="field-description" role="status">
          {pending.cabinet.plants.length} {pending.cabinet.plants.length === 1 ? 'Pflanze' : 'Pflanzen'}
          {pending.format === 'cabinet' ? ' · Ältere Vitrinensicherung' : ` · ${pending.catalog.length} lokale Pflanzendatensätze · ${pending.care.history.length} erledigte Pflegeaufgaben`}
        </p>
        <SelectField label="Importmodus" value={mode} disabled={busy}
          onChange={(event) => setMode(event.currentTarget.value === 'replace' ? 'replace' : 'merge')}>
          <option value="merge">Bestehende Daten ergänzen</option>
          <option value="replace">{pending.format === 'cabinet' ? 'Vitrine vollständig ersetzen' : 'Bestehende Daten vollständig ersetzen'}</option>
        </SelectField>
        {mode === 'merge' ? <p className="field-description">Die vorhandene Vitrinenkonfiguration bleibt massgebend. Passende Messreihen und zusätzliche Exemplare werden ergänzt. Bei derselben ID haben aktuelle Exemplarwerte Vorrang.</p>
          : <WarningBox title="Ersetzen bestätigen">
            <div className="plant-export-stack">
              <p>{pending.format === 'cabinet' ? 'Die aktuelle Vitrine einschliesslich Messwerten wird ersetzt.' :
                'Vitrine, lokal ergänzte Katalogdaten und Pflegehistorie werden durch den Inhalt der Sicherung ersetzt.'}</p>
              <div><Button variant="secondary" disabled={busy} onClick={backup}>Aktuelle Daten zuerst sichern</Button></div>
            </div>
          </WarningBox>}
        <div className="plant-export-actions">
          <Button disabled={busy} onClick={() => { void applyImport(); }}>{busy ? 'Sicherung wird gespeichert …'
            : mode === 'replace' ? 'Ersetzen bestätigen' : 'Daten ergänzen'}</Button>
          <Button variant="secondary" disabled={busy} onClick={() => { setPending(undefined); setError(undefined); }}>Abbrechen</Button>
        </div>
      </div>}
      {error && <div role="alert"><WarningBox>{error}</WarningBox></div>}
      {message && <p role="status">{message}</p>}
    </section>
    {report && typeof document !== 'undefined' && createPortal(<PlantPrintReport report={report} />, document.body)}
  </ToolPage>;
}
