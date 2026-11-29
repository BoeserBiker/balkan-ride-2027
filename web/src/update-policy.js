export const STARTUP_UPDATE_NOTICE_KEY = 'balkan-ride-show-startup-update-notice';

export function startupUpdateNoticesEnabled(storage) {
  try {
    return storage.getItem(STARTUP_UPDATE_NOTICE_KEY) === 'true';
  } catch (error) {
    console.error('Die Einstellung für Update-Hinweise konnte nicht gelesen werden.', error);
    return false;
  }
}

export function bindStartupUpdateNotice(input, state, storage) {
  const render = (enabled) => {
    input.checked = enabled;
    state.textContent = enabled ? 'An' : 'Aus';
  };
  render(startupUpdateNoticesEnabled(storage));
  input.addEventListener('change', () => {
    try {
      storage.setItem(STARTUP_UPDATE_NOTICE_KEY, String(input.checked));
      render(input.checked);
    } catch (error) {
      console.error('Die Einstellung für Update-Hinweise konnte nicht gespeichert werden.', error);
      render(startupUpdateNoticesEnabled(storage));
    }
  });
}

export function isUpdateDismissed(version, dismissedVersion) {
  const parse = (value) => /^v\d+(?:\.\d+)+$/.test(value ?? '')
    ? value.slice(1).split('.').map(Number)
    : null;
  const current = parse(version);
  const dismissed = parse(dismissedVersion);
  if (!current || !dismissed) return false;
  for (let index = 0; index < Math.max(current.length, dismissed.length); index += 1) {
    const difference = (current[index] ?? 0) - (dismissed[index] ?? 0);
    if (difference) return difference < 0;
  }
  return true;
}

export async function activateUpdate({ version, storage, registration, serviceWorker, scope, online, notifyOffline, reload }) {
  try {
    try {
      storage.setItem('balkan-ride-known-update', version);
    } catch (error) {
      console.error('Die Zielversion konnte nicht gespeichert werden.', error);
    }
    if (!online) {
      notifyOffline();
      return;
    }
    if (!registration && serviceWorker?.getRegistration) {
      let timeout;
      try {
        registration = await Promise.race([
          serviceWorker.getRegistration(scope),
          new Promise((resolve) => {
            timeout = setTimeout(() => {
              console.error('Zeitüberschreitung beim Abrufen der Service-Worker-Registrierung.');
              resolve();
            }, 600);
          }),
        ]);
      } catch (error) {
        console.error('Die Service-Worker-Registrierung konnte nicht abgerufen werden.', error);
      } finally {
        clearTimeout(timeout);
      }
    }
    if (registration?.waiting && serviceWorker) {
      await new Promise((resolve) => {
        const finish = () => {
          clearTimeout(timeout);
          serviceWorker.removeEventListener('controllerchange', finish);
          resolve();
        };
        const timeout = setTimeout(finish, 600);
        serviceWorker.addEventListener('controllerchange', finish);
        try {
          registration.waiting.postMessage({ type: 'SKIP_WAITING' });
        } catch (error) {
          console.error('Der wartende Service Worker konnte nicht aktiviert werden.', error);
          finish();
        }
      });
    }
  } finally {
    reload();
  }
}
