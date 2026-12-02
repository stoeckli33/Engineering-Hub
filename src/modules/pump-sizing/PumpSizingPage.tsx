import type { ToolModuleProps } from '../../app/toolRegistryTypes';
import { ToolPage } from '../../pages/ToolPage';

export function PumpSizingPage({ tool }: ToolModuleProps) {
  return (
    <ToolPage title={tool.title} description={tool.description} status={tool.status}>
      <p>Geplant sind Eingaben für Förderstrom und Förderhöhe zur Beschreibung des Betriebspunkts.</p>
    </ToolPage>
  );
}
