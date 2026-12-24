import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/logic.js';
import { CALENDARS, CONFIG, NOW, weather, STATES } from './fixture.mjs';

const now = NOW.getTime();
const [sat, sun] = L.weekend(now);
const cal = Object.fromEntries(Object.entries(CALENDARS).map(([k, v]) => [k, v.map(L.normEvent)]));
const own = (d) => L.familyDay(cal, CONFIG.family, CONFIG.codes, d);
const raw = [
  ...cal['calendar.kinder'].map((e) => ({ ...e, kind: 'kinder', source: 'K' })),
  ...STATES['sensor.termine_stadt'].attributes.entries.map((e) => ({ ...L.normFeed(e), kind: 'kinder', source: 'S' })),
  ...cal['calendar.maerkte'].map((e) => ({ ...e, kind: 'markt', source: 'M' })),
];
const day = (s) => new Date(`${s}T00:00`);

test('Wochenende: nächstes unter der Woche, laufendes am Samstag und Sonntag', () => {
  assert.equal(L.dayKey(sat), '2027-03-20');
  for (const d of ['2027-03-20T10:00', '2027-03-21T23:00']) assert.equal(L.dayKey(L.weekend(new Date(d).getTime())[0]), '2027-03-20');
  assert.equal(L.dayKey(L.weekend(new Date('2027-03-22T00:01').getTime())[0]), '2027-03-27');
});

test('Zeitumstellung: der Sonntag am 28.3.2027 bleibt ein Tag', () => {
  const [, s] = L.weekend(new Date('2027-03-27T10:00').getTime());
  assert.equal(L.dayKey(s), '2027-03-28');
  assert.equal(L.hm(L.at(s, 9)), '9:00');
});

test('Feiertage', () => {
  assert.equal(L.holiday(day('2026-12-26')), '2. Weihnachtstag');
  assert.equal(L.holiday(day('2027-03-28')), 'Ostersonntag');
  assert.equal(L.holiday(day('2027-05-27')), 'Fronleichnam');
  assert.equal(L.holiday(day('2027-05-27'), false), '');
});

test('Eigene Termine: Kürzel, Doppelte, Ausblenden', () => {
  assert.deepEqual(own(sat).map((e) => `${e.title}/${e.who}`), ['Schwimmkurs/Mia', 'Wocheneinkauf/Anna', 'Grillen bei Oma und Opa/Familie']);
  const e = cal['calendar.mia'][0];
  const cals = [{ entity: 'a', name: 'A', hide: ['schwimm'] }, { entity: 'b', name: 'B' }, { entity: 'c', name: 'C' }];
  assert.deepEqual(L.familyDay({ a: [e], b: [e], c: [e] }, cals, {}, sat).map((x) => x.who), ['B']);
});

test('Überschneidende Termine liegen nebeneinander', () => {
  const t = (a, b) => ({ start: L.at(sat, a), end: L.at(sat, b) });
  assert.deepEqual(L.lanes([t(9, 11), t(10, 12), t(11, 13), t(14, 15)]).map((x) => [x.lane, x.lanes]), [[0, 2], [1, 2], [0, 2], [0, 1]]);
});

test('Freie Zeit', () => {
  const f = L.freeTime(own(sat), sat, now);
  assert.deepEqual([L.hm(f.start), L.hm(f.end)], ['11:45', '18:00']);
  assert.equal(L.freeTime([], sat, now).whole, true);
  assert.equal(L.freeTime([], sat, L.at(sat, 17.5)), null);
});

test('Wetter: Regen gilt für die Stunde davor, drinnen bei Regen am Tag', () => {
  const a = L.weatherDay(weather(), sat), b = L.weatherDay(weather(), sun);
  assert.deepEqual([a.max, a.text, a.inside, a.icon], [15, 'trocken', false, 'sun']);
  assert.deepEqual([b.max, b.text, b.inside, b.icon], [9, 'Regen 11 bis 17', true, 'rain']);
  assert.equal(L.advice(a, b), 'Samstag raus, Sonntag drinnen');
  assert.equal(L.weatherDay(weather(), day('2027-04-03')), null);
});

