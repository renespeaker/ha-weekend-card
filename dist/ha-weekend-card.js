/* ha-weekend-card – erzeugt aus src/, nicht von Hand ändern */
(() => {
// Reine Logik ohne DOM: Wochenende, Wetter, freie Zeit, Veranstaltungen, Ausflugsideen.

const HOUR = 3600000;
const two = (n) => String(n).padStart(2, '0');
const hm = (t) => { const d = new Date(t); return `${d.getHours()}:${two(d.getMinutes())}`; };
const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
const at = (day, hours) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(hours), Math.round((hours % 1) * 60)).getTime();
const shift = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Samstag und Sonntag, um die es gerade geht: am Wochenende das laufende, sonst das nächste. */
function weekend(now) {
  const d = new Date(now);
  const wd = d.getDay();
  const sat = shift(d, wd === 0 ? -1 : 6 - wd);
  return [sat, shift(sat, 1)];
}

/* ---------- Feiertage ---------- */

function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1);
}

/** Name des bundesweiten Feiertags (dazu Fronleichnam und Allerheiligen, wenn `west`) oder ''. */
function holiday(day, west = true) {
  const y = day.getFullYear();
  const k = `${day.getDate()}.${day.getMonth() + 1}.`;
  const fixed = { '1.1.': 'Neujahr', '1.5.': 'Tag der Arbeit', '3.10.': 'Tag der Deutschen Einheit', '25.12.': '1. Weihnachtstag', '26.12.': '2. Weihnachtstag', ...(west ? { '1.11.': 'Allerheiligen' } : {}) };
  if (fixed[k]) return fixed[k];
  const e = easter(y);
  const move = { [-2]: 'Karfreitag', 0: 'Ostersonntag', 1: 'Ostermontag', 39: 'Christi Himmelfahrt', 49: 'Pfingstsonntag', 50: 'Pfingstmontag', ...(west ? { 60: 'Fronleichnam' } : {}) };
  for (const [n, name] of Object.entries(move)) if (dayKey(shift(e, Number(n))) === dayKey(day)) return name;
  return '';
}

/* ---------- Kalender ---------- */

/** Termin aus der Kalender-Schnittstelle von Home Assistant vereinheitlichen. */
function normEvent(x) {
  if (!x || !x.start) return null;
  const allDay = !x.start.dateTime;
  const p = (v) => (v && v.dateTime ? Date.parse(v.dateTime) : v && v.date ? new Date(`${v.date}T00:00`).getTime() : NaN);
  const start = p(x.start);
  let end = p(x.end);
  if (!Number.isFinite(start)) return null;
  if (!Number.isFinite(end) || end < start) end = start;
  return { title: String(x.summary || '').trim(), start, end, allDay, location: String(x.location || ''), description: String(x.description || '') };
}

const has = (text, words) => (words || []).some((w) => w && text.toLowerCase().includes(String(w).toLowerCase()));

/** Eigene Termine eines Tages: Kürzel vor dem Doppelpunkt werden zu Namen, Doppeltes fällt weg. */
function familyDay(byCal, cals, codes, day) {
  const from = at(day, 0);
  const to = at(shift(day, 1), 0);
  const out = [];
  const seen = new Map();
  cals.forEach((c) => {
    for (const e of byCal[c.entity] || []) {
      if (e.start >= to || (e.end <= from && !(e.start === e.end && e.start >= from)) || !e.title || has(e.title, c.hide)) continue;
      let title = e.title;
      let who = c.name || '';
      const m = title.match(/^([A-ZÄÖÜ]{1,2}(?:\s*[,+&]\s*[A-ZÄÖÜ]{1,2})*)\s*:\s*(.+)$/);
      if (m) {
        const names = m[1].split(/\s*[,+&]\s*/).map((k) => (codes || {})[k]);
        if (names.every(Boolean)) {
          title = m[2];
          who = names.length > 1 ? `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}` : names[0];
        }
      }
      const key = `${title.toLowerCase()}|${e.start}`;
      if (seen.has(key)) continue;
      const own = cals.find((x) => x.name && x.name === who);
      const item = { ...e, title, who, color: (own || c).color, whole: e.allDay || (e.start <= from && e.end >= to) };
      seen.set(key, item);
      out.push(item);
    }
  });
  return out.sort((a, b) => a.start - b.start || b.end - a.end);
}

/** Überschneidende Termine nebeneinander legen: lane = Spalte, lanes = Anzahl Spalten der Gruppe. */
function lanes(events) {
  let group = [];
  let until = -Infinity;
  const close = () => { const n = Math.max(1, ...group.map((e) => e.lane + 1)); group.forEach((e) => { e.lanes = n; }); group = []; };
  const out = events.map((e) => ({ ...e }));
  for (const e of out) {
    if (e.start >= until) { close(); until = -Infinity; }
    const taken = new Set(group.filter((g) => g.end > e.start).map((g) => g.lane));
    e.lane = 0;
    while (taken.has(e.lane)) e.lane += 1;
    group.push(e);
    until = Math.max(until, e.end);
  }
  close();
  return out;
}

/** Die längste Lücke zwischen 9 und 18:30 Uhr, am laufenden Tag erst ab jetzt. */
function freeTime(events, day, now) {
  let t = at(day, 9);
  const stop = at(day, 18.5);
  if (now > t) t = Math.ceil(now / (HOUR / 2)) * (HOUR / 2);
  let best = null;
  const take = (a, b) => { if (b - a >= 1.5 * HOUR && (!best || b - a > best.end - best.start)) best = { start: a, end: b }; };
  for (const e of events.filter((x) => !x.whole).sort((a, b) => a.start - b.start)) {
    if (e.end <= t) continue;
    if (e.start >= stop) break;
    take(t, e.start);
    t = Math.max(t, e.end);
  }
  take(t, stop);
  if (best) best.whole = best.start <= at(day, 9) && best.end >= stop;
  return best;
}

/* ---------- Wetter ---------- */

/** Stundenwerte von Open-Meteo auf einen Tag zusammenfassen (8 bis 20 Uhr, nass = Regen wahrscheinlich). */
function weatherDay(hourly, day) {
  if (!hourly || !hourly.time) return null;
  const k = dayKey(day.getTime());
  const h = [];
  hourly.time.forEach((t, i) => {
    if (String(t).slice(0, 10) !== k) return;
    const hour = Number(String(t).slice(11, 13));
    const temp = hourly.temperature_2m[i];
    if (temp === null || temp === undefined) return;
    // Niederschlag und Wahrscheinlichkeit gelten für die Stunde davor, deshalb der nächste Wert.
    const mm = Number((hourly.precipitation || [])[i + 1]) || 0;
    const prob = (hourly.precipitation_probability || [])[i + 1];
    const code = Number((hourly.weather_code || [])[i]);
    const wet = mm >= 0.2 && !(prob < 40);
    const snow = wet && temp <= 1.5;
    h.push({ hour, temp, wet, snow, sun: !wet && code <= 2 });
  });
  const d = h.filter((x) => x.hour >= 8 && x.hour < 20);
  if (!d.length) return null;
  const core = d.filter((x) => x.hour >= 10 && x.hour < 17);
  const wet = d.filter((x) => x.wet);
  const max = Math.round(Math.max(...d.map((x) => x.temp)));
  const snow = wet.length > 0 && wet.every((x) => x.snow);
  const rain = snow ? 'Schnee' : 'Regen';
  let text = 'trocken';
  if (wet.length >= 9) text = rain;
  else if (wet.length) {
    const first = wet[0].hour;
    const last = wet[wet.length - 1].hour + 1;
    if (first <= 8) text = `${rain} bis ${last}`;
    else if (last >= 20) text = `${rain} ab ${first}`;
    else text = wet.length === last - first ? `${rain} ${first} bis ${last}` : 'Schauer';
  }
  const suns = core.filter((x) => x.sun).length;
  const inside = core.filter((x) => x.wet && !x.snow).length >= 3 || max < 3 && !snow;
  return { hours: h.filter((x) => x.hour >= 8 && x.hour <= 20), max, text, inside, snow, icon: snow ? 'snow' : core.filter((x) => x.wet).length >= 2 ? 'rain' : suns >= 3 ? 'sun' : 'cloud' };
}

/** Rückfall: Tageswerte der Wetter-Entität. */
function weatherDaily(list, day) {
  const f = (list || []).find((x) => dayKey(Date.parse(x.datetime)) === dayKey(day.getTime()));
  if (!f) return null;
  const c = String(f.condition || '');
  const snow = c === 'snowy';
  const wet = /rain|pour|lightning|hail/.test(c);
  const max = Math.round(f.temperature);
  return { hours: [], max, text: snow ? 'Schnee' : wet ? 'Regen' : 'trocken', inside: wet || max < 3 && !snow, snow, icon: snow ? 'snow' : wet ? 'rain' : /sunny|partly/.test(c) ? 'sun' : 'cloud' };
}

