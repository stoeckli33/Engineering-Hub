import { useState } from 'react';
import { InputField } from '../components/FormFields';
import { ToolPage } from '../pages/ToolPage';
import { acceptsHomePin, homePinInput } from './homeAccess';

export function HomeGate({ unlock }: { unlock: () => void }) {
  const [pin, setPin] = useState('');
  const [invalid, setInvalid] = useState(false);
  return <ToolPage title="Home" description="Gib den PIN ein, um Home zu öffnen.">
    <form className="tool-section home-pin" onSubmit={(event) => event.preventDefault()}>
      <InputField id="home-pin" label="Vierstelliger PIN" type="password" inputMode="numeric" pattern="[0-9]{4}" maxLength={4}
        autoComplete="off" value={pin} aria-invalid={invalid || undefined} aria-describedby={invalid ? 'home-pin-error' : undefined}
        onChange={(event) => {
          const value = homePinInput(event.currentTarget.value);
          if (value.length !== 4) { setPin(value); setInvalid(false); return; }
          if (acceptsHomePin(value)) unlock();
          else { setPin(''); setInvalid(true); }
        }} />
      {invalid && <p id="home-pin-error" className="field-error" role="alert">Der PIN ist falsch. Versuch es erneut.</p>}
    </form>
  </ToolPage>;
}
