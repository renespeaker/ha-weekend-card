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

test('Quelle mit Auswahlwörtern, eigener Uhrzeitgrenze und erfundenem Ende', () => {
  const e = (title, a, b, more) => ({ title, start: L.at(sat, a), end: L.at(sat, b), kind: 'kinder', location: '', description: '', ...more });
  const only = ['Karnevalszug', 'Kirmes'];
  const all = [e('Prunksitzung', 15, 18, { only }), e('Kirmes Lindenau', 0, 120, { only, allDay: true }), e('Karnevalszug', 13, 14, { only, description: '• Termin: Sa, 2. Januar, 13:00\n• Ort: Markt' }), e('Kirmes ohne Ende', 0, 24 * 9, { only, allDay: true })];
  const r = L.eventsOf(all, sat, { now });
  assert.deepEqual(r.map((x) => `${x.title}|${L.whenText(x)}`), ['Kirmes Lindenau|ganztägig', 'Karnevalszug|13:00 Uhr']);
  assert.equal(L.whenText(L.eventsOf([e('Basteln', 13, 14, { description: '• Termin: Sa, 2. Januar, 13:00 bis 14:00\n' })], sat, { now })[0]), '13:00 bis 14:00 Uhr');
  assert.equal(L.eventsOf([e('Stadtfest', 0, 24, { allDay: true })], sat, { now }).length, 0);
  assert.equal(L.eventsOf([e('Stadtfest', 0, 24, { allDay: true, wholeDay: true })], sat, { now }).length, 1);
  const both = L.eventsOf([e('Pippi', 15, 16, { last: true }), e('Pippi', 15, 17)], sat, { now });
  assert.deepEqual(both.map((x) => [x.last, x.slots.length]), [[false, 1]]);
  assert.equal(L.eventsOf([e('Baumleuchten', 19, 20)], sat, { now }).length, 0);
  assert.equal(L.eventsOf([e('Baumleuchten', 19, 20, { until: 20 })], sat, { now }).length, 1);
});