test('Veranstaltungen: Kurse raus, Doppelte zusammen, Abgleich mit eigenen Terminen', () => {
  const s = L.eventsOf(raw, sat, { now, own: own(sat), home: 'Musterstadt' });
  assert.deepEqual(s.map((e) => e.title), ['Flohmarkt am Flussufer', 'Kasperltheater im Park', 'Offene Imkerei']);
  assert.equal(s[0].clash, '');
  assert.equal(s[1].age, 'ab 3 Jahren');
  const u = L.eventsOf(raw, sun, { now, own: own(sun), home: 'Musterstadt' });
  assert.deepEqual(u.map((e) => `${e.title}|${e.clash}`), ['Forschertag für Kinder|', 'Bilderbuchkino|', 'Familienkonzert|Ranzen packen']);
});

test('Veranstaltungen: Dauertermine, Vergangenes und Abendtermine fehlen', () => {
  const e = (title, a, b, more) => ({ title, start: L.at(sat, a), end: L.at(sat, b), kind: 'kinder', location: '', description: '', ...more });
  const all = [e('Dauerausstellung', 0, 24, { allDay: true }), e('Puppenbühne', 10, 11), e('Lange Nacht', 20, 23), e('Zirkus', 15, 17)];
  assert.deepEqual(L.eventsOf(all, sat, { now: L.at(sat, 12) }).map((x) => x.title), ['Zirkus']);
  assert.deepEqual(L.eventsOf(all, sat, { now, hide: ['zirkus'] }).map((x) => x.title), ['Puppenbühne']);
});

test('Auswahl: höchstens ein Markt, Passendes zuerst', () => {
  const e = (title, h, kind, clash = '') => ({ title, kind, clash, best: { start: h } });
  const l = [e('M1', 1, 'markt'), e('M2', 2, 'markt'), e('K1', 3, 'kinder', 'x'), e('K2', 4, 'kinder'), e('K3', 5, 'kinder')];
  assert.deepEqual(L.pick(l, 3).map((x) => x.title), ['M1', 'K2', 'K3']);
  assert.deepEqual(L.pick(l.slice(0, 2), 3).map((x) => x.title), ['M1', 'M2']);
});

test('Feed-Einträge mit und ohne Kalenderfelder', () => {
  const f = L.normFeed({ title: 'Lesung &#8222;Bär&#8220;', published: '2027-01-01T08:00:00+0100', mec_startdate: '2027-03-20', mec_starthour: '15:00', mec_enddate: '2027-03-20', mec_endhour: '16:30', mec_location: 'Bücherei', mec_category: 'Kinder' }, { category: 'Kinder|Famil' });
  assert.deepEqual([f.title, L.hm(f.start), L.hm(f.end), f.location], ['Lesung "Bär"', '15:00', '16:30', 'Bücherei']);
  assert.equal(L.normFeed({ title: 'x', published: '2027-01-01', mec_category: 'Senioren' }, { category: 'Kinder' }), null);
  assert.equal(L.normFeed({ title: 'x', published: 'kaputt' }), null);
});

test('Alter, Ort und Titelvergleich', () => {
  assert.equal(L.ageOf('Bilderbuchkino (5+)'), 'ab 5 Jahren');
  assert.equal(L.ageOf('für Kinder von 3 bis 6 Jahren'), 'ab 3 Jahren');
  assert.equal(L.ageOf('Konzert'), '');
  assert.equal(L.placeOf('Theater, Hauptstr. 5, 12345 Lindenau', 'Musterstadt'), 'Theater, Lindenau');
  assert.equal(L.placeOf('Hauptstraße 5, 12345 Lindenau'), 'Lindenau');
  assert.ok(L.sameTitle('Forschertag für Kinder (6+)', 'Forschertag für Kinder'));
  assert.ok(!L.sameTitle('Bilderbuchkino', 'Forschertag'));
});

