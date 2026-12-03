export interface FormulaGroup {
  id: string;
  title: string;
  expressions: readonly (string | readonly string[])[];
  variables: readonly (readonly [symbol: string, meaning: string, unit: string])[];
  note?: string;
}

export function FormulaPanel({ groups, active }: { groups: readonly FormulaGroup[]; active: readonly string[] }) {
  return (
    <section className="formula-panel" aria-label="Formelsammlung">
      <h2>Formelsammlung</h2>
      {groups.map((group) => (
        <section key={group.id} className="formula-group" data-relevant={active.includes(group.id)}>
          <h3>{group.title}</h3>
          <div className="formula-expressions">
            {group.expressions.map((expression) => {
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
          <dl className="formula-variables">
            {group.variables.map(([symbol, meaning, unit]) => (
              <div key={symbol}><dt>{symbol}</dt><dd>{meaning}</dd><dd className="formula-unit">{unit}</dd></div>
            ))}
          </dl>
          {group.note && <p>{group.note}</p>}
        </section>
      ))}
    </section>
  );
}
