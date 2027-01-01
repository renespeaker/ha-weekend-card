// Reine Logik ohne DOM: Wochenende, Wetter, freie Zeit, Veranstaltungen, Ausflugsideen.

export const HOUR = 3600000;
export const two = (n) => String(n).padStart(2, '0');
export const hm = (t) => { const d = new Date(t); return `${d.getHours()}:${two(d.getMinutes())}`; };
export const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
export const at = (day, hours) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(hours), Math.round((hours % 1) * 60)).getTime();
const shift = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Samstag und Sonntag, um die es gerade geht: am Wochenende das laufende, sonst das nächste. */
export function weekend(now) {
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
export function holiday(day, west = true) {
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
export function normEvent(x) {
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
export function familyDay(byCal, cals, codes, day) {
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
export function lanes(events) {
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
export function freeTime(events, day, now) {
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
export function weatherDay(hourly, day) {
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
export function weatherDaily(list, day) {
  const f = (list || []).find((x) => dayKey(Date.parse(x.datetime)) === dayKey(day.getTime()));
  if (!f) return null;
  const c = String(f.condition || '');
  const snow = c === 'snowy';
  const wet = /rain|pour|lightning|hail/.test(c);
  const max = Math.round(f.temperature);
  return { hours: [], max, text: snow ? 'Schnee' : wet ? 'Regen' : 'trocken', inside: wet || max < 3 && !snow, snow, icon: snow ? 'snow' : wet ? 'rain' : /sunny|partly/.test(c) ? 'sun' : 'cloud' };
}

/** Satz im Kopf: „Samstag raus, Sonntag drinnen“. */
export function advice(a, b) {
  if (!a && !b) return '';
  const w = (x) => (x.inside ? 'drinnen' : 'raus');
  if (a && b) return w(a) === w(b) ? `Beide Tage ${a.inside ? 'eher drinnen' : 'raus'}` : `Samstag ${w(a)}, Sonntag ${w(b)}`;
  return a ? `Samstag ${w(a)}` : `Sonntag ${w(b)}`;
}

/* ---------- Veranstaltungen ---------- */

// Kurse, Beratung, Angebote nur für Erwachsene: kein Ausflug fürs Wochenende.
const NOT_FUN = /\bkurse?\b|\w*kurs\b|training|workout|lernförderung|nachhilfe|selbstverteidigung|gesprächs(abend|kreis)|selbsthilfe|beratung|sprechtag|sprechstunde|informations(abend|tag|veranstaltung)|infoabend|elternabend|studien|berufskolleg|berufsorient|mütter-väter|eltern-kind-café|stillcafé|trauer|abgesagt|entfällt|ausgebucht|schallplatten|briefmarken|ü\s?\d\d\b/i;

// Sammelkalender tragen ohne bekanntes Ende einfach eine Stunde ein; im Text steht dann nur der Beginn.
const NO_END = /Termin:[^\n]*,\s*\d{1,2}:\d{2}\s*(?:\n|$)/;

const plain = (s) => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&#8211;|&ndash;/g, '–').replace(/&#8222;|&#8220;|&#8221;|&quot;/g, '"').replace(/&#038;|&amp;/g, '&').replace(/&#8217;|&#039;/g, '’').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

/** „(5+)“, „ab 4 Jahren“, „für Kinder von 3 bis 6 Jahren“ → „ab 5 Jahren“ */
export function ageOf(text) {
  const m = String(text).match(/\((\d{1,2})\s*\+\)|\bab\s+(\d{1,2})\s*(?:J\.|Jahren?)|von\s+(\d{1,2})\s*(?:bis|-|–)\s*\d{1,2}\s*Jahren/i);
  const n = m && Number(m[1] || m[2] || m[3]);
  return n ? `ab ${n} Jahren` : '';
}

/** „Junges Theater, Hauptstr. 5, 12345 Musterstadt“ → „Junges Theater, Musterstadt“ */
export function placeOf(location, home = '') {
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
export function textOf(description) {
  const s = String(description || '');
  const m = s.match(/BESCHREIBUNG\s*\n([\s\S]*?)(?:\n\s*\n[A-ZÄÖÜ &]{5,}\n|$)/);
  const t = m ? m[1] : /^TERMIN & ORT/.test(s) ? '' : s;
  return plain(t.replace(/^\s*•\s*/gm, ' ').replace(/https?:\/\/\S+/g, ''));
}
const priceOf = (d) => { const m = String(d || '').match(/Eintritt:\s*([^\n]+)/); return m && !/unbekannt/i.test(m[1]) ? plain(m[1]) : ''; };

/** Eintrag des Feedparser-Sensors in dieselbe Form bringen wie einen Kalendertermin. */
export function normFeed(e, src = {}) {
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
export function sameTitle(a, b) {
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
 * raw: [{ …Termin, kind: 'kinder'|'markt', source, only?: [Wörter], until?: Stunde, first?: bevorzugt, last?: nachrangig, wholeDay?: auch ganztägige }]
 */
export function eventsOf(raw, day, { now = 0, own = [], hide = [], show = [], home = '', until = 19 } = {}) {
  const from = at(day, 0), to = at(shift(day, 1), 0);
  const out = [];
  for (const e of raw) {
    if (!e || !e.title || e.start >= to || (e.end > e.start ? e.end <= from : e.start < from)) continue;
    if (e.only && !has(e.title, e.only)) continue;
    const market = e.kind === 'markt';
    const long = e.end - e.start;
    // Dauerausstellungen tragen oft nur ein Datum; gezielt ausgewählte Feste dürfen das auch.
    if (e.allDay && (!(market || e.only || e.wholeDay) || long > (e.only ? 6 : 4) * 24 * HOUR)) continue;
    if (!e.allDay && (long > 14 * HOUR || e.start < from)) continue;
    if (has(e.title, hide) || (NOT_FUN.test(e.title) && !has(e.title, show))) continue;
    if (!e.allDay && e.start >= at(day, e.until || until)) continue;
    const known = e.end > e.start && !(long === HOUR && NO_END.test(e.description));
    const stop = e.allDay ? to : known ? e.end : e.start + 1.5 * HOUR;
    if (stop <= now || (!market && !e.allDay && e.start < now - HOUR / 2)) continue;
    const slot = { start: e.start, end: stop, known, allDay: e.allDay };
    const twin = out.find((o) => sameTitle(o.title, e.title));
    if (twin) {
      const s = twin.slots.find((x) => x.start === slot.start);
      if (!s) twin.slots.push(slot);
      else if (!s.known && slot.known) Object.assign(s, slot);
      for (const k of ['place', 'text', 'price', 'age']) if (!twin[k]) twin[k] = info(e, home)[k];
      if (e.first) twin.first = true;
      if (!e.last) twin.last = false;
      continue;
    }
    out.push({ title: plain(e.title).replace(/\s*\(\d{1,2}\s*\+\)/, ''), kind: e.kind, source: e.source, first: !!e.first, last: !!e.last, slots: [slot], ...info(e, home) });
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

/** Die besten `n` je Tag, Quellen mit `first` zuerst, höchstens ein Markt, solange genug anderes da ist; am zweiten Tag lieber etwas Neues. */
export function pick(list, n, before = []) {
  const score = (e) => (e.clash ? 0 : 4) + (before.some((b) => sameTitle(b.title, e.title)) ? 0 : 2) + (e.age ? 1 : 0) + (e.kind === 'markt' || e.best.allDay ? 0 : 0.5) + (e.first ? 1.5 : 0) - (e.last ? 1 : 0);
  const sorted = list.map((e, i) => ({ e, i, s: score(e) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.e);
  const market = sorted.filter((e) => e.kind === 'markt');
  const kids = sorted.filter((e) => e.kind !== 'markt');
  const keep = market.length && n > 1 ? 1 : 0;
  const out = kids.slice(0, n - keep);
  out.push(...market.slice(0, n - out.length));
  return out.sort((a, b) => a.best.start - b.best.start);
}

/** „11:00 und 15:00“ für die Einzelansicht, „bis 20:00“ für Märkte. */
export function whenText(e) {
  if (e.best.allDay) return 'ganztägig';
  if (e.slots.length > 1) { const t = e.slots.map((s) => hm(s.start)); return `${t.slice(0, -1).join(', ')} und ${t[t.length - 1]} Uhr`; }
  return e.best.known ? `${hm(e.best.start)} bis ${hm(e.best.end)} Uhr` : `${hm(e.best.start)} Uhr`;
}

/* ---------- Ausflugsideen ---------- */

export function distanceKm(a, b) {
  if (!a || !b || ![a.lat, a.lon, b.lat, b.lon].every(Number.isFinite)) return null;
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const WO = { drinnen: 'in', 'draußen': 'out', draussen: 'out', beides: 'both' };

/** Verlauf einer Tour aus der Kurzschreibweise von Google (Encoded Polyline, 5 Stellen) als [[lon, lat], …]. */
export function readTrack(text) {
  const out = [];
  let i = 0, lat = 0, lon = 0;
  const next = () => {
    let v = 0, shiftBy = 0, b;
    do {
      b = text.charCodeAt(i) - 63;
      i += 1;
      if (!(b >= 0 && b < 64)) return NaN;
      v |= (b & 31) << shiftBy;
      shiftBy += 5;
    } while (b >= 32);
    return v & 1 ? ~(v >> 1) : v >> 1;
  };
  while (i < text.length) {
    lat += next();
    lon += next();
    out.push([lon / 1e5, lat / 1e5]);
  }
  return out.length > 1 && out.every(([x, y]) => Math.abs(x) <= 180 && Math.abs(y) <= 90) ? out : null;
}

/** Dauer in Worten für ein Tempo in km/h, bewusst grob. */
export function pace(km, speed) {
  const min = (km / speed) * 60;
  if (min < 55) return `etwa ${Math.max(5, Math.round(min / 5) * 5)} Minuten`;
  const half = Math.round(min / 30);
  return half === 2 ? 'etwa 1 Stunde' : `etwa ${Math.floor(half / 2)}${half % 2 ? '½' : ''} Stunden`;
}

/** Was die große Karte zu einem Ziel zeigen kann: die Runde zu Fuß, die Fahrt mit dem Auto, die Radstrecke. */
export const modes = (p, { home, bike }) => [p.track && 'walk', home && 'car', home && bike && p.km !== null && p.km <= bike && 'bike'].filter(Boolean);

/** Ausflugsziele aus der Konfiguration prüfen. `at` = [Breite, Länge], `season` = "3-11" (Monate). */
export function readPlaces(list) {
  return (Array.isArray(list) ? list : []).map((p, i) => {
    if (!p || !p.name) throw new Error(`ha-weekend-card: places, Eintrag ${i + 1}: "name" fehlt`);
    const where = WO[String(p.where || 'beides').toLowerCase()];
    if (!where) throw new Error(`ha-weekend-card: places, „${p.name}“: "where" ist drinnen, draußen oder beides`);
    const track = p.track ? readTrack(String(p.track)) : null;
    if (p.track && !track) throw new Error(`ha-weekend-card: places, „${p.name}“: "track" ist kein gültiger Verlauf (Encoded Polyline)`);
    const c = Array.isArray(p.at) ? p.at.map(Number) : !p.at && track ? [track[0][1], track[0][0]] : String(p.at || '').split(',').map(Number);
    const point = ([lon, lat]) => ({ lat, lon });
    const length = !track ? 0 : Number(p.length) > 0 ? Number(p.length) : track.slice(1).reduce((n, q, k) => n + distanceKm(point(track[k]), point(q)), 0);
    const s = String(p.season || '').match(/^(\d{1,2})\s*-\s*(\d{1,2})$/);
    if (p.season && !s) throw new Error(`ha-weekend-card: places, „${p.name}“: "season" als Monate schreiben, z. B. "3-11"`);
    return { name: String(p.name), town: String(p.town || ''), lat: c.length === 2 ? c[0] : NaN, lon: c.length === 2 ? c[1] : NaN, where, icon: p.icon || '', age: Number(p.age) || 0, note: String(p.note || ''), track, length, round: !!track && distanceKm(point(track[0]), point(track[track.length - 1])) < 0.15, heights: Array.isArray(p.heights) && p.heights.length === 2 ? p.heights.map(Number) : null, season: s ? [Number(s[1]), Number(s[2])] : null };
  });
}

const inSeason = (p, m) => !p.season || (p.season[0] <= p.season[1] ? m >= p.season[0] && m <= p.season[1] : m >= p.season[0] || m <= p.season[1]);

/** Stabile Zufallszahl 0–1 je Text: dieselbe Auswahl das ganze Wochenende, nächste Woche eine andere. */
export function rnd(text) {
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
export function ideas(places, { day, weather, free, home, n = 3, not = [] }) {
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

/* ---------- Tagesvorschlag ---------- */

/** Fahrzeit in Minuten: gemessen, sonst aus der Luftlinie geschätzt; null, wenn beides fehlt. */
export function driveOf(p, drive = {}) {
  const d = p && drive[p.name];
  if (d) return { min: d.min, about: false };
  return p && Number.isFinite(p.km) ? { min: Math.round(4 + p.km * 1.7), about: true } : null;
}

const ROAD = /^([AB])\s?(\d+)/;

/** Antwort von Waze kurz gefasst: schnellste Strecke mit Kilometern und großen Straßen, dazu eine andere zur Wahl. */
export function readRoutes(routes) {
  const list = (Array.isArray(routes) ? routes : []).map((r) => {
    const roads = [...new Set([].concat(r.street_names || []).map((x) => ROAD.exec(String(x))).filter(Boolean).map((m) => `${m[1]} ${m[2]}`))];
    const via = roads.length ? roads.slice(0, 3) : [String(r.name || '').trim()].filter(Boolean);
    return { min: Math.round(Number(r.duration)), km: Number(r.distance) > 0 ? Number(r.distance) : null, via: via.join(', ') };
  }).filter((r) => r.min > 0).sort((a, b) => a.min - b.min);
  if (!list.length) return null;
  const other = list.find((r) => r.via && r.via !== list[0].via);
  return { ...list[0], ...(other ? { other } : {}) };
}

/** Das Ausflugsziel, an dem eine Veranstaltung stattfindet, falls es in der eigenen Liste steht. */
export const venue = (e, places) => (e.place && places.find((p) => sameTitle(p.name, e.place))) || null;

/** Minuten Fahrt, wenn es zwischen den eigenen Terminen und der Veranstaltung zu knapp wird, sonst 0. */
export function tight(e, own, min, now = 0) {
  const s = e.best;
  if (!min || s.clash || s.allDay || e.kind === 'markt') return 0;
  const way = min * 60000;
  if (s.start > now && s.start - now < way) return min;
  return own.some((x) => !x.whole && ((x.end <= s.start && s.start - x.end < way) || (s.known && x.start >= s.end && x.start - s.end < way))) ? min : 0;
}

const HALF = HOUR / 2;
const FIVE = 300000;
const LUNCH = 1.25 * HOUR; // Essen und Weg zwischen zwei Zielen
const GUESS = 20; // Minuten Fahrt, wenn der Ort einer Veranstaltung nicht bekannt ist

/**
 * Vorschläge für die freie Zeit eines Tages, der beste zuerst. Ein Vorschlag hat ein oder (am ganzen freien Tag)
 * zwei Ziele: { kind, name, sub, start, end, known, leave, min, about, item }.
 */
export function plans({ day, free, weather, events = [], places = [], venues = places, drive = {}, not = [], max = 12 }) {
  if (!free) return [];
  const long = free.end - free.start >= 8.5 * HOUR;
  const open = Math.max(free.start, at(day, 9));
  const shut = Math.min(free.end, at(day, 18.5));
  const wet = (a, b) => ((weather && weather.hours) || []).filter((h) => h.wet && at(day, h.hour) < b && at(day, h.hour + 1) > a).length;

  const event = (e) => {
    const d = driveOf(venue(e, venues), drive);
    const way = (d ? d.min : GUESS) * 60000;
    const s = e.best;
    if (s.clash || s.allDay || e.kind === 'markt' || s.start - way < free.start || s.end + way > free.end + HALF || s.end - s.start > 5 * HOUR) return null;
    return { kind: 'event', name: e.title, sub: e.place, start: s.start, end: s.end, known: s.known, way, item: e, ...(d ? { ...d, leave: Math.floor((s.start - way) / FIVE) * FIVE } : { leave: null, min: 0, about: true }) };
  };
  // Ein Ziel zwischen a und b unterbringen; draußen möglichst in den trockenen Stunden.
  const place = (p, a, b, want) => {
    const d = driveOf(p, drive);
    const way = (d ? d.min : GUESS) * 60000;
    const first = Math.ceil(Math.max(a + way, at(day, 10)) / HALF) * HALF;
    const last = Math.min(b, shut - way, at(day, 18));
    const size = Math.min(want, last - first);
    if (size < 1.25 * HOUR) return null;
    let best = first;
    if (p.where !== 'in') for (let t = first; t + size <= last; t += HALF) if (wet(t, t + size) < wet(best, best + size)) best = t;
    return { kind: 'place', name: p.name, sub: [p.town, p.track ? 'Wandern' : { in: 'drinnen', out: 'draußen' }[p.where]].filter(Boolean).join(', '), start: best, end: Math.floor((best + size) / (HALF / 2)) * (HALF / 2), known: true, way, item: p, ...(d ? { ...d, leave: Math.floor((best - way) / FIVE) * FIVE } : { leave: null, min: 0, about: true }) };
  };

  const ev = events.filter((e) => !not.some((n) => sameTitle(n, e.title))).map(event).filter(Boolean);
  const pl = places.filter((p) => !not.includes(p.name));
  const out = [];
  const add = (list) => { const l = list.filter(Boolean); if (l.length && !out.some((o) => o.map((x) => x.name).join() === l.map((x) => x.name).join())) out.push(l); };
  for (let i = 0; i < Math.max(ev.length, pl.length) && out.length < max; i += 1) {
    if (!long) {
      if (ev[i]) add([ev[i]]);
      if (pl[i]) add([place(pl[i], open, shut, 2 * HOUR)]);
      continue;
    }
    const e = ev.length ? ev[i % ev.length] : null;
    const p = pl.length ? pl[i % pl.length] : null;
    if (!e) { add([p && place(p, open, shut, 3 * HOUR)]); continue; }
    if (!p || venue(e.item, [p])) { add([e]); continue; }
    const before = place(p, open, e.start - LUNCH, 2.5 * HOUR);
    const after = before ? null : place(p, e.end + LUNCH - (driveOf(p, drive) || { min: GUESS }).min * 60000, shut, 2 * HOUR);
    add(before ? [before, e] : [e, after]);
  }
  return out;
}

/* ---------- Kleine Karte ---------- */

const mercator = (lat, lon) => { const r = (lat * Math.PI) / 180; return [(lon + 180) / 360, (1 - Math.asinh(Math.tan(r)) / Math.PI) / 2]; };

/** Ausschnitt um alle Punkte und die Strecke `line` ([[lon, lat], …]): Kacheln, Pins und Linie in Pixeln, Pins liegen mindestens `gap` auseinander. */
export function mapView(points, w, h, { pad = 26, gap = 25, zoomMax = 13, line = [] } = {}) {
  const at = points.map((p) => mercator(p.lat, p.lon));
  const path = line.map(([lon, lat]) => mercator(lat, lon));
  const m = at.concat(path);
  const [x0, x1] = [Math.min(...m.map((p) => p[0])), Math.max(...m.map((p) => p[0]))];
  const [y0, y1] = [Math.min(...m.map((p) => p[1])), Math.max(...m.map((p) => p[1]))];
  const size = Math.min((w - 2 * pad) / Math.max(x1 - x0, 1e-9), (h - 2 * pad) / Math.max(y1 - y0, 1e-9), 256 * 2 ** zoomMax);
  const z = Math.min(18, Math.max(0, Math.round(Math.log2(size / 256) + 0.2)));
  const t = size / 2 ** z;
  const left = ((x0 + x1) / 2) * size - w / 2;
  const top = ((y0 + y1) / 2) * size - h / 2;
  const tiles = [];
  const n = 2 ** z;
  for (let x = Math.floor(left / t); x * t < left + w; x += 1) for (let y = Math.floor(top / t); y * t < top + h; y += 1) if (y >= 0 && y < n) tiles.push({ z, x: ((x % n) + n) % n, y, left: x * t - left, top: y * t - top, size: t });
  const xy = (p) => ({ x: p[0] * size - left, y: p[1] * size - top });
  const edge = gap / 2 + 2.5;
  const pins = at.map(xy);
  for (let round = 0; round < 40; round += 1) {
    let moved = false;
    for (let i = 0; i < pins.length; i += 1) for (let j = i + 1; j < pins.length; j += 1) {
      const a = pins[i], b = pins[j];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d >= gap - 0.5) continue;
      const [ux, uy] = d > 0.01 ? [(b.x - a.x) / d, (b.y - a.y) / d] : [1, 0];
      const by = (gap - d) / 2;
      a.x -= ux * by; a.y -= uy * by; b.x += ux * by; b.y += uy * by;
      moved = true;
    }
    for (const q of pins) { q.x = Math.min(w - edge, Math.max(edge, q.x)); q.y = Math.min(h - edge, Math.max(edge, q.y)); }
    if (!moved) break;
  }
  return { tiles, pins, line: (path.length ? path : at).map(xy) };
}

/* ---------- Parken ---------- */

/** `parking` aus der Konfiguration prüfen und aufräumen. */
export function readParking(c) {
  const fail = (t) => { throw new Error(`ha-weekend-card: parking, ${t}`); };
  if (!c) return { garages: [], ride: [], nearby: false };
  if (c === true || typeof c !== 'object' || Array.isArray(c)) fail('erwartet werden "garages", "ride" oder "nearby"');
  const spot = (x, i, kind) => {
    if (!x || !x.name) fail(`${kind}, Eintrag ${i + 1}: "name" fehlt`);
    const at = (Array.isArray(x.at) ? x.at : String(x.at || '').split(',')).map(Number);
    if (at.length !== 2 || !at.every(Number.isFinite)) fail(`„${x.name}“: "at" ist Breite und Länge, z. B. [50.7, 7.1]`);
    return { name: String(x.name), short: String(x.short || x.name), text: String(x.text || ''), lat: at[0], lon: at[1], spaces: Number(x.spaces) || 0 };
  };
  const garages = [].concat(c.garages || []).map((x, i) => {
    const g = spot(x, i, 'garages');
    if (!/^sensor\./.test(x.entity || '')) fail(`„${g.name}“: "entity" ist der Sensor mit den freien Plätzen (sensor.…)`);
    return { ...g, entity: x.entity };
  });
  const ride = [].concat(c.ride || []).map((x, i) => ({ ...spot(x, i, 'ride'), label: String(x.label || ''), price: String(x.price || ''), walk: !!x.walk }));
  return { garages, ride, nearby: c.nearby === true };
}

/** Freie Plätze je Parkhaus, die meisten zuerst; ohne Zahl ans Ende. */
export function garageList(garages, states) {
  return garages.map((g) => {
    const raw = states && states[g.entity] && states[g.entity].state;
    const free = /^\d+(\.0+)?$/.test(String(raw)) ? Number(raw) : null;
    const share = free !== null && g.spaces ? free / g.spaces : 1;
    return { ...g, free, share: Math.min(1, share), level: free === null ? '' : free < 20 || share < 0.05 ? 'bad' : share < 0.2 ? 'warn' : 'ok' };
  }).sort((a, b) => (b.free === null ? -1 : b.free) - (a.free === null ? -1 : a.free));
}

const NO_ACCESS = ['private', 'no', 'permit', 'residents', 'employees', 'delivery', 'military'];
const ROADSIDE = ['lane', 'on_kerb', 'half_on_kerb', 'shoulder'];

/** Abfrage an OpenStreetMap (Overpass): Parkplätze rund um ein Ziel. */
export const parkingQuery = (p, radius = 800) => `[out:json][timeout:20];nwr[amenity=parking](around:${radius},${p.lat.toFixed(4)},${p.lon.toFixed(4)});out center 250;`;

/**
 * Den besten Parkplatz zum Ziel wählen: nah, möglichst kostenlos, öffentlich. Ist ein anderer deutlich näher,
 * steht er als `near` dabei.
 */
export function bestParking(elements, place) {
  const list = (Array.isArray(elements) ? elements : []).map((e) => {
    const t = e.tags || {};
    const c = e.center || e;
    const spaces = Number(t.capacity) || 0;
    if (!Number.isFinite(c.lat) || !Number.isFinite(c.lon) || NO_ACCESS.includes(t.access) || ROADSIDE.includes(t.parking) || (spaces && spaces < 5)) return null;
    const fee = t['fee:conditional'] ? 'part' : t.fee === 'no' ? 'no' : t.fee === 'yes' ? 'yes' : t.fee ? 'part' : '';
    const m = Math.round(distanceKm(place, c) * 1000);
    return { name: String(t.name || ''), lat: c.lat, lon: c.lon, m, fee, spaces, guests: t.access === 'customers', limit: !!t.maxstay && !/^(no|none|unlimited)$/.test(t.maxstay), score: m + { no: 0, '': 150, part: 250, yes: 400 }[fee] + (t.access === 'customers' ? 50 : 0) };
  }).filter(Boolean).sort((a, b) => a.score - b.score);
  if (!list.length) return null;
  const near = list.reduce((a, b) => (b.m < a.m ? b : a));
  return { ...list[0], near: near !== list[0] && list[0].m - near.m >= 100 ? near : null };
}

/** „etwa 250 m entfernt, kostenlos, 80 Plätze“ */
export function parkingText(p) {
  const m = p.m < 50 ? 'direkt am Ziel' : `etwa ${p.m < 1000 ? `${Math.round(p.m / 50) * 50} m` : `${(p.m / 1000).toFixed(1).replace('.', ',')} km`} entfernt`;
  return [m, { no: 'kostenlos', yes: 'kostenpflichtig', part: 'zeitweise kostenpflichtig', '': 'Gebühr unbekannt' }[p.fee], p.spaces ? `${p.spaces} Plätze` : '', p.guests ? 'nur für Gäste' : '', p.limit ? 'Parkdauer begrenzt' : ''].filter(Boolean).join(', ');
}

/* ---------- Praktisches ---------- */

const WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

/** Sind die Geschäfte offen? sundays: [{ date, place, hours, tentative }] */
export function shops(days, now, sundays = [], west = true) {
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
export function waste(events, now) {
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
export function cheapest(hass, cfg = {}) {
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
