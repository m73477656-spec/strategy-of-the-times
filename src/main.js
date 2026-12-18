import { GlobeApp } from './globe/GlobeApp.js';

async function start() {
  const errorBox = document.getElementById('error-message');
  try {
    const app = new GlobeApp();
    await app.loadCountries();
    window.addEventListener('pagehide', () => app.dispose(), { once: true });
  } catch (error) {
    console.error('[Strategy of the Times map]', error);
    errorBox.hidden = false;
    errorBox.textContent = 'Не удалось запустить карту: ' + (error instanceof Error ? error.message : String(error));
    const status = document.getElementById('load-status');
    if (status) status.textContent = 'Ошибка загрузки';
  }
}

start();
