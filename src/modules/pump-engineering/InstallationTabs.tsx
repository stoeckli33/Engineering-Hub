import { useId, type KeyboardEvent, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { installationModes, type InstallationMode } from './installationMode';

const modes = Object.keys(installationModes) as InstallationMode[];

export function InstallationTabs({ value, onChange, children }: {
  value: InstallationMode; onChange: (mode: InstallationMode) => void; children: ReactNode;
}) {
  const id = useId();

  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = modes.length - 1;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? last
      : event.key === 'ArrowLeft' ? (index + last) % modes.length
        : event.key === 'ArrowRight' ? (index + 1) % modes.length : undefined;
    if (next === undefined) return;
    event.preventDefault();
    event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus();
    onChange(modes[next]);
  }

  return <div className="pump-stack">
    <div className="pump-installation-tabs" role="tablist" aria-label="Anlagenart">
      {modes.map((mode, index) => (
        <Button key={mode} id={id + '-' + mode} variant="secondary" role="tab" aria-selected={mode === value}
          aria-controls={id + '-panel'} tabIndex={mode === value ? 0 : -1}
          onClick={() => onChange(mode)} onKeyDown={(event) => move(event, index)}>
          {installationModes[mode]}
        </Button>
      ))}
    </div>
    <div id={id + '-panel'} role="tabpanel" aria-labelledby={id + '-' + value} tabIndex={0}>{children}</div>
  </div>;
}