/** Satz im Kopf: „Samstag raus, Sonntag drinnen“. */
function advice(a, b) {
  if (!a && !b) return '';
  const w = (x) => (x.inside ? 'drinnen' : 'raus');
  if (a && b) return w(a) === w(b) ? `Beide Tage ${a.inside ? 'eher drinnen' : 'raus'}` : `Samstag ${w(a)}, Sonntag ${w(b)}`;
  return a ? `Samstag ${w(a)}` : `Sonntag ${w(b)}`;
}

/* ---------- Veranstaltungen ---------- */

// Kurse, Beratung, Angebote nur für Erwachsene: kein Ausflug fürs Wochenende.
const NOT_FUN = /\bkurse?\b|\w*kurs\b|training|workout|lernförderung|nachhilfe|selbstverteidigung|gesprächs(abend|kreis)|selbsthilfe|beratung|sprechtag|sprechstunde|informations(abend|tag|veranstaltung)|infoabend|elternabend|studien|berufskolleg|berufsorient|mütter-väter|eltern-kind-café|stillcafé|trauer|abgesagt|entfällt|ausgebucht|schallplatten|briefmarken|ü\s?\d\d\b/i;

const plain = (s) => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&#8211;|&ndash;/g, '–').replace(/&#8222;|&#8220;|&#8221;|&quot;/g, '"').replace(/&#038;|&amp;/g, '&').replace(/&#8217;|&#039;/g, '’').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

/** „(5+)“, „ab 4 Jahren“, „für Kinder von 3 bis 6 Jahren“ → „ab 5 Jahren“ */
function ageOf(text) {
  const m = String(text).match(/\((\d{1,2})\s*\+\)|\bab\s+(\d{1,2})\s*(?:J\.|Jahren?)|von\s+(\d{1,2})\s*(?:bis|-|–)\s*\d{1,2}\s*Jahren/i);
  const n = m && Number(m[1] || m[2] || m[3]);
  return n ? `ab ${n} Jahren` : '';
}

/** „Junges Theater, Hauptstr. 5, 12345 Musterstadt“ → „Junges Theater, Musterstadt“ */
function placeOf(location, home = '') {
  const parts = plain(location).split(/\s*,\s*/).filter(Boolean);
  if (!parts.length) return '';
  const zip = parts.map((p) => p.match(/\b\d{5}\s+([^\d].*)$/)).find(Boolean);
  const city = zip ? zip[1].trim() : '';
  const first = parts[0].replace(/\b\d{5}\b.*$/, '').trim();
  const street = /(str\.?|straße|allee|platz|weg|markt|gasse|ring|ufer)\s*\d+\s*[a-z]?$/i.test(first);
  const name = first.length > 42 ? first.split(/\s+[–-]\s+/).pop() : first;
  if (street || !name) return city || name;
  return city && city !== home && !name.includes(city) ? `${name}, ${city}` : name;
}

/** Beschreibung aus Sammelkalendern auf den eigentlichen Text kürzen. */
function textOf(description) {
  const s = String(description || '');
  const m = s.match(/BESCHREIBUNG\s*\n([\s\S]*?)(?:\n\s*\n[A-ZÄÖÜ &]{5,}\n|$)/);
  const t = m ? m[1] : /^TERMIN & ORT/.test(s) ? '' : s;
  return plain(t.replace(/^\s*•\s*/gm, ' ').replace(/https?:\/\/\S+/g, ''));
}
const priceOf = (d) => { const m = String(d || '').match(/Eintritt:\s*([^\n]+)/); return m && !/unbekannt/i.test(m[1]) ? plain(m[1]) : ''; };

/** Eintrag des Feedparser-Sensors in dieselbe Form bringen wie einen Kalendertermin. */
function normFeed(e, src = {}) {
  if (!e || !e.title) return null;
  if (src.category && !new RegExp(src.category, 'i').test(String(e.mec_category || e.category || ''))) return null;
  let start = Date.parse(e.published);
  let end = NaN;
  let allDay = false;
  if (e.mec_startdate) {
    const t = (d, h) => { const m = String(h || '').match(/^(\d{1,2}):(\d{2})/); return m ? new Date(`${d}T${two(m[1])}:${m[2]}`).getTime() : NaN; };
    start = t(e.mec_startdate, e.mec_starthour);
    end = t(e.mec_enddate || e.mec_startdate, e.mec_endhour);
    if (!Number.isFinite(start)) { start = new Date(`${e.mec_startdate}T00:00`).getTime(); allDay = true; }
  } else if (Number.isFinite(start) && new Date(start).getHours() === 0 && new Date(start).getMinutes() === 0) allDay = true;
  if (!Number.isFinite(start)) return null;
  return { title: plain(e.title), start, end: end > start ? end : start, allDay, location: String(e.mec_location || ''), description: plain(e.summary) };
}

const LETTERS = (s) => plain(s).toLowerCase().replace(/\(\d{1,2}\s*\+\)/g, ' ').replace(/[^a-zäöüß0-9]+/g, ' ').trim();

