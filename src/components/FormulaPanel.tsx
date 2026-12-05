import { TraceMath } from './TraceMath';

export interface FormulaGroup {
  id: string;
  title: string;
  expressions?: readonly (string | readonly string[])[];
  equations?: readonly string[];
  variables: readonly (readonly [symbol: string, meaning: string, unit: string])[];
  note?: string;
  explanation?: string;
}

export function FormulaPanel({ groups, active = [], title = 'Formelsammlung', compact = false }: {
  groups: readonly FormulaGroup[]; active?: readonly string[]; title?: string; compact?: boolean;
}) {
  const variables = new Map<string, FormulaGroup['variables'][number]>();
  for (const group of groups) {
    for (const variable of group.variables) {
      const key = `${variable[0]}:${variable[2]}`;
      if (!variables.has(key)) variables.set(key, variable);
    }
  }
  const legend = variables.size > 0 && <dl className="formula-variables">
    {[...variables].map(([key, [symbol, meaning, unit]]) => (
      <div key={key}><dt>{symbol}</dt><dd>{meaning}</dd><dd className="formula-unit">{unit}</dd></div>
    ))}
  </dl>;
  return (
    <section className="formula-panel" aria-label={title}>
      <h4 className="formula-panel-title">{title}</h4>
      {groups.map((group) => (
        <section key={group.id} className="formula-group" data-relevant={active.includes(group.id)}>
          <h5>{group.title}</h5>
          <div className="formula-expressions">
            {group.equations?.map((equation) => <TraceMath key={equation} value={equation} />)}
            {group.expressions?.map((expression) => {
              const parts = typeof expression === 'string' ? [expression] : expression;
              return (
                <div key={parts.join('')} className="formula-math" data-wrap={parts.length > 1}>
                  {parts.map((part) => (
                    // The markup comes from static, developer-authored formula definitions.
                    <span key={part} dangerouslySetInnerHTML={{ __html: `<math>${part}</math>` }} />
                  ))}
                </div>
              );
            })}
          </div>
          {group.explanation && <p>{group.explanation}</p>}
          {group.note && <p>{group.note}</p>}
        </section>
      ))}
      {legend && (compact
        ? <details className="formula-legend"><summary>Formelzeichen und Einheiten</summary>{legend}</details>
        : <div><h5>Formelzeichen und SI-Einheiten</h5>{legend}</div>)}
    </section>
  );
}
