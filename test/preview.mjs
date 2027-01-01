// Vorschau-Bilder mit ausgedachten Daten: node test/preview.mjs  → docs/vorschau*.png
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { STATES, CALENDARS, TODO, CONFIG, NOW, weather } from './fixture.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const card = readFileSync('dist/ha-weekend-card.js', 'utf8');
const { CASE, OUT } = process.env; // eigene Daten: CASE=datei.json (states, calendars, todo, config, now, hourly) OUT=ordner
const data = CASE ? JSON.parse(readFileSync(CASE, 'utf8')) : { states: STATES, calendars: CALENDARS, todo: TODO, config: CONFIG, now: NOW.getTime(), hourly: weather() };
const dir = OUT || 'docs';
const shots = [[`${dir}/vorschau.png`, false, null], [`${dir}/vorschau-dunkel.png`, true, null], [`${dir}/vorschau-termin.png`, false, '.e'], [`${dir}/vorschau-vorschlag.png`, true, '.btn.on'], [`${dir}/vorschau-karte.png`, true, 'button.map'], [`${dir}/vorschau-strecke.png`, true, '.row'], [`${dir}/vorschau-parken.png`, false, '.foot button'], [`${dir}/vorschau-park-and-ride.png`, true, '.foot button', '[data-tab=ride]'], ...(CASE ? [[`${dir}/vorschau-liste.png`, false, '.more']] : [])];
// Kacheln: für das Repo gezeichnet, mit CASE echte aus dem Ordner TILES (z-x-y.png)
const drawn = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#eef0e6"/><path d="M0 40C80 60 60 140 256 120V200C120 210 90 256 0 230z" fill="#cfe3bd"/><path d="M190 0C170 90 230 150 200 256" stroke="#a9d3de" stroke-width="12" fill="none"/><path d="M0 128H256M128 0V256M0 0 256 256" stroke="#fff" stroke-width="5"/><path d="M0 128H256" stroke="#e9a59b" stroke-width="3"/></svg>';
const tile = (url) => { const f = `${process.env.TILES}/${url.split('/').slice(-3).join('-')}`; return process.env.TILES && existsSync(f) ? { contentType: 'image/png', body: readFileSync(f) } : (process.env.TILES && console.log('Kachel fehlt', f), { contentType: 'image/svg+xml', body: drawn }); };
const browser = await chromium.launch();
await Promise.all(shots.map(async ([file, dark, click, then]) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1024 }, deviceScaleFactor: Number(process.env.DSF || 1), timezoneId: 'Europe/Berlin', locale: 'de-DE' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('Fehler:', e.message));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('Browser:', m.text()));
  await page.route('https://api.open-meteo.com/**', (r) => (data.hourly ? r.fulfill({ json: { hourly: data.hourly }, headers: { 'access-control-allow-origin': '*' } }) : r.abort()));
  await page.route('https://tile.openstreetmap.org/**', (r) => r.fulfill(tile(r.request().url())));
  // Streckenverlauf: ausgedacht, mit CASE aus data.route
  await page.route('https://routing.openstreetmap.de/**', (r) => {
    const [a, b] = r.request().url().split('/driving/')[1].split('?')[0].split(';').map((x) => x.split(',').map(Number));
    const line = data.route || Array.from({ length: 25 }, (_, i) => i / 24).map((k) => [a[0] + (b[0] - a[0]) * k + Math.sin(k * 9) * 0.004 * Math.sin(k * Math.PI), a[1] + (b[1] - a[1]) * k ** 1.5]);
    return r.fulfill({ json: { code: 'Ok', routes: [{ geometry: { coordinates: line } }] }, headers: { 'access-control-allow-origin': '*' } });
  });
  // Parkplätze: ausgedacht, um das gefragte Ziel herum
  await page.route('https://overpass-api.de/**', (r) => {
    const [, lat, lon] = new URLSearchParams(r.request().postData()).get('data').match(/around:\d+,([\d.]+),([\d.]+)/).map(Number);
    const lot = (m, tags) => ({ type: 'way', id: m, center: { lat: lat + m / 111195, lon: lon + m / 90000 }, tags: { amenity: 'parking', ...tags } });
    return r.fulfill({ json: { elements: data.lots || [lot(70, { fee: 'yes', name: 'Parkdeck am Tor' }), lot(190, { fee: 'no', name: 'Wanderparkplatz', capacity: '60' })] }, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.route('https://karte.test/', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0"><div style="width:1280px;height:1024px" id="w"></div>' }));
  await page.goto('https://karte.test/');
  await page.addScriptTag({ content: card });
  await page.evaluate(({ states, calendars, todo, config, now, dark }) => {
    // Waze ohne Wartezeit zwischen den Abfragen; lange Fristen (Abbruch) bleiben
    const slow = window.setTimeout;
    window.setTimeout = (f, ms, ...a) => slow(f, ms >= 20000 ? ms : Math.min(ms, 30), ...a);
    const el = document.createElement('ha-weekend-card');
    el.setConfig({ ...config, height: '1024px' });
    el._now = () => new Date(now);
    document.getElementById('w').appendChild(el);
    window.calls = [];
    el.hass = {
      states, themes: { darkMode: dark }, services: { waze_travel_time: { get_travel_times: {} } },
      callService: async (...a) => { window.calls.push(a); },
      callApi: async (m, url) => { const id = url.slice(10).split('?')[0]; if (!calendars[id]) throw new Error('fehlt'); return calendars[id]; },
      callWS: async (q) => {
        if (q.type === 'todo/item/list') return { items: todo };
        window.calls.push(q);
        const [a, b] = [q.service_data.origin, q.service_data.destination].map((x) => x.split(',').map(Number));
        const km = Math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 70) * 1.3;
        return { response: { routes: [{ duration: 4 + km, distance: km, name: 'B7', street_names: ['Hauptstr.', 'B7'] }, { duration: 9 + km, distance: km * 1.2, name: 'A99', street_names: ['A99'] }] } };
      },
    };
  }, { ...data, dark });
  await page.waitForTimeout(1500);
  if (click) {
    await page.locator(click).first().click();
    await page.waitForTimeout(400);
    if (then) await page.locator(then).first().click();
    await page.waitForTimeout(300);
  }
  const over = await page.evaluate(() => [...document.querySelector('ha-weekend-card').shadowRoot.querySelectorAll('.c,.e,.d,.side,.grp,.free,.ev,.dh,.sheet,.st,.row,.pr,.side')].filter((e) => e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2).map((e) => `${e.className} ${e.scrollWidth}/${e.clientWidth} ${e.scrollHeight}/${e.clientHeight}: ${e.textContent.slice(0, 60)}`));
  if (over.length) console.log(`${file}: abgeschnitten`, over);
  if (process.env.CHECK && !dark && !click) console.log(JSON.stringify(await page.evaluate(() => window.calls)));
  await page.screenshot({ path: file });
  await ctx.close();
  console.log(file);
}));
await browser.close();
