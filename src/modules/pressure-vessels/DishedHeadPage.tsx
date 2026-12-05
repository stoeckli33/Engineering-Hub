import { useState } from 'react';
import type { ToolModuleProps } from '../../app/toolRegistryTypes';
import { CalculationStatus, CalculationTemplate, CalculationValues } from '../../components/CalculationTemplate';
import { FormulaPanel } from '../../components/FormulaPanel';
import { QuantityField } from '../../components/QuantityField';
import { ValidationFields } from '../../components/validationFields';
import { formatNumber } from '../../lib/quantity';
import { ToolPage } from '../../pages/ToolPage';
import { calculateDishedHead, parseDimension } from './dishedHead';
import { dishedHeadFormulas } from './dishedHeadFormulas';
import drawing from './kloepperboden.svg?raw';
import './dished-head.css';

const millimetres = [{ label: 'mm', factor: 1 }];

export function DishedHeadPage({ tool }: ToolModuleProps) {
  const [diameter, setDiameter] = useState<number>();
  const [thickness, setThickness] = useState<number>();
  const { dimensions, issues } = calculateDishedHead(diameter, thickness);
  const state = dimensions ? 'valid' : issues.length ? 'invalid' : 'pending';

  return <ToolPage title={tool.title} description={tool.description} status={tool.status}>
    <div className="tool-section">
      <CalculationTemplate
        resultsBelowInputs
        visual={<figure className="dished-head-drawing">
          {/* This markup is the static SVG from this module. */}
          <div dangerouslySetInnerHTML={{ __html: drawing }} />
          <figcaption className="field-description">Schematische Schnittzeichnung</figcaption>
        </figure>}
        inputs={<ValidationFields.Provider value={issues}>
          <QuantityField label="Aussendurchmesser Dₐ" field="diameter" value={diameter} onValue={setDiameter} units={millimetres} parse={parseDimension} />
          <QuantityField label="Wandstärke s" field="thickness" value={thickness} onValue={setThickness} units={millimetres} parse={parseDimension} />
        </ValidationFields.Provider>}
        formulas={<>
          <FormulaPanel title="Formeln und Beschreibung" groups={dishedHeadFormulas} />
          <p className="field-description">Geometrische Berechnung nach DIN 28011. Kein Festigkeitsnachweis.</p>
        </>}
        results={<CalculationValues state={state} format={formatNumber} values={[
          { label: 'Wölbungsradius r₁', value: dimensions?.r1, unit: 'mm', primary: true },
          { label: 'Krempenradius r₂', value: dimensions?.r2, unit: 'mm', primary: true },
          { label: 'Minimale Bordhöhe h₁', value: dimensions?.h1, unit: 'mm', primary: true },
          { label: 'Wölbungshöhe h₂', value: dimensions?.h2, unit: 'mm', primary: true },
          { label: 'Innere Gesamthöhe h₃', value: dimensions?.h3, unit: 'mm', primary: true },
        ]} />}
        status={<CalculationStatus state={state}>{dimensions ? 'Die geometrischen Abmessungen sind berechnet.'
          : issues.length ? 'Prüfe die markierten Eingabefelder.' : 'Gib Aussendurchmesser und Wandstärke ein.'}</CalculationStatus>}
      />
    </div>
  </ToolPage>;
}