test('Ideen: passend zum Wetter, zur Jahreszeit, gemischt und stabil', () => {
  const p = L.readPlaces([...CONFIG.places, { name: 'Freibad', at: '51,10', where: 'draußen', icon: 'schwimmen', season: '6-8' }]);
  const o = { day: sat, weather: { inside: false }, free: { start: 0, end: 6 * L.HOUR }, home: { lat: 51, lon: 10 } };
  const a = L.ideas(p, o).slice(0, 3);
  assert.deepEqual(a.map((x) => x.where), ['out', 'out', 'out']);
  assert.ok(!a.some((x) => x.name === 'Freibad'));
  assert.deepEqual(L.ideas(p, o).slice(0, 3), a);
  assert.ok(L.ideas(p, { ...o, weather: { inside: true } }).every((x) => x.where === 'in'));
  assert.throws(() => L.readPlaces([{ name: 'X', where: 'oben' }]), /where/);
});

test('Geschäfte', () => {
  assert.equal(L.shops([sat, sun], now, CONFIG.open_sundays).title, 'Sonntag offen');
  assert.equal(L.shops([sat, sun], now).title, 'Nur Samstag offen');
  const xmas = [day('2026-12-26'), day('2026-12-27')];
  assert.deepEqual(L.shops(xmas, day('2026-12-24').getTime()), { title: 'Beide Tage zu', text: 'Samstag ist 2. Weihnachtstag' });
  assert.equal(L.shops(xmas, day('2026-12-26').getTime()).title, 'Zu bis Montag');
});

test('Müll', () => {
  const w = (s) => L.waste(cal['calendar.abfall'], new Date(s).getTime());
  assert.deepEqual(w('2027-03-19T13:00'), { title: 'Papier', text: 'Montag, Sonntagabend rausstellen' });
  assert.equal(w('2027-03-21T13:00').text, 'Morgen, heute Abend rausstellen');
  assert.equal(w('2027-03-22T07:00').text, 'wird heute abgeholt');
  assert.equal(w('2027-03-22T13:00'), null);
});

test('Tanken: günstigste offene Tankstelle', () => {
  const st = (state, a = {}) => ({ state, attributes: a });
  const hass = { states: { 'sensor.a_e10': st('1.60'), 'binary_sensor.a': st('off'), 'sensor.b_e10': st('1.70', { brand: 'JET', street: 'RINGWEG' }), 'sensor.b_diesel': st('1.50') }, entities: Object.fromEntries([['sensor.a_e10', 'a'], ['binary_sensor.a', 'a'], ['sensor.b_e10', 'b'], ['sensor.b_diesel', 'b']].map(([entity_id, device_id]) => [entity_id, { entity_id, device_id, platform: 'tankerkoenig' }])) };
  const b = L.cheapest(hass, { fuel: 'e10' });
  assert.equal(b.price, 1.7);
  assert.equal(b.fuel, 'E10');
});

test('Ideen zum Blättern: jedes Ziel genau einmal, jede Seite gemischt', () => {
  const icons = ['tiere', 'tiere', 'tiere', 'burg', 'burg', 'park', 'park'];
  const p = L.readPlaces(icons.map((icon, i) => ({ name: `Z${i}`, at: [51, 10 + i / 100], where: 'draußen', icon })));
  const l = L.ideas(p, { day: sat, weather: { inside: false }, free: null, home: { lat: 51, lon: 10 } });
  assert.equal(new Set(l.map((x) => x.name)).size, 7);
  assert.equal(new Set(l.slice(0, 3).map((x) => x.icon)).size, 3);
  assert.equal(new Set(l.slice(3, 6).map((x) => x.icon)).size, 3);
});