/** Meinen zwei Titel dieselbe Veranstaltung? */
function sameTitle(a, b) {
  const x = LETTERS(a), y = LETTERS(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [s, l] = x.length < y.length ? [x, y] : [y, x];
  if (s.length >= 8 && ` ${l} `.includes(` ${s} `)) return true;
  const A = new Set(x.split(' ').filter((w) => w.length > 2)), B = new Set(y.split(' ').filter((w) => w.length > 2));
  if (Math.min(A.size, B.size) < 2) return false;
  const both = [...A].filter((w) => B.has(w)).length;
  return both / (A.size + B.size - both) >= 0.6;
}

/**
 * Veranstaltungen eines Tages: aussortieren, Doppelte zusammenfassen, mit den eigenen Terminen abgleichen.
 * raw: [{ …Termin, kind: 'kinder'|'markt', source }]
 */
function eventsOf(raw, day, { now = 0, own = [], hide = [], show = [], home = '', until = 19 } = {}) {
  const from = at(day, 0), to = at(shift(day, 1), 0);
  const out = [];
  for (const e of raw) {
    if (!e || !e.title || e.start >= to || (e.end > e.start ? e.end <= from : e.start < from)) continue;
    const market = e.kind === 'markt';
    const long = e.end - e.start;
    if (e.allDay && (!market || long > 4 * 24 * HOUR)) continue; // Dauerausstellungen tragen oft nur ein Datum
    if (!e.allDay && (long > 14 * HOUR || e.start < from)) continue;
    if (has(e.title, hide) || (NOT_FUN.test(e.title) && !has(e.title, show))) continue;
    if (!e.allDay && e.start >= at(day, until)) continue;
    const stop = e.allDay ? to : e.end > e.start ? e.end : e.start + 1.5 * HOUR;
    if (stop <= now || (!market && !e.allDay && e.start < now - HOUR / 2)) continue;
    const slot = { start: e.start, end: stop, known: e.end > e.start, allDay: e.allDay };
    const twin = out.find((o) => sameTitle(o.title, e.title));
    if (twin) {
      const s = twin.slots.find((x) => x.start === slot.start);
      if (!s) twin.slots.push(slot);
      else if (!s.known && slot.known) Object.assign(s, slot);
      for (const k of ['place', 'text', 'price', 'age']) if (!twin[k]) twin[k] = info(e, home)[k];
      continue;
    }
    out.push({ title: plain(e.title).replace(/\s*\(\d{1,2}\s*\+\)/, ''), kind: e.kind, source: e.source, slots: [slot], ...info(e, home) });
  }
  const busy = own.filter((x) => !x.whole);
  for (const e of out) {
    e.slots.sort((a, b) => a.start - b.start);
    const market = e.kind === 'markt';
    for (const s of e.slots) {
      const hit = busy.filter((b) => b.start < s.end && Math.max(b.end, b.start + 1) > s.start);
      // Ein Markt geht den ganzen Tag: er passt, solange nebenbei zwei Stunden frei bleiben.
      const left = s.end - s.start - hit.reduce((n, b) => n + Math.min(b.end, s.end) - Math.max(b.start, s.start), 0);
      s.clash = hit.length && !((market || s.allDay) && left >= 2 * HOUR) ? hit[0].title : '';
    }
    e.best = e.slots.find((s) => !s.clash) || e.slots[0];
    e.clash = e.best.clash;
  }
  return out.sort((a, b) => a.best.start - b.best.start);
}
const info = (e, home) => ({ place: placeOf(e.location, home), text: textOf(e.description), price: priceOf(e.description), age: ageOf(`${e.title} ${textOf(e.description)}`) });

/** Die besten `n` je Tag, höchstens ein Markt, solange genug anderes da ist; am zweiten Tag lieber etwas Neues. */
function pick(list, n, before = []) {
  const score = (e) => (e.clash ? 0 : 4) + (before.some((b) => sameTitle(b.title, e.title)) ? 0 : 2) + (e.age ? 1 : 0) + (e.kind === 'markt' ? 0 : 0.5);
  const sorted = list.map((e, i) => ({ e, i, s: score(e) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.e);
  const market = sorted.filter((e) => e.kind === 'markt');
  const kids = sorted.filter((e) => e.kind !== 'markt');
  const keep = market.length && n > 1 ? 1 : 0;
  const out = kids.slice(0, n - keep);
  out.push(...market.slice(0, n - out.length));
  return out.sort((a, b) => a.best.start - b.best.start);
}

/** „11:00 und 15:00“ für die Einzelansicht, „bis 20:00“ für Märkte. */
function whenText(e) {
  if (e.best.allDay) return 'ganztägig';
  if (e.slots.length > 1) { const t = e.slots.map((s) => hm(s.start)); return `${t.slice(0, -1).join(', ')} und ${t[t.length - 1]} Uhr`; }
  return e.best.known ? `${hm(e.best.start)} bis ${hm(e.best.end)} Uhr` : `${hm(e.best.start)} Uhr`;
}

/* ---------- Ausflugsideen ---------- */

function distanceKm(a, b) {
  if (!a || !b || ![a.lat, a.lon, b.lat, b.lon].every(Number.isFinite)) return null;
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const WO = { drinnen: 'in', 'draußen': 'out', draussen: 'out', beides: 'both' };

/** Ausflugsziele aus der Konfiguration prüfen. `at` = [Breite, Länge], `season` = "3-11" (Monate). */
function readPlaces(list) {
  return (Array.isArray(list) ? list : []).map((p, i) => {
    if (!p || !p.name) throw new Error(`ha-weekend-card: places, Eintrag ${i + 1}: "name" fehlt`);
    const where = WO[String(p.where || 'beides').toLowerCase()];
    if (!where) throw new Error(`ha-weekend-card: places, „${p.name}“: "where" ist drinnen, draußen oder beides`);
    const c = Array.isArray(p.at) ? p.at.map(Number) : String(p.at || '').split(',').map(Number);
    const s = String(p.season || '').match(/^(\d{1,2})\s*-\s*(\d{1,2})$/);
    if (p.season && !s) throw new Error(`ha-weekend-card: places, „${p.name}“: "season" als Monate schreiben, z. B. "3-11"`);
    return { name: String(p.name), town: String(p.town || ''), lat: c.length === 2 ? c[0] : NaN, lon: c.length === 2 ? c[1] : NaN, where, icon: p.icon || '', age: Number(p.age) || 0, note: String(p.note || ''), season: s ? [Number(s[1]), Number(s[2])] : null };
  });
}

const inSeason = (p, m) => !p.season || (p.season[0] <= p.season[1] ? m >= p.season[0] && m <= p.season[1] : m >= p.season[0] || m <= p.season[1]);

/** Stabile Zufallszahl 0–1 je Text: dieselbe Auswahl das ganze Wochenende, nächste Woche eine andere. */
function rnd(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Alle Ideen passend zum Wetter, sortiert zum Blättern: Nahes bevorzugt, bei wenig freier Zeit nichts Weites,
 * auf jeder Seite (`n` Stück) möglichst jede Art nur einmal.
 */
function ideas(places, { day, weather, free, home, n = 3, not = [] }) {
  const key = dayKey(day.getTime());
  const month = day.getMonth() + 1;
  const hours = free ? (free.end - free.start) / HOUR : 0;
  const all = places
    .filter((p) => !not.includes(p.name) && inSeason(p, month) && (!weather || p.where === 'both' || p.where === (weather.inside ? 'in' : 'out')))
    .map((p) => ({ ...p, km: distanceKm(home, p) }))
    .filter((p) => p.km === null || hours >= 4 || p.km <= 15)
    .map((p) => ({ p, s: rnd(`${p.name}|${key}`) + (p.km === null ? 0.3 : Math.max(0, 1 - p.km / 30) * 0.7) + (weather && p.where !== 'both' ? 0.15 : 0) }))
    .sort((a, b) => b.s - a.s)
    .map((x) => x.p);
  const out = [];
  while (all.length) {
    const page = [];
    for (const once of [true, false]) for (const p of [...all]) {
      if (page.length >= n) break;
      if (once && p.icon && page.some((o) => o.icon === p.icon)) continue;
      page.push(p);
      all.splice(all.indexOf(p), 1);
    }
    out.push(...page);
  }
  return out;
}

/* ---------- Praktisches ---------- */

const WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

/** Sind die Geschäfte offen? sundays: [{ date, place, hours, tentative }] */
function shops(days, now, sundays = [], west = true) {
  const [sat, sun] = days;
  const list = sundays.map((s) => ({ ...s, date: String(s.date) }));
  const open = list.filter((s) => s.date === dayKey(sun.getTime()));
  const satOff = holiday(sat, west);
  if (open.length) return { title: 'Sonntag offen', text: open.map((s) => [s.place, s.hours && `${s.hours} Uhr`].filter(Boolean).join(', ')).join(' und ') + (open.every((s) => s.tentative) ? ', unter Vorbehalt' : '') };
  if (satOff) {
    let d = shift(sun, 1);
    while (d.getDay() === 0 || holiday(d, west)) d = shift(d, 1);
    return dayKey(now) < dayKey(sat.getTime()) ? { title: 'Beide Tage zu', text: `Samstag ist ${satOff}` } : { title: `Zu bis ${WD[d.getDay()]}`, text: satOff };
  }
  const next = list.filter((s) => s.date > dayKey(sun.getTime())).sort((a, b) => a.date.localeCompare(b.date))[0];
  const nd = next && new Date(`${next.date}T00:00`);
  const soon = nd && nd - sun < 29 * 24 * HOUR ? `${next.place} öffnet So, ${nd.getDate()}.${nd.getMonth() + 1}.` : 'Sonntag ist alles zu';
  return dayKey(now) === dayKey(sun.getTime()) ? { title: 'Heute zu', text: nd && soon !== 'Sonntag ist alles zu' ? soon : 'morgen wieder offen' } : { title: 'Nur Samstag offen', text: soon };
}

/** Nächste Müllabholung in den kommenden Tagen. */
function waste(events, now) {
  const today = dayKey(now);
  const d = new Date(now);
  const next = events.filter((e) => dayKey(e.start) > today || (dayKey(e.start) === today && d.getHours() < 12)).sort((a, b) => a.start - b.start);
  if (!next.length) return null;
  const k = dayKey(next[0].start);
  const names = [...new Set(next.filter((e) => dayKey(e.start) === k).map((e) => e.title))];
  const day = new Date(next[0].start);
  const eve = shift(day, -1);
  const word = (x) => (dayKey(x.getTime()) === today ? 'Heute' : dayKey(x.getTime()) === dayKey(shift(d, 1).getTime()) ? 'Morgen' : WD[x.getDay()]);
  return { title: names.join(' und '), text: k === today ? 'wird heute abgeholt' : `${word(day)}, ${word(eve).replace('Heute', 'heute')}${word(eve) === 'Heute' ? ' Abend' : 'abend'} rausstellen` };
}

/** Günstigste offene Tankstelle aus den Sensoren der Integration Tankerkönig (oder den genannten). */
function cheapest(hass, cfg = {}) {
  const st = (hass && hass.states) || {};
  const reg = Object.values((hass && hass.entities) || {}).filter((e) => e.platform === 'tankerkoenig');
  const fuel = String(cfg.fuel || 'e10').toLowerCase();
  const end = { e10: /_e10(_\d+)?$/, e5: /(_super|_e5)(_\d+)?$/, diesel: /_diesel(_\d+)?$/ }[fuel];
  if (!end) throw new Error('ha-weekend-card: "fuel" ist e10, e5 oder diesel');
  const ids = cfg.entities && cfg.entities.length ? cfg.entities : reg.map((e) => e.entity_id).filter((id) => id.startsWith('sensor.') && (st[id] && st[id].attributes.fuel_type ? st[id].attributes.fuel_type === fuel : end.test(id)));
  let best = null;
  for (const id of ids) {
    const s = st[id];
    const price = s && Number(s.state);
    if (!(price > 0)) continue;
    const dev = (reg.find((e) => e.entity_id === id) || {}).device_id;
    const o = dev && reg.find((e) => e.device_id === dev && e.entity_id.startsWith('binary_sensor.'));
    if (o && st[o.entity_id] && st[o.entity_id].state === 'off') continue;
    if (best && best.price <= price) continue;
    const a = s.attributes || {};
    const nice = (x) => { const t = String(x || '').trim(); return t.length > 3 && t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s\-(])([a-zäöü])/g, (m, p, c) => p + c.toUpperCase()) : t; };
    best = { price, name: a.brand ? [nice(a.brand), nice(a.street)].filter(Boolean).join(', ') : String(a.friendly_name || id).replace(/^(benzinpreis|spritpreis)\s+/i, '').replace(/\s+(super\s*)?(e10|e5|super|diesel)$/i, '') };
  }
  return best && { ...best, fuel: { e10: 'E10', e5: 'Super E5', diesel: 'Diesel' }[fuel] };
}


const VERSION = '0.2.2';
const DESIGN_W = 1280;
const DESIGN_H = 1024;
const CLOSE_AFTER = 90000; // Fenster schließt sich von selbst, das Panel hängt im Flur
const TURN_BACK = 5 * 60000;
const PER_PAGE = 3;
const STORE = 'ha-weekend-card';
const CALENDAR_WAIT = 20000; // ein hängender Kalender hält die anderen nicht auf
const RELOAD = 15 * 60000; // Kalender aus Home Assistant neu lesen
const WEATHER_EVERY = HOUR;
const DRIVE_FOR = 3 * HOUR; // so lange gilt eine Fahrzeit
const COLORS = ['#8C939C', '#5E9FA6', '#C2789A', '#8A8FD6', '#B5915E', '#6FA38C', '#C98572', '#7E97B8', '#A58CC0'];
const H0 = 8;
const H1 = 20;

const P = {
  cal: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M9 15.500l2 2 4-4"/>',
  again: '<path d="M20 11a8 8 0 0 0-14.3-4L3.500 9.500M4 13a8 8 0 0 0 14.3 4l2.200-2.500"/><path d="M3.500 4.500v5h5M20.500 19.500v-5h-5"/>',
  sun: '<circle cx="12" cy="12" r="4.200"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400"/>',
  cloud: '<path d="M7 18a4 4 0 0 1 .3-8 5.500 5.500 0 0 1 10.400 1.300A3.400 3.400 0 0 1 17.500 18z"/>',
  rain: '<path d="M7 15a4 4 0 0 1 .3-8 5.500 5.500 0 0 1 10.400 1.300A3.400 3.400 0 0 1 17.500 15z"/><path stroke="var(--rain)" d="M8.500 18l-1 3M12.500 18l-1 3M16.500 18l-1 3"/>',
  snow: '<path d="M7 15a4 4 0 0 1 .3-8 5.500 5.500 0 0 1 10.400 1.300A3.400 3.400 0 0 1 17.500 15z"/><path stroke="var(--rain)" stroke-width="2.600" d="M8 19h.01M12 18.500h.01M16 19h.01M10 21.500h.01M14 21.500h.01"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  tiere: '<path d="M12 21c-2.500 0-3.500-2-3.500-4.500S9.500 12 12 12s3.500 2 3.500 4.500S14.500 21 12 21zM10 12C7 11 5 8 5.500 3.500M14 12c3-1 5-4 4.500-8.500M6 8 3 6.500M18 8l3-1.500"/>',
  spielplatz: '<path d="M4 21V8l5-4v17M9 7h5l6 13M4 12h5M4 16h5"/>',
  natur: '<path d="M2 20 9 7l4.500 8 2.500-4 6 9z"/>',
  schwimmen: '<path d="M3 17c1.500-1.300 3-1.300 4.500 0s3 1.300 4.500 0 3-1.300 4.500 0 3 1.300 4.500 0M3 21c1.500-1.300 3-1.300 4.500 0s3 1.300 4.500 0 3-1.300 4.500 0 3 1.300 4.500 0M6 13l5-4-3-3 5-2"/><circle cx="17" cy="10" r="2"/>',
  museum: '<path d="M3 9.500 12 4l9 5.500zM5 9.500V18M10 9.500V18M14 9.500V18M19 9.500V18M3 21h18M4 18h16"/>',
  burg: '<path d="M4 21V6h3v2h3V6h4v2h3V6h3v15zM10 21v-5a2 2 0 0 1 4 0v5M4 11h16"/>',
  toben: '<circle cx="12" cy="12" r="8.500"/><path d="M4 9.500c5 2 11 2 16 0M9.500 4c2 5 2 11 0 16"/>',
  bauernhof: '<path d="M3 21V10l9-6 9 6v11zM8 21v-7h8v7M8 14l8 7M16 14l-8 7"/>',
  park: '<path d="M12 21v-7M12 14c-4 0-6-2-6-5 0-3.500 3-6 6-6s6 2.500 6 6c0 3-2 5-6 5zM5 21h14"/>',
  ziel: '<path d="M12 21s7-6.500 7-11.500A7 7 0 0 0 5 9.500C5 14.500 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>',
  cart: '<path d="M3 4h2.500l2.300 11h10.400L20.500 8H6.300"/><circle cx="9" cy="19" r="1.500"/><circle cx="17" cy="19" r="1.500"/>',
  fuel: '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M7 7h4v4H7zM14 12h2a1.500 1.500 0 0 1 1.500 1.500V17a1.700 1.700 0 0 0 3.500 0V9l-3-3"/>',
  shop: '<path d="M4 10v10h16V10M3 10l2-6h14l2 6zM9.500 20v-6h5v6"/>',
  bin: '<path d="M5 7h14M9 7V4h6v3M6.500 7l1 14h9l1-14M10.500 11v6M13.500 11v6"/>',
};
const PLACE_ICONS = ['tiere', 'spielplatz', 'natur', 'schwimmen', 'museum', 'burg', 'toben', 'bauernhof', 'park'];
const ic = (name) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[name] || P.ziel}</svg>`;
const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NAMES = ['Samstag', 'Sonntag'];

const STYLE = `
:host{display:block;position:relative;overflow:hidden;box-sizing:border-box;font-family:Inter,Roboto,system-ui,sans-serif;background:var(--bg);
  --bg:#F2F4F6;--card:#FFF;--inner:#EEF1F4;--line:#D9DFE5;--text:#16202A;--muted:#55626E;--border:#B5C0CA;--accent:#F2B544;--good:#13795C;--rain:#3D8FE6;--cloud:#C3CCD4;--soft:#46525D}
:host([data-theme="dark"]){--bg:#0F1418;--card:#182028;--inner:#1F2933;--line:#26313B;--text:#E8EEF2;--muted:#9AA8B4;--border:#33414D;--good:#5FD4B1;--rain:#6CB6FF;--cloud:#4A5966;--soft:#B4C0CA}
*{box-sizing:border-box;margin:0}
.stage{position:absolute;left:0;top:0;width:${DESIGN_W}px;height:${DESIGN_H}px;transform-origin:0 0;padding:16px;display:grid;gap:12px;
  grid-template-columns:584px 340px 300px;grid-template-rows:96px 752px 120px;background:var(--bg);color:var(--text);font-size:15px;line-height:1.35;font-variant-numeric:tabular-nums}
.c{background:var(--card);border-radius:12px;padding:18px 20px;display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden}
svg.i{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none;display:block}
button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;border:0;background:none;padding:0;text-align:left;min-width:0;min-height:0}
button:focus-visible{outline:3px solid var(--text);outline-offset:2px}
h3{font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--muted);flex:none}
h3 em{float:right;font-style:normal;font-weight:600;font-size:13px;letter-spacing:0;text-transform:none}
.cut{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

.head{grid-column:1/4;flex-direction:row;align-items:center;gap:18px;padding:14px 22px}
.head .ico{width:52px;height:52px;border-radius:12px;background:var(--inner);display:grid;place-items:center;flex:none}
.head .ico svg{width:30px;height:30px}
.head .t{flex:1;min-width:0;line-height:1.3}
.head .t b{font-size:26px;font-weight:700;display:block}
.head .t span{font-size:15px;font-weight:600;display:block;margin-top:3px}
.again{height:46px;padding:0 16px 0 12px;border:1px solid var(--border);border-radius:10px;font-size:15px;font-weight:600;display:flex;align-items:center;gap:10px;flex:none;margin-right:12px}
.again svg{width:20px;height:20px}
.again.on svg{animation:spin 1s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.again.on svg{animation:none;opacity:.5}}
.clock{text-align:right;flex:none;line-height:1.3}
.clock b{font-size:34px;font-weight:700;display:block;line-height:1}
.clock span{font-size:13px;color:var(--muted)}

.days{padding:16px 18px 14px 12px;display:grid;grid-template-columns:34px minmax(0,1fr) minmax(0,1fr);column-gap:22px;grid-template-rows:74px 1fr}
.days.whole{grid-template-rows:104px 1fr}
.dh .r{display:flex;align-items:flex-start;gap:10px}
.dh b{font-size:24px;line-height:1.15;display:block}.dh span{font-size:14px;color:var(--muted);display:block}
.dh .w{margin-left:auto;text-align:right;white-space:nowrap}
.dh svg{width:34px;height:34px;margin-top:2px}.dh svg.y{color:var(--accent)}
.dh .all{margin-top:9px;font-size:13px;font-weight:600;color:var(--text);border-left:4px solid var(--k);background:color-mix(in srgb,var(--k) 22%,var(--card));border-radius:6px;padding:3px 8px}
.axis,.col{position:relative}
.axis i{position:absolute;right:0;font:600 13px Inter,Roboto,sans-serif;color:var(--muted);transform:translateY(-50%)}
.col .g{position:absolute;left:46px;right:0;border-top:1px solid var(--line)}
.wx{position:absolute;left:0;width:8px}
.tp{position:absolute;left:15px;font-size:14px;font-weight:600;transform:translateY(-50%)}
.box{position:absolute;left:52px;right:0;top:0;bottom:0}
.ev{position:absolute;border-radius:8px;border-left:4px solid var(--k);background:color-mix(in srgb,var(--k) 22%,var(--card));padding:4px 9px;overflow:hidden;line-height:1.25}
.ev b{font-weight:600;font-size:15px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:var(--n,2);overflow:hidden;overflow-wrap:break-word;hyphens:auto}
.ev span{font-size:13px;color:var(--soft);display:block}
.free{position:absolute;left:0;right:0;border:2px dashed color-mix(in srgb,var(--muted) 55%,transparent);border-radius:10px;background:var(--card);display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:2px;overflow:hidden}
.free b{font-size:22px;line-height:1.2}.free span{font-size:14px;color:var(--muted);max-width:180px}
.now{position:absolute;left:46px;right:0;border-top:2px solid var(--text)}

.grp{flex:1;display:flex;flex-direction:column;min-height:0}
.grp+.grp{border-top:1px solid var(--line);padding-top:14px;margin-top:12px}
.gh{display:flex;align-items:center;margin:0 0 4px;flex:none;height:30px}.gh b{font-size:18px}
.more,.turn button{height:38px;border:1px solid var(--border);border-radius:10px;font-size:13px;font-weight:600}
.more{margin-left:auto;padding:0 12px}
.turn{margin-left:auto;display:flex;gap:8px}
.turn button{width:44px;display:grid;place-items:center}.turn svg{width:20px;height:20px;stroke-width:2.2}
.e{flex:1 1 0;min-height:0;display:grid;grid-template-columns:52px minmax(0,1fr);column-gap:10px;align-content:center;border-top:1px solid var(--line);max-height:120px;width:100%}
.gh+.e{border-top:0}
.e .h{font-weight:700;font-size:16px;line-height:1.3}
.e .n{font-weight:600;font-size:16px;line-height:1.25;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:break-word;hyphens:auto}
.e .p{font-size:14px;color:var(--muted)}
.fit{display:flex;align-items:center;gap:5px;font-size:13px;font-weight:600;color:var(--good);margin-top:2px}
.fit svg{width:16px;height:16px;stroke-width:2.600}.fit.no{color:var(--muted)}
.d{flex:1 1 0;min-height:0;max-height:104px;border-radius:10px;background:var(--inner);display:grid;grid-template-columns:26px minmax(0,1fr) auto;gap:12px;align-items:center;padding:0 14px;margin-top:8px;width:100%}
.d .n{font-weight:600;font-size:16px;line-height:1.25;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:break-word;hyphens:auto}
.d .p{font-size:13px;color:var(--muted);margin-top:2px}
.d .m{text-align:right;font-weight:700;font-size:22px;line-height:1}
.d .m small{display:block;font-size:12px;font-weight:600;color:var(--muted);margin-top:2px}
.empty{flex:1;display:grid;place-items:center;text-align:center;color:var(--muted);padding:8px}

.foot{grid-column:1/4;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.foot .c{flex-direction:row;gap:14px;align-items:center;padding:0 18px}.foot svg{width:30px;height:30px}
.foot .c>div{min-width:0}
.foot b{font-size:18px;display:block;line-height:1.25;margin-top:3px}
.foot span{font-size:14px;color:var(--muted);line-height:1.3;margin-top:1px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}

.veil{position:absolute;inset:0;background:rgba(15,20,24,.55);display:grid;place-items:center}
.sheet{width:820px;max-height:900px;background:var(--card);border-radius:12px;padding:28px 32px;display:flex;flex-direction:column;overflow:hidden}
.sheet h2{font-size:32px;line-height:1.2;text-wrap:balance}
.sheet .when{font-size:20px;font-weight:600;margin-top:12px}
.sheet .where{font-size:18px;color:var(--muted);margin-top:4px}
.sheet p{font-size:19px;line-height:1.45;margin-top:16px;overflow-y:auto}
.sheet .l{margin-top:14px;overflow-y:auto}
.sheet .l .e{min-height:74px;max-height:none;padding:10px 0;grid-template-columns:76px minmax(0,1fr)}
.sheet .l .e:first-child{border-top:0}
.sheet .l .h,.sheet .l .n{font-size:18px}.sheet .l .p{font-size:15px}
.sheet .f{display:flex;align-items:center;gap:16px;margin-top:22px;flex:none}
.sheet .f span{flex:1;font-size:15px;color:var(--muted)}
.x{height:52px;padding:0 20px 0 14px;border:1px solid var(--border);border-radius:10px;font-size:17px;font-weight:700;display:flex;align-items:center;gap:8px}
`;

const KINDS = ['kinder', 'markt'];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

class HaWeekendCard extends HTMLElement {
  setConfig(config) {
    const c = { theme: 'auto', title: 'Wochenende', refresh: 4, travel: 'waze', region: 'eu', holidays_west: true, hide: [], show: [], ...(config || {}) };
    this._family = [].concat(c.family || []).map((x, i) => {
      const o = typeof x === 'string' ? { entity: x } : { ...x };
      if (!/^calendar\./.test(o.entity || '')) throw new Error('ha-weekend-card: Unter "family" stehen Kalender (entity: calendar.…)');
      return { ...o, color: /^#[0-9a-f]{6}$/i.test(o.color || '') ? o.color : COLORS[i % COLORS.length], hide: [].concat(o.hide || []) };
    });
    this._sources = [].concat(c.events || []).map((x) => {
      const o = typeof x === 'string' ? { entity: x } : { ...x };
      if (!/^(calendar|sensor)\./.test(o.entity || '')) throw new Error('ha-weekend-card: Unter "events" stehen Kalender (calendar.…) oder Feedparser-Sensoren (sensor.…)');
      o.kind = o.kind || 'kinder';
      if (!KINDS.includes(o.kind)) throw new Error('ha-weekend-card: "kind" ist kinder oder markt');
      return o;
    });
    this._places = readPlaces(c.places);
    this._wasteCals = [].concat(c.waste || []);
    this._sundays = [].concat(c.open_sundays || []);
    const every = Number(c.refresh);
    if (!(every >= 0)) throw new Error('ha-weekend-card: "refresh" ist eine Zahl in Stunden, 0 schaltet das automatische Abrufen ab');
    this._every = every ? Math.max(1, every) * HOUR : 0;
    if (c.fuel) cheapest(null, this._fuelCfg(c));
    this._config = c;
    this._byCal = this._byCal || {};
    this._down = this._down || new Set();
    this._drive = this._drive || {};
    this._open = null;
    this._loaded = 0;
    this._queue();
  }

  _fuelCfg(c) {
    return typeof c.fuel === 'object' ? { fuel: c.fuel.type, entities: c.fuel.entities } : { fuel: c.fuel === true ? 'e10' : c.fuel };
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    if (this.isConnected && !this._root) this._build();
    const feeds = this._sources.filter((s) => s.entity.startsWith('sensor.')).map((s) => hass && hass.states && hass.states[s.entity]);
    const todo = hass && hass.states && hass.states[this._config.shopping];
    const seen = [!!(hass && hass.themes && hass.themes.darkMode), ...feeds];
    if (todo !== this._todoSeen) {
      this._todoSeen = todo;
      this._loadTodo();
    }
    if (!this._seen || seen.some((s, i) => s !== this._seen[i])) {
      this._seen = seen;
      this._queue();
    }
    this._work();
  }

  getCardSize() { return 12; }

  _now() { return new Date(); }

  connectedCallback() {
    if (this._config && !this._root) this._build();
    clearInterval(this._tick);
    this._tick = setInterval(() => this._onTick(), 1000);
    if (this._root && !this._ro) this._watch();
    this._queue();
  }

  disconnectedCallback() {
    clearInterval(this._tick);
    if (this._ro) this._ro.disconnect();
    this._ro = null;
  }

  _watch() {
    if (typeof ResizeObserver === 'undefined') return;
    this._ro = new ResizeObserver(() => this._fit());
    this._ro.observe(this);
  }

  _build() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    this.style.height = String(this._config.height || 'calc(100vh - var(--header-height, 56px))');
    this.shadowRoot.innerHTML = `<style>${STYLE}</style><div class="stage" id="stage" lang="de"></div>`;
    this._root = this.shadowRoot;
    this._stage = this._root.getElementById('stage');
    this._root.addEventListener('click', (ev) => this._onClick(ev));
    this._root.addEventListener('keydown', (ev) => ev.key === 'Escape' && this._show(null));
    try {
      this._mem = JSON.parse(localStorage.getItem(STORE)) || {};
    } catch (e) {
      this._mem = {};
    }
    this._drive = this._mem.drive || {};
    this._checked = this._mem.checked || 0;
    this._watch();
    this._queue();
  }

  _save() {
    const now = this._now().getTime();
    for (const k of Object.keys(this._drive)) if (now - this._drive[k].t > 24 * HOUR) delete this._drive[k];
    try {
      localStorage.setItem(STORE, JSON.stringify({ drive: this._drive, checked: this._checked }));
    } catch (e) { /* ohne Speicher gilt alles nur bis zum Neuladen */ }
  }

  /** Die Entwurfsfläche 1280 × 1024 als Ganzes auf die verfügbare Größe skalieren und mittig setzen. */
  _fit() {
    const w = this.clientWidth;
    const h = this.clientHeight;
    if (!w || !h || !this._stage) return;
    const k = Math.min(w / DESIGN_W, h / DESIGN_H);
    this._stage.style.transform = `translate(${Math.max(0, (w - DESIGN_W * k) / 2)}px, ${Math.max(0, (h - DESIGN_H * k) / 2)}px) scale(${k})`;
  }

  _queue() {
    if (this._raf || !this._root) return;
    this._raf = requestAnimationFrame(() => {
      this._raf = null;
      try {
        this._render();
      } catch (e) {
        console.error('ha-weekend-card:', e);
      }
    });
  }

  _onTick() {
    if (!this._root) return;
    const now = this._now().getTime();
    if (this._open && now > this._until) this._show(null);
    if (this._page && !this._open && now > this._turned + TURN_BACK) {
      this._page = null; // nach einer Pause wieder die ersten Vorschläge
      this._queue();
    }
    this._work();
    const minute = Math.floor(now / 60000);
    if (minute !== this._minute) {
      this._minute = minute;
      this._queue();
    }
  }

  /* ---------- Daten holen, nur solange die Karte zu sehen ist ---------- */

  _work() {
    if (!this._root || !this._hass || !this.isConnected || document.hidden) return;
    const now = this._now().getTime();
    const key = dayKey(weekend(now)[0].getTime());
    if (now - this._loaded >= RELOAD || key !== this._for) {
      this._loaded = now;
      this._for = key;
      this._load();
    }
    if (now - (this._wxTried || 0) >= (this._wx ? WEATHER_EVERY : 10 * 60000)) {
      this._wxTried = now;
      this._loadWeather();
    }
    if (this._every && now - Math.max(this._checked || 0, this._tried || 0) >= this._every) this._check();
  }

  /** Termine aller Kalender für Wochenende und die Tage bis zur nächsten Müllabholung. */
  async _load() {
    const h = this._hass;
    if (!h || !h.callApi) return;
    const now = this._now();
    const [sat, sun] = weekend(now);
    const from = Math.min(at(now, 0), at(sat, 0));
    const to = at(sun, 0) + 6 * 24 * HOUR;
    const q = `start=${encodeURIComponent(new Date(from).toISOString())}&end=${encodeURIComponent(new Date(to).toISOString())}`;
    const ids = [...new Set([...this._family, ...this._sources].map((x) => x.entity).concat(this._wasteCals))].filter((id) => id.startsWith('calendar.'));
    const run = (this._run = (this._run || 0) + 1);
    const week = this._for;
    const down = new Set();
    // Jeder Kalender erscheint, sobald er da ist. Wer zu lange braucht, gilt vorerst als nicht erreichbar.
    await Promise.all(ids.map((id) => {
      const got = h.callApi('GET', `calendars/${id}?${q}`).then((list) => {
        if (week !== this._for) return;
        this._byCal[id] = (list || []).map(normEvent).filter(Boolean);
        down.delete(id);
        this._down.delete(id);
        this._queue();
      }, (e) => {
        down.add(id);
        console.warn('ha-weekend-card: Kalender nicht lesbar', id, e);
      });
      return Promise.race([got.then(() => true), sleep(CALENDAR_WAIT).then(() => false)]).then((done) => {
        if (done) return;
        down.add(id);
        console.warn('ha-weekend-card: Kalender antwortet nicht', id);
      });
    }));
    // Läuft schon ein neuerer Abruf, meldet der die Ausfälle.
    if (run === this._run || !this._ready) this._down = down;
    this._ready = true;
    this._queue();
  }

  async _loadTodo() {
    const id = this._config.shopping;
    if (!id || !this._hass || !this._hass.callWS) return;
    try {
      const r = await this._hass.callWS({ type: 'todo/item/list', entity_id: id });
      this._todo = ((r && r.items) || []).filter((i) => i.status !== 'completed').map((i) => i.summary);
      this._queue();
    } catch (e) {
      console.warn('ha-weekend-card: Einkaufsliste nicht lesbar', e);
    }
  }

  _home() {
    const h = this._hass || {};
    const z = h.states && h.states['zone.home'] && h.states['zone.home'].attributes;
    const lat = Number(z ? z.latitude : h.config && h.config.latitude);
    const lon = Number(z ? z.longitude : h.config && h.config.longitude);
    return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
  }

  /** Stundenwerte von Open-Meteo (auf etwa 1 km gerundeter Ort); klappt das nicht, Tageswerte der Wetter-Entität. */
  async _loadWeather() {
    const home = this._home();
    if (home) {
      try {
        const u = new URLSearchParams({ latitude: home.lat.toFixed(2), longitude: home.lon.toFixed(2), hourly: 'temperature_2m,precipitation,precipitation_probability,weather_code', timezone: 'Europe/Berlin', forecast_days: '8' });
        const r = await fetch(`https://api.open-meteo.com/v1/forecast?${u}`);
        if (!r.ok) throw new Error(String(r.status));
        this._wx = (await r.json()).hourly;
        this._queue();
        return;
      } catch (e) {
        console.warn('ha-weekend-card: Open-Meteo nicht erreichbar', e);
      }
    }
    const id = this._config.weather;
    if (!id || !this._hass.connection) return;
    try {
      const stop = await this._hass.connection.subscribeMessage((m) => {
        this._daily = m && m.forecast;
        this._queue();
        setTimeout(() => stop && stop(), 0);
      }, { type: 'weather/subscribe_forecast', forecast_type: 'daily', entity_id: id });
    } catch (e) {
      console.warn('ha-weekend-card: Wetter-Entität nicht lesbar', e);
    }
  }

  /** Home Assistant bitten, Kalender-Abos und Feeds jetzt neu zu laden. */
  async _check() {
    if (this._busy) return;
    const hass = this._hass;
    const ids = this._sources.map((s) => s.entity).filter((id) => hass.states && hass.states[id]);
    if (!ids.length || typeof hass.callService !== 'function') return;
    this._busy = true;
    this._failed = false;
    this._tried = this._now().getTime();
    this._queue();
    try {
      await hass.callService('homeassistant', 'update_entity', { entity_id: [...new Set(ids)] });
      this._checked = this._now().getTime();
      this._save();
      await sleep(1500);
    } catch (e) {
      this._failed = true;
      console.warn('ha-weekend-card: Abruf fehlgeschlagen', e);
    }
    await this._load();
    this._busy = false;
    this._queue();
  }

  /** Fahrzeiten der gerade gezeigten Ideen nacheinander über Waze holen; nach einem Fehler eine halbe Stunde Pause. */
  async _drives(list) {
    this._want = list;
    const now = this._now().getTime();
    const home = this._home();
    const h = this._hass;
    if (this._config.travel !== 'waze' || this._driving || !home || !h || !h.callWS || now < (this._drivePause || 0)) return;
    if (!(h.services && h.services.waze_travel_time && h.services.waze_travel_time.get_travel_times)) return;
    const next = () => this._want.find((p) => Number.isFinite(p.lat) && !(this._drive[p.name] && this._now().getTime() - this._drive[p.name].t < DRIVE_FOR));
    if (!next()) return;
    this._driving = true;
    await sleep(700); // beim schnellen Blättern nicht jede Seite abfragen
    for (let p = next(); p; p = next()) {
      try {
        const r = await h.callWS({ type: 'call_service', domain: 'waze_travel_time', service: 'get_travel_times', service_data: { origin: `${home.lat},${home.lon}`, destination: `${p.lat},${p.lon}`, region: this._config.region }, return_response: true });
        const min = Math.min(...((r && r.response && r.response.routes) || []).map((x) => Number(x.duration)).filter((x) => x > 0));
        if (!Number.isFinite(min)) throw new Error('keine Strecke');
        this._drive[p.name] = { min: Math.round(min), t: this._now().getTime() };
        this._save();
        this._queue();
        await sleep(1500);
      } catch (e) {
        this._drivePause = this._now().getTime() + HOUR / 2;
        console.warn('ha-weekend-card: Fahrzeit nicht verfügbar', p.name, e);
        break;
      }
    }
    this._driving = false;
  }

  /* ---------- Bedienung ---------- */

  _onClick(ev) {
    const path = ev.composedPath();
    if (path.some((n) => n.id === 'again')) {
      this._check();
      return;
    }
    const turn = path.find((n) => n.dataset && n.dataset.turn !== undefined);
    if (turn) {
      const [day, step] = turn.dataset.turn.split('|');
      this._page = { ...this._page, [day]: ((this._page && this._page[day]) || 0) + Number(step) };
      this._turned = this._now().getTime();
      this._queue();
      return;
    }
    const b = path.find((n) => n.dataset && n.dataset.i !== undefined);
    if (b) this._show(this._items[Number(b.dataset.i)] || null);
    else if (this._open && (path.some((n) => n.id === 'close') || !path.some((n) => n.id === 'sheet'))) this._show(null);
  }

  _show(item) {
    if (!item && !this._open) return;
    this._open = item;
    this._until = this._now().getTime() + CLOSE_AFTER;
    this._queue();
  }

  _tap(item) { return `data-i="${this._items.push(item) - 1}"`; }

  /* ---------- Zeichnen ---------- */

  _raw() {
    const states = (this._hass && this._hass.states) || {};
    const out = [];
    const down = [];
    for (const s of this._sources) {
      const st = states[s.entity];
      if (s.entity.startsWith('calendar.')) {
        if (this._down.has(s.entity)) down.push(s.name || s.entity);
        for (const e of this._byCal[s.entity] || []) out.push({ ...e, kind: s.kind, source: s.name || '' });
      } else {
        const list = st && st.attributes && st.attributes.entries;
        if (!Array.isArray(list) || st.state === 'unavailable') down.push(s.name || s.entity);
        for (const x of list || []) {
          const e = normFeed(x, s);
          if (e) out.push({ ...e, kind: s.kind, source: s.name || '' });
        }
      }
    }
    return { out, down };
  }

  _day(d, now, colH) {
    const PH = (colH - 16) / (H1 - H0);
    const y = (t) => Math.min(H1 - H0, Math.max(0, (t - at(d.day, H0)) / HOUR)) * PH + 8;
    let s = Array.from({ length: H1 - H0 + 1 }, (_, i) => `<div class="g" style="top:${i * PH + 8}px"></div>`).join('');
    const wx = (d.weather && d.weather.hours) || [];
    s += wx.filter((x) => x.hour < H1).map((x) => `<div class="wx" style="top:${(x.hour - H0) * PH + 8}px;height:${PH + 0.5}px;background:var(--${x.wet ? 'rain' : x.sun ? 'accent' : 'cloud'})"></div>`).join('');
    s += wx.filter((x) => [9, 12, 15, 18].includes(x.hour)).map((x) => `<div class="tp" style="top:${(x.hour - H0) * PH + 8}px">${Math.round(x.temp)}°</div>`).join('');
    let box = '';
    if (d.free) {
      const h = Math.floor((d.free.end - d.free.start) / HOUR);
      const name = d.free.whole ? 'Ganzer Tag frei' : `${h} ${h === 1 ? 'Stunde' : 'Stunden'} frei`;
      const inside = d.weather && d.weather.inside;
      const text = d.weather ? `${{ sun: 'sonnig', cloud: 'trocken', rain: 'Regen', snow: 'Schnee' }[d.weather.icon]}, ${inside ? 'besser drinnen' : `bis ${d.weather.max} Grad`}` : `${hm(d.free.start)} bis ${hm(d.free.end)}`;
      box += `<div class="free" style="top:${y(d.free.start) + 3}px;height:${y(d.free.end) - y(d.free.start) - 6}px"><b>${name}</b><span>${text}</span></div>`;
    }
    const min = 26;
    for (const e of lanes(d.own.filter((x) => !x.whole && x.end >= at(d.day, H0) && x.start < at(d.day, H1)))) {
      let top = y(e.start);
      const h = Math.max(min, y(e.end) - top - 2);
      top = Math.min(top, colH - 8 - h);
      const w = 100 / e.lanes;
      const time = e.end - e.start >= 0.5 * HOUR ? `${hm(e.start)} bis ${hm(e.end)}` : hm(e.start);
      const small = h < 42;
      const tight = e.lanes > 1; // nebeneinander ist wenig Platz: Titel zuerst, die Uhrzeit nur als Beginn
      box += `<div class="ev" style="--k:${e.color};--n:${small ? 1 : Math.max(1, Math.min(3, Math.floor((h - (tight && h < 62 ? 8 : 26)) / 19)))};top:${top}px;height:${h}px;left:${e.lane * w}%;width:calc(${w}% - ${e.lane < e.lanes - 1 ? 3 : 0}px)"><b>${esc(small ? `${hm(e.start)} ${e.title}` : e.title)}</b>${small || (tight && h < 62) ? '' : `<span class="cut">${esc([tight ? hm(e.start) : time, e.who].filter(Boolean).join(', '))}</span>`}</div>`;
    }
    s += `<div class="box">${box}</div>`;
    if (dayKey(now) === dayKey(d.day.getTime()) && now > at(d.day, H0) && now < at(d.day, H1)) s += `<div class="now" style="top:${y(now)}px"></div>`;
    return `<div class="col">${s}</div>`;
  }

  _event(e, long) {
    const fit = this._family.length && this._ready ? (e.clash ? `<div class="fit no"><span class="cut">überschneidet: ${esc(e.clash)}</span></div>` : `<div class="fit">${ic('check')}passt in eure freie Zeit</div>`) : '';
    const sub = [e.place, e.age].filter(Boolean).join(', ');
    return `<button class="e" ${this._tap({ type: 'event', e })}><span class="h">${e.best.allDay ? 'Tag' : hm(e.best.start)}</span><span><span class="n">${esc(e.title)}</span>${sub ? `<div class="p cut">${esc(sub)}</div>` : ''}${long && e.slots.length > 1 ? `<div class="p cut">${esc(whenText(e))}</div>` : ''}${fit}</span></button>`;
  }

  _idea(p) {
    const drive = this._drive[p.name];
    const m = drive ? `${drive.min}<small>Min.</small>` : p.km !== null ? `${p.km < 10 ? p.km.toFixed(1).replace('.', ',') : Math.round(p.km)}<small>km</small>` : '';
    const sub = [p.town, p.age ? `ab ${p.age}` : ''].filter(Boolean).join(', ');
    return `<button class="d" ${this._tap({ type: 'place', p })}>${ic(PLACE_ICONS.includes(p.icon) ? p.icon : 'ziel')}<span><span class="n">${esc(p.name)}</span>${sub ? `<div class="p cut">${esc(sub)}</div>` : ''}</span><span class="m">${m}</span></button>`;
  }

  _sheet() {
    const o = this._open;
    if (!o) return '';
    let body = '';
    let foot = '';
    let title = '';
    if (o.type === 'event') {
      title = o.e.title;
      const day = new Date(o.e.best.start).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
      body = `<div class="when">${esc(day)}, ${esc(whenText(o.e))}</div><div class="where">${esc([o.e.place, o.e.age].filter(Boolean).join(', '))}</div>${o.e.text ? `<p>${esc(o.e.text)}</p>` : ''}${o.e.price ? `<p>Eintritt: ${esc(o.e.price)}</p>` : ''}`;
      foot = o.e.source ? `Quelle: ${o.e.source}` : '';
    } else if (o.type === 'place') {
      title = o.p.name;
      const drive = this._drive[o.p.name];
      body = `<div class="when">${esc([o.p.town, drive ? `${drive.min} Minuten Fahrt` : o.p.km !== null ? `${Math.round(o.p.km)} km Luftlinie` : ''].filter(Boolean).join(', '))}</div>${o.p.age ? `<div class="where">ab ${o.p.age} Jahren</div>` : ''}${o.p.note ? `<p>${esc(o.p.note)}</p>` : ''}<p>Öffnungszeiten bitte vorher prüfen, die kennt die Karte nicht.</p>`;
    } else {
      title = `${o.name}: alles auf einen Blick`;
      body = `<div class="l">${o.list.map((e) => this._event(e, true)).join('')}</div>`;
    }
    return `<div class="veil"><div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h2>${esc(title)}</h2>${body}<div class="f"><span>${esc([foot, `Karte ${VERSION}`].filter(Boolean).join(', '))}</span><button class="x" id="close">${ic('close')}Schließen</button></div></div></div>`;
  }

  _foot(days, now) {
    const c = this._config;
    const out = [];
    if (c.shopping) {
      const t = this._todo;
      out.push(['cart', 'Einkaufen', !t ? 'Liste lädt' : t.length ? `${t.length} ${t.length === 1 ? 'Sache' : 'Sachen'} offen` : 'Nichts offen', t ? t.slice(0, 5).join(', ') : '']);
    }
    if (c.fuel) {
      const f = cheapest(this._hass, this._fuelCfg(c));
      out.push(['fuel', 'Tanken', f ? `${f.fuel} für ${f.price.toFixed(2).replace('.', ',')} €` : 'Kein Preis', f ? f.name : 'keine offene Tankstelle gefunden']);
    }
    const s = shops(days, now, this._sundays, c.holidays_west !== false);
    out.push(['shop', 'Geschäfte', s.title, s.text]);
    if (this._wasteCals.length) {
      const w = waste(this._wasteCals.flatMap((id) => this._byCal[id] || []), now);
      const lost = this._wasteCals.every((id) => this._down.has(id));
      out.push(['bin', 'Müll', w ? w.title : !this._ready ? 'Lädt …' : lost ? 'Kein Empfang' : 'Keine Abholung', w ? w.text : !this._ready ? '' : lost ? 'Kalender nicht lesbar' : 'in den nächsten Tagen']);
    }
    return `<section class="foot" style="grid-template-columns:repeat(${out.length},minmax(0,1fr))">${out.map((f) => `<div class="c">${ic(f[0])}<div><h3>${f[1]}</h3><b class="cut">${esc(f[2])}</b><span>${esc(f[3])}</span></div></div>`).join('')}</section>`;
  }

  _render() {
    const c = this._config;
    const d = this._now();
    const now = d.getTime();
    const dark = c.theme === 'dark' || (c.theme === 'auto' && !!(this._hass && this._hass.themes && this._hass.themes.darkMode));
    this.dataset.theme = dark ? 'dark' : 'light';
    this._items = [];
    const week = weekend(now);
    const { out: raw, down } = this._raw();
    const home = this._home();
    const days = week.map((day, i) => {
      const own = familyDay(this._byCal, this._family, c.codes, day);
      const free = this._ready || !this._family.length ? freeTime(own, day, now) : null;
      const weather = weatherDay(this._wx, day) || weatherDaily(this._daily, day);
      const all = eventsOf(raw, day, { now, own, hide: [].concat(c.hide), show: [].concat(c.show), home: c.town || '' });
      return { name: NAMES[i], day, own, free, weather, all, past: at(day, 20) < now };
    });
    let shown = [];
    let used = [];
    for (const x of days) {
      x.pick = pick(x.all, 3, shown);
      shown = shown.concat(x.pick);
      const all = x.past ? [] : ideas(this._places, { day: x.day, weather: x.weather, free: x.free, home, n: PER_PAGE, not: used });
      // Nur die erste Seite zählt als vergeben, sonst würde Blättern am Samstag den Sonntag umsortieren.
      used = used.concat(all.slice(0, PER_PAGE).map((p) => p.name));
      x.key = dayKey(x.day.getTime());
      x.pages = Math.ceil(all.length / PER_PAGE);
      const page = ((((this._page && this._page[x.key]) || 0) % x.pages) + x.pages) % x.pages || 0;
      x.ideas = all.slice(page * PER_PAGE, (page + 1) * PER_PAGE);
    }
    const picked = days.flatMap((x) => x.ideas);

    const says = advice(days[0].past ? null : days[0].weather, days[1].weather);
    // Ohne die eigenen Kalender stimmt auch „freie Zeit“ nicht, deshalb zählen sie hier mit.
    down.push(...this._family.filter((f) => this._down.has(f.entity)).map((f) => f.name || f.entity));
    const line = !this._ready ? 'Kalender werden geladen …' : down.length ? `Kein Empfang: ${[...new Set(down)].join(', ')}` : says || 'Zwei Tage für euch';
    const t = new Date(this._checked || 0);
    const stand = this._busy ? 'Suche Neues …' : this._failed ? 'Abruf fehlgeschlagen' : this._checked ? `Stand ${dayKey(this._checked) === dayKey(now) ? '' : `${t.getDate()}.${t.getMonth() + 1}., `}${two(t.getHours())}:${two(t.getMinutes())}` : 'Aktualisieren';

    const whole = days.some((x) => x.own.some((e) => e.whole));
    const colH = 752 - 30 - (whole ? 104 : 74);
    const PH = (colH - 16) / (H1 - H0);
    const heads = days.map((x) => {
      const off = holiday(x.day, c.holidays_west !== false);
      const w = x.weather;
      const all = x.own.filter((e) => e.whole);
      return `<div class="dh"><div class="r"><div style="min-width:0"><b>${x.name}</b><span class="cut">${off ? 'Feiertag' : x.day.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}</span></div>${w ? `<div class="w"><b>${w.max}°</b><span>${w.text}</span></div>${ic(w.icon).replace('class="i"', `class="i${w.icon === 'sun' ? ' y' : ''}"`)}` : ''}</div>${all.length ? `<div class="all cut" style="--k:${all[0].color}">${esc(all.map((e) => e.title).join(', '))}</div>` : ''}</div>`;
    }).join('');
    const axis = Array.from({ length: (H1 - H0) / 2 + 1 }, (_, i) => `<i style="top:${i * 2 * PH + 8}px">${H0 + i * 2}</i>`).join('');

    const los = this._sources.length
      ? days.map((x) => `<div class="grp"><div class="gh"><b>${x.name}</b>${x.all.length > x.pick.length ? `<button class="more" ${this._tap({ type: 'list', name: x.name, list: x.all })}>${x.all.length - x.pick.length} weitere</button>` : ''}</div>${x.pick.length ? x.pick.map((e) => this._event(e)).join('') : `<div class="empty">${!this._ready ? 'Lädt …' : x.past ? 'Schon vorbei.' : 'Nichts gefunden.'}</div>`}</div>`).join('')
      : '<div class="empty">Noch keine Quellen eingetragen (events).</div>';
    const wohin = this._places.length
      ? days.map((x) => `<div class="grp"><div class="gh"><b>${x.name}${x.weather && !x.past ? (x.weather.inside ? ' drinnen' : ' raus') : ''}</b>${x.pages > 1 ? `<span class="turn"><button data-turn="${x.key}|-1" aria-label="Vorige Ideen für ${x.name}">${ic('back')}</button><button data-turn="${x.key}|1" aria-label="Weitere Ideen für ${x.name}">${ic('next')}</button></span>` : ''}</div>${x.ideas.length ? x.ideas.map((p) => this._idea(p)).join('') : `<div class="empty">${x.past ? 'Schon vorbei.' : 'Kein passendes Ziel.'}</div>`}</div>`).join('')
      : '<div class="empty">Noch keine Ausflugsziele eingetragen (places).</div>';
    const timed = picked.length && picked.every((p) => this._drive[p.name]);

    const html = `
<header class="c head"><div class="ico">${ic('cal')}</div><div class="t"><b>${esc(c.title)}</b><span class="cut">${esc(line)}</span></div>
${this._sources.length ? `<button class="again${this._busy ? ' on' : ''}" id="again" title="Jetzt nach neuen Veranstaltungen suchen">${ic('again')}<span>${stand}</span></button>` : ''}
<div class="clock"><b>${two(d.getHours())}:${two(d.getMinutes())}</b><span>${esc(d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }))}</span></div></header>
<section class="c days${whole ? ' whole' : ''}" style="display:grid"><div></div>${heads}<div class="axis">${axis}</div>${days.map((x) => this._day(x, now, colH)).join('')}</section>
<section class="c"><h3 style="margin-bottom:12px">Was ist los</h3>${los}</section>
<section class="c"><h3 style="margin-bottom:12px">Ideen zum Wetter<em>${timed ? 'Fahrzeit' : ''}</em></h3>${wohin}</section>
${this._foot(week, now)}${this._sheet()}`;
    if (this._ready && this._wxTried) this._drives(picked);
    if (html === this._html) return;
    this._html = html;
    this._stage.innerHTML = html;
    this._fit();
    if (this._open && this._focused !== this._open) this._root.getElementById('close').focus({ preventScroll: true });
    this._focused = this._open;
  }

  static getStubConfig(hass) {
    const ids = Object.keys((hass && hass.states) || {}).filter((id) => id.startsWith('calendar.'));
    return { theme: 'auto', family: ids.slice(0, 1), events: [], places: [] };
  }
}

if (!customElements.get('ha-weekend-card')) {
  customElements.define('ha-weekend-card', HaWeekendCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'ha-weekend-card',
    name: 'ha-weekend-card',
    description: 'Das Wochenende auf einen Blick: Termine und freie Zeit, Veranstaltungen für Familien, Ausflugsideen passend zum Wetter.',
  });
  console.info(`%c ha-weekend-card ${VERSION} `, 'background:#1E9E7A;color:#fff;border-radius:3px');
}

})();
