import { createElement, type ReactNode } from 'react';

const measurement = /([+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?)(?: (m\/\(m³\/s\)²|m³\/(?:s|h)|m²\/s|kg\/m³|rad\/s|N\/m³|m\/s²?|Pa·s|m²|m³|min⁻¹|kPa|kWh|kW|bar|Pa|W|m|s|%|°))?/u;
const terms = new RegExp(`${measurement.source}|[()=≈+−·/√²³]|[^\\s()=≈+−·/√²³]+`, 'gu');
const relations = new Set(['=', '≈', '+', '−', '·']);
const mathNode = (tag: 'mrow' | 'mo' | 'msqrt' | 'mn' | 'mi' | 'mtext' | 'msup' | 'msub' | 'mfrac', key: number | null, ...children: ReactNode[]) =>
  createElement(tag, key === null ? null : { key }, ...children);

function renderMath(tokens: readonly string[]): ReactNode {
  const nodes: { marked: ReactNode; bare?: ReactNode }[] = [];
  let cursor = 0;

  function readAtom(): { marked: ReactNode; bare?: ReactNode } {
    const key = cursor;
    const token = tokens[cursor++];
    let atom: ReactNode;
    let bare: ReactNode;
    if (token === '(') {
      let depth = 1;
      const start = cursor;
      while (cursor < tokens.length && depth) {
        if (tokens[cursor] === '(') depth++;
        if (tokens[cursor++] === ')') depth--;
      }
      bare = renderMath(tokens.slice(start, cursor - 1));
      atom = mathNode('mrow', key, mathNode('mo', null, '('), bare, mathNode('mo', null, ')'));
    } else if (token === '√') {
      const argument = readAtom();
      atom = mathNode('msqrt', key, argument.bare ?? argument.marked);
    } else if (relations.has(token)) atom = mathNode('mo', key, token);
    else {
      const parsed = token?.match(measurement);
      const [symbol, subscript] = token?.split('_') ?? [];
      atom = parsed && parsed[0] === token ? parsed[2] ? mathNode('mrow', key, mathNode('mn', null, parsed[1]), mathNode('mtext', null, `\u00a0${parsed[2]}`))
        : mathNode('mn', key, parsed[1]) : subscript ? mathNode('msub', key, mathNode('mi', null, symbol), mathNode('mi', null, subscript)) : mathNode('mi', key, token);
    }
    const power = tokens[cursor];
    if (power === '²' || power === '³') {
      cursor++;
      return { marked: mathNode('msup', key, atom, mathNode('mn', null, power === '²' ? 2 : 3)) };
    }
    return { marked: atom, bare };
  }

  while (cursor < tokens.length) {
    if (tokens[cursor] === '/' && nodes.length) {
      const key = cursor++;
      const numerator = nodes.pop()!;
      const denominator = readAtom();
      nodes.push({ marked: mathNode('mfrac', key, numerator.bare ?? numerator.marked, denominator.bare ?? denominator.marked) });
    } else nodes.push(readAtom());
  }
  return mathNode('mrow', null, ...nodes.map(({ marked }) => marked));
}

export function TraceMath({ value }: { value: string }) {
  if (/^Bilanzgrenze\b/.test(value)) return <p>{value}</p>;
  // Keep numbers with their units together and allow breaks at outer operators.
  const groups: string[][] = [[]];
  let depth = 0;
  for (const token of value.match(terms) ?? []) {
    if (token === '(') depth++;
    if (token === ')') depth--;
    if (depth === 0 && relations.has(token) && groups.at(-1)?.length) groups.push([]);
    groups.at(-1)?.push(token);
  }
  return <div className="trace-math" role="math" aria-label={value}>
    {groups.map((group, index) => createElement('math', { key: index, 'aria-hidden': true }, renderMath(group)))}
  </div>;
}
