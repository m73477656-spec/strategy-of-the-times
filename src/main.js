import './style.css';
import { createGlobe } from './globe.js';

const elements = {
  container: document.querySelector('#globe-container'),
  status: document.querySelector('#map-status'),
  countryCount: document.querySelector('#country-count'),
  empty: document.querySelector('#country-empty'),
  details: document.querySelector('#country-details'),
  swatch: document.querySelector('#country-swatch'),
  name: document.querySelector('#country-name'),
  formalName: document.querySelector('#country-formal-name'),
  code: document.querySelector('#country-code'),
  region: document.querySelector('#country-region'),
  population: document.querySelector('#country-population'),
  area: document.querySelector('#country-area'),
};

const numberFormat = new Intl.NumberFormat('ru-RU');

function setStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.classList.toggle('is-error', isError);
}

function showCountry(country) {
  if (!country) {
    elements.empty.hidden = false;
    elements.details.hidden = true;
    return;
  }

  elements.empty.hidden = true;
  elements.details.hidden = false;

  elements.swatch.style.background = country.color;
  elements.name.textContent = country.name;
  elements.formalName.textContent = country.formalName || ' ';
  elements.code.textContent = country.code || 'Нет кода';
  elements.region.textContent = country.region || 'Не указан';
  elements.population.textContent = country.population > 0
    ? numberFormat.format(country.population)
    : 'Нет данных';
  elements.area.textContent = country.area > 0
    ? `${numberFormat.format(Math.round(country.area))} км²`
    : 'Нет данных';
}

function showFatalError(error) {
  console.error(error);
  setStatus('Не удалось загрузить карту. Проверьте подключение и перезагрузите страницу.', true);
  elements.countryCount.textContent = 'Данные стран недоступны';
}

const globe = createGlobe({
  container: elements.container,
  onStatus: setStatus,
  onCountrySelected: showCountry,
  onCountriesLoaded: (count) => {
    elements.countryCount.textContent = `Стран и территорий: ${count}`;
  },
  onError: showFatalError,
});

document.querySelector('#reset-view').addEventListener('click', () => globe.resetView());
document.querySelector('#zoom-in').addEventListener('click', () => globe.zoomBy(0.82));
document.querySelector('#zoom-out').addEventListener('click', () => globe.zoomBy(1.22));

window.addEventListener('beforeunload', () => globe.dispose(), { once: true });
