const sessionKey = 'engineering-hub.home-unlocked';

export function homePinInput(value: string) {
  return value.replace(/[^0-9]/g, '').slice(0, 4);
}

export function acceptsHomePin(value: string) {
  return value === '4133';
}

export function readHomeAccess() {
  try { return globalThis.sessionStorage?.getItem(sessionKey) === '1'; } catch { return false; }
}

export function writeHomeAccess(unlocked: boolean) {
  try {
    if (unlocked) globalThis.sessionStorage?.setItem(sessionKey, '1');
    else globalThis.sessionStorage?.removeItem(sessionKey);
  } catch { /* The current view keeps working without session storage. */ }
}
