// Ausgedachte Termine, Orte und Werte. Heute ist Freitag, 19. März 2027, 13:05.
export const NOW = new Date('2027-03-19T13:05:00+01:00');
const D = { sa: '2027-03-20', so: '2027-03-21', mo: '2027-03-22' };
const ev = (d, a, b, summary, location = '', description = '') => ({ summary, start: { dateTime: `${D[d]}T${a}:00+01:00` }, end: { dateTime: `${D[d]}T${b}:00+01:00` }, location, description });
const day = (d, summary) => ({ summary, start: { date: D[d] }, end: { date: d === 'sa' ? D.so : d === 'so' ? D.mo : '2027-03-23' } });
const feed = (title, d, t, summary = '') => ({ title, link: 'https://stadt.test/', summary, published: `${D[d]}T${t}:00+0100` });
export const CALENDARS = {
  'calendar.familie': [ev('sa', '18:00', '20:00', 'Grillen bei Oma und Opa'), ev('sa', '10:45', '11:45', 'A: Wocheneinkauf')],
  'calendar.mia': [ev('sa', '09:00', '10:30', 'Schwimmkurs'), ev('so', '17:00', '18:00', 'Ranzen packen')],
  'calendar.leo': [ev('so', '09:30', '11:00', 'Fußballturnier')],
  'calendar.kinder': [
    ev('sa', '14:30', '15:30', 'Kasperltheater im Park', 'Stadtpark, 12345 Musterstadt', 'Der Kasper sucht die verlorene Krone. Für Kinder ab 3 Jahren.'),
    ev('sa', '15:00', '17:00', 'Offene Imkerei', 'Hof Lindenau, 12345 Lindenau'),
    ev('sa', '10:00', '11:00', 'Lernförderung für die 1. Klasse', 'Kursraum'),
    ev('so', '11:30', '13:00', 'Forschertag für Kinder (6+)', 'Naturmuseum, 12345 Musterstadt'),
    ev('so', '17:00', '18:30', 'Familienkonzert', 'Stadthalle, 12345 Musterstadt', 'Musik zum Mitmachen ab 5 Jahren.'),
  ],
  'calendar.maerkte': [ev('sa', '08:00', '16:00', 'Flohmarkt am Flussufer', 'Flussufer, 12345 Musterstadt')],
  'calendar.abfall': [day('mo', 'Papier')],
};
export const STATES = {
  'zone.home': { state: '0', attributes: { latitude: 51, longitude: 10 } },
  'sensor.termine_stadt': { state: '2', attributes: { entries: [feed('Bilderbuchkino (4+)', 'so', '15:00', 'Eine Geschichte vom kleinen Bären.'), feed('Forschertag für Kinder', 'so', '11:30')] } },
  'sensor.e10_lindenallee': { state: '1.67', attributes: { brand: 'Q1', street: 'Lindenallee', fuel_type: 'e10' } },
  'sensor.parken_rathaus': { state: '9', attributes: {} },
  'sensor.parken_bahnhof': { state: '214', attributes: {} },
  'sensor.parken_theater': { state: '38', attributes: {} },
  'sensor.parken_schloss': { state: 'unavailable', attributes: {} },
  'todo.einkauf': { state: '3', attributes: {} },
};
for (const id of Object.keys(CALENDARS)) STATES[id] = { state: 'off', attributes: { supported_features: id === 'calendar.familie' ? 1 : 0 } };
export const TODO = ['Milch', 'Eier', 'Grillkohle', 'Brötchen'].map((summary) => ({ summary, status: 'needs_action' }));
export const CONFIG = {
  theme: 'auto', town: 'Musterstadt', route: true, bike: 8,
  family: [{ entity: 'calendar.familie', name: 'Familie' }, { entity: 'calendar.mia', name: 'Mia', color: '#6FA38C' }, { entity: 'calendar.leo', name: 'Leo', color: '#C98572' }],
  codes: { A: 'Anna' },
  events: [{ entity: 'calendar.kinder', name: 'Familienkalender' }, { entity: 'sensor.termine_stadt', name: 'Stadt Musterstadt' }, { entity: 'calendar.maerkte', name: 'Marktkalender', kind: 'markt' }],
  shopping: 'todo.einkauf', waste: 'calendar.abfall', fuel: { type: 'e10', entities: ['sensor.e10_lindenallee'] },
  parking: {
    nearby: true,
    garages: [
      { name: 'Rathausgarage', short: 'Rathaus', text: 'Marktstraße', entity: 'sensor.parken_rathaus', spaces: 280, at: [51.001, 10.002] },
      { name: 'Parkhaus Bahnhof', short: 'Bahnhof', text: 'Gleisweg', entity: 'sensor.parken_bahnhof', spaces: 420, at: [50.997, 9.995] },
      { name: 'Theatergarage', short: 'Theater', text: 'Uferstraße', entity: 'sensor.parken_theater', spaces: 300, at: [51.004, 10.006] },
      { name: 'Schlossgarage', short: 'Schloss', text: 'Parkallee', entity: 'sensor.parken_schloss', spaces: 190, at: [50.999, 10.009] },
    ],
    ride: [
      { name: 'P+R Nord', short: 'Nord', text: 'Straßenbahn 3', label: 'Linie 3', spaces: 120, at: [51.02, 10.01] },
      { name: 'P+R Festwiese', short: 'Festwiese', text: 'Bus 12 und 14', label: 'Bus', at: [51.01, 10.04] },
      { name: 'Ufergarage', short: 'Ufer', text: '10 Minuten zu Fuß', label: '1 € je Stunde', price: '1,00 €', walk: true, at: [51.0, 9.985] },
    ],
  },
  open_sundays: [{ date: '2027-03-21', place: 'Innenstadt', hours: '13 bis 18' }],
  places: [
    { name: 'Wildgehege', town: 'Lindenau', at: [51.05, 10.08], where: 'draußen', icon: 'tiere' },
    { name: 'Großer Spielplatz', town: 'Musterstadt', at: [51.01, 10.03], where: 'draußen', icon: 'spielplatz' },
    { name: 'Burgruine', town: 'Bergdorf', at: [51.09, 9.9], where: 'draußen', icon: 'burg', age: 4 },
    { name: 'Hallenbad', town: 'Musterstadt', at: [51.02, 9.98], where: 'drinnen', icon: 'schwimmen' },
    { name: 'Naturmuseum', town: 'Musterstadt', at: [50.98, 10.05], where: 'drinnen', icon: 'museum', age: 3 },
    { name: 'Rund um den See', town: 'Seedorf', where: 'draußen', icon: 'wandern', length: 4.3, heights: [180, 215], note: 'Mit Rastplatz am Ufer.', track: 'wwnvH_lm|@wHaDaJk@mIfB{F`G}BfKGjNdAxOpAtO`@fNa@~KqAtIeAxGFzF|BvFzFdGlItG`JtGvHpFrF`DvDj@jDgBlEaGhGgKxHkNpHyO~EuOrAgNsA_L_FuIqHyGyH{FiGwFmEeGkDuGwDuGsFqF' },
    { name: 'Waldlehrpfad', town: 'Bergdorf', at: [51.08, 9.92], where: 'draußen', icon: 'natur' },
    { name: 'Ziegenhof', town: 'Lindenau', at: [51.07, 10.1], where: 'draußen', icon: 'bauernhof' },
    { name: 'Spielzeugmuseum', town: 'Bergdorf', at: [51.1, 9.88], where: 'drinnen', icon: 'museum', age: 5 },
    { name: 'Tobehalle', town: 'Lindenau', at: [51.06, 10.09], where: 'drinnen', icon: 'toben' },
  ],
};
/** Stundenwerte im Format von Open-Meteo: Samstag sonnig, Sonntag ab 11 Uhr Regen. */
export function weather(sat = D.sa, sun = D.so) {
  const o = { time: [], temperature_2m: [], precipitation: [], precipitation_probability: [], weather_code: [] };
  for (const [d, wet, top] of [[sat, null, 15], [sun, 11, 9]]) for (let h = 0; h < 24; h += 1) {
    const rain = wet !== null && h - 1 >= wet && h - 1 < 17;
    o.time.push(`${d}T${String(h).padStart(2, '0')}:00`);
    o.temperature_2m.push(top - Math.abs(15 - h) * (top > 10 ? 1.3 : 0.6));
    o.precipitation.push(rain ? 0.8 : 0);
    o.precipitation_probability.push(rain ? 80 : 5);
    o.weather_code.push(rain ? 61 : d === sat && h >= 10 && h < 18 ? 1 : 3);
  }
  return o;
}