test('Auswahl: höchstens ein Markt, Passendes zuerst', () => {
  const e = (title, h, kind, clash = '') => ({ title, kind, clash, best: { start: h } });
  const l = [e('M1', 1, 'markt'), e('M2', 2, 'markt'), e('K1', 3, 'kinder', 'x'), e('K2', 4, 'kinder'), e('K3', 5, 'kinder')];
  assert.deepEqual(L.pick(l, 3).map((x) => x.title), ['M1', 'K2', 'K3']);
  assert.deepEqual(L.pick([...l, { ...e('K4', 6, 'kinder'), first: true }], 3).map((x) => x.title), ['M1', 'K2', 'K4']);
  assert.deepEqual(L.pick([...l, { ...e('K4', 6, 'kinder', 'x'), first: true }], 3).map((x) => x.title), ['M1', 'K2', 'K3']);
  assert.deepEqual(L.pick([{ ...e('K0', 0, 'kinder'), last: true }, ...l], 3).map((x) => x.title), ['M1', 'K2', 'K3']);
  assert.deepEqual(L.pick([{ ...e('K0', 0, 'kinder'), last: true }, ...l.slice(0, 4)], 3).map((x) => x.title), ['K0', 'M1', 'K2']);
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

test('Tagesvorschlag: ganzer Tag mit Ziel und Veranstaltung, Abfahrt vor dem Beginn', () => {
  const free = L.freeTime([], sat, now);
  const places = L.readPlaces(CONFIG.places).map((p) => ({ ...p, km: 10 })).filter((p) => p.where === 'out');
  const e = { title: 'Theater', kind: 'kinder', place: 'Bühne', best: { start: L.at(sat, 15), end: L.at(sat, 16), known: true, allDay: false, clash: '' } };
  const drive = { [places[0].name]: { min: 13 } };
  const list = L.plans({ day: sat, free, events: [e], places, drive });
  assert.deepEqual(list[0].map((s) => `${s.name} ${L.hm(s.start)}-${L.hm(s.end)} ${s.leave ? L.hm(s.leave) : '-'}`), [`${places[0].name} 10:00-12:30 9:45`, 'Theater 15:00-16:00 -']);
  assert.equal(new Set(list.map((l) => l.map((s) => s.name).join())).size, list.length);
  for (const l of list) for (const [i, s] of l.entries()) assert.ok(s.start >= free.start && s.end <= free.end && (!i || s.start - l[i - 1].end >= L.HOUR));
  assert.ok(!L.plans({ day: sat, free, events: [e], places, drive, not: ['Theater'] }).flat().some((s) => s.name === 'Theater'));
});

test('Tagesvorschlag: kurze Zeit ein Ziel, zu weit oder ohne Zeit keines, draußen im Trockenen', () => {
  const p = [{ name: 'Hof', where: 'out', town: '', km: 5 }];
  const free = { start: L.at(sat, 15), end: L.at(sat, 18.5) };
  const [a] = L.plans({ day: sat, free, places: p, drive: { Hof: { min: 13 } } });
  assert.deepEqual([a.length, L.hm(a[0].start), L.hm(a[0].end), L.hm(a[0].leave)], [1, '15:30', '17:30', '15:15']);
  assert.deepEqual(L.plans({ day: sat, free: { start: L.at(sat, 15), end: L.at(sat, 17) }, places: p, drive: { Hof: { min: 40 } } }), []);
  assert.deepEqual(L.plans({ day: sat, free: null, places: p }), []);
  const hours = [9, 10, 11, 12].map((hour) => ({ hour, wet: true })).concat([13, 14, 15, 16, 17].map((hour) => ({ hour, wet: false })));
  assert.equal(L.hm(L.plans({ day: sat, free: L.freeTime([], sat, now), weather: { hours }, places: p })[0][0].start), '13:00');
});

test('Veranstaltung wird knapp, wenn die Fahrt nicht in die Lücke passt', () => {
  const e = (a, b) => ({ kind: 'kinder', best: { start: L.at(sat, a), end: L.at(sat, b), known: true, clash: '' } });
  const o = [{ start: L.at(sat, 12), end: L.at(sat, 15) }];
  assert.equal(L.tight(e(15, 16), o, 9), 9);
  assert.equal(L.tight(e(15.5, 16), o, 9), 0);
  assert.equal(L.tight(e(10, 12), o, 9), 9);
  assert.equal(L.tight(e(15, 16), o, undefined), 0);
  assert.equal(L.tight(e(17, 18), o, 20, L.at(sat, 16.8)), 20);
});

test('Kleine Karte: alle Pins im Bild und auseinander, Kacheln decken die Fläche', () => {
  const pts = [[51, 10], [51, 10], [51.001, 10.001], [51.2, 10.3], [50.9, 9.8]].map(([lat, lon]) => ({ lat, lon }));
  const v = L.mapView(pts, 260, 296);
  for (const q of v.pins) assert.ok(q.x >= 15 && q.x <= 245 && q.y >= 15 && q.y <= 281);
  for (const [i, a] of v.pins.entries()) for (const b of v.pins.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 22);
  assert.ok(Math.min(...v.tiles.map((t) => t.left)) <= 0 && Math.max(...v.tiles.map((t) => t.left + t.size)) >= 260);
  assert.ok(v.tiles.length <= 12);
  assert.equal(L.mapView(pts.slice(0, 1), 260, 296).tiles[0].z, 13);
});

test('Strecken von Waze: schnellste zuerst, große Straßen, eine andere zur Wahl', () => {
  const r = L.readRoutes([
    { duration: 24.4, distance: 19.2, name: 'B9', street_names: ['Hauptstr.', 'B9', 'B9 - Uferstr.'] },
    { duration: 20.6, distance: 23.5, name: 'A59', street_names: ['A59', 'A 562', 'A59'] },
  ]);
  assert.deepEqual(r, { min: 21, km: 23.5, via: 'A 59, A 562', other: { min: 24, km: 19.2, via: 'B 9' } });
  assert.deepEqual(L.readRoutes([{ duration: 5, name: 'Dorfstraße' }]), { min: 5, km: null, via: 'Dorfstraße' });
  assert.equal(L.readRoutes([]), null);
  assert.equal(L.readRoutes(undefined), null);
});

test('Große Karte: die Strecke bleibt ganz im Bild und trifft Start und Ziel', () => {
  const v = L.mapView([{ lat: 51, lon: 10 }, { lat: 51.05, lon: 10.08 }], 800, 896, { pad: 70, gap: 50, zoomMax: 15, line: [[10, 51], [10.2, 51.02], [10.08, 51.05]] });
  assert.equal(v.line.length, 3);
  for (const q of v.line) assert.ok(q.x >= 69 && q.x <= 731 && q.y >= 69 && q.y <= 827);
  assert.ok(Math.hypot(v.line[0].x - v.pins[0].x, v.line[0].y - v.pins[0].y) < 1);
  assert.ok(Math.hypot(v.line[2].x - v.pins[1].x, v.line[2].y - v.pins[1].y) < 1);
});

test('Touren: Verlauf lesen, Länge und Runde erkennen, Dauer in Worten', () => {
  assert.deepEqual(L.readTrack('_p~iF~ps|U_ulLnnqC_mqNvxq`@'), [[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]]);
  assert.equal(L.readTrack('abc'), null);
  assert.equal(L.readTrack('ä!'), null);
  const [open, given] = L.readPlaces([{ name: 'Weg', track: '_p~iF~ps|U_ulLnnqC' }, { name: 'Runde', track: '_p~iF~ps|U_ulLnnqC~tlLonqC', length: 5.8, heights: [87, 184], at: [51, 10] }]);
  assert.ok(open.length > 240 && open.length < 260 && !open.round);
  assert.deepEqual([open.lat, open.lon], [38.5, -120.2]);
  assert.ok(given.round && given.length === 5.8 && given.lat === 51);
  assert.throws(() => L.readPlaces([{ name: 'X', track: 'abc' }]), /track/);
  assert.equal(L.readPlaces([{ name: 'Zoo', at: [51, 10] }])[0].track, null);
  assert.deepEqual([[5.8, 3], [2.4, 3], [3, 3], [4.5, 3], [5.3, 10], [0.2, 10]].map((x) => L.pace(...x)), ['etwa 2 Stunden', 'etwa 50 Minuten', 'etwa 1 Stunde', 'etwa 1½ Stunden', 'etwa 30 Minuten', 'etwa 5 Minuten']);
});

test('Große Karte: Fahrrad nur für nahe Ziele, die Runde zuerst', () => {
  assert.deepEqual(L.modes({ track: [[1, 1], [2, 2]], km: 5 }, { home: true, bike: 8 }), ['walk', 'car', 'bike']);
  assert.deepEqual(L.modes({ track: null, km: 9 }, { home: true, bike: 8 }), ['car']);
  assert.deepEqual(L.modes({ track: null, km: 3 }, { home: true, bike: 0 }), ['car']);
  assert.deepEqual(L.modes({ track: null, km: null }, { home: false, bike: 8 }), []);
});

test('Parken: Konfiguration prüfen, freie Plätze sortieren und einstufen', () => {
  const at = [51, 10];
  const c = L.readParking({ nearby: true, garages: [{ name: 'A', entity: 'sensor.a', spaces: 300, at }, { name: 'B', entity: 'sensor.b', spaces: 800, at }, { name: 'C', entity: 'sensor.c', spaces: 300, at }, { name: 'D', entity: 'sensor.d', spaces: 300, at }], ride: [{ name: 'P+R', at }] });
  const l = L.garageList(c.garages, { 'sensor.a': { state: '9' }, 'sensor.b': { state: '412' }, 'sensor.c': { state: '41' }, 'sensor.d': { state: 'unavailable' } });
  assert.deepEqual(l.map((g) => [g.name, g.free, g.level]), [['B', 412, 'ok'], ['C', 41, 'warn'], ['A', 9, 'bad'], ['D', null, '']]);
  assert.equal(L.garageList(c.garages, { 'sensor.a': { state: '0' } })[0].free, 0);
  assert.deepEqual(L.readParking(undefined), { garages: [], ride: [], nearby: false });
  assert.throws(() => L.readParking(true));
  assert.throws(() => L.readParking({ garages: [{ name: 'A', at, entity: 'light.a' }] }), /entity/);
  assert.throws(() => L.readParking({ ride: [{ name: 'A' }] }), /at/);
});

test('Parken am Ziel: nah und kostenlos zuerst, private fallen weg, der nähere steht dabei', () => {
  const place = { lat: 51, lon: 10 };
  const lot = (m, tags) => ({ type: 'way', center: { lat: 51 + m / 111195, lon: 10 }, tags: { amenity: 'parking', ...tags } });
  const b = L.bestParking([lot(20, { access: 'private' }), lot(30, { parking: 'lane' }), lot(100, { fee: 'yes', name: 'Teuer' }), lot(350, { fee: 'no', name: 'Waldparkplatz', capacity: '80' }), lot(700, { fee: 'no' })], place);
  assert.equal(b.name, 'Waldparkplatz');
  assert.equal(b.near.name, 'Teuer');
  assert.equal(L.parkingText(b), 'etwa 350 m entfernt, kostenlos, 80 Plätze');
  assert.equal(L.parkingText(b.near), 'etwa 100 m entfernt, kostenpflichtig');
  assert.equal(L.bestParking([lot(80, { fee: 'yes' }), lot(790, { fee: 'no' })], place).fee, 'yes'); // kostenlos, aber viel zu weit
  assert.equal(L.bestParking([lot(10, { access: 'no' })], place), null);
  assert.equal(L.parkingText(L.bestParking([lot(10, { access: 'customers', fee: 'Mo-Fr 08:00-18:00', maxstay: '2 hours' })], place)), 'direkt am Ziel, zeitweise kostenpflichtig, nur für Gäste, Parkdauer begrenzt');
  assert.match(L.parkingQuery(place), /around:800,51\.0000,10\.0000/);
});
