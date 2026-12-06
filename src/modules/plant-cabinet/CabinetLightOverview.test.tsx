import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CabinetLightOverview } from './CabinetLightOverview';
import { createCabinet, type Plant } from './model';

describe('Licht und Abstand in der Vitrine', () => {
  it('kennzeichnet überlagerte Exemplare und führt jede Pflanze einzeln auf', () => {
    const data = createCabinet();
    const first: Plant = { id: 'a', species: 'pothos', stage: 'young', shelf: 'top', name: 'Anna', measurements: [] };
    data.plants = [first, { ...first, name: 'Bella', id: 'b' }, { ...first, name: 'Clara', id: 'c', shelf: 'middle' }];
    const markup = renderToStaticMarkup(<CabinetLightOverview data={data} selectedId="b" onSelect={() => {}} />);
    expect(markup.match(/class="cabinet-overview-marker"/g)).toHaveLength(2);
    expect(markup.match(/class="cabinet-overview-overlap"/g)).toHaveLength(1);
    expect(markup).toContain('×2');
    expect(markup).toContain('Anna · Oben');
    expect(markup).toContain('Bella · Oben');
    expect(markup).toContain('Clara · Mitte');
    expect(markup.match(/aria-pressed="true"/g)).toHaveLength(1);
  });
});
