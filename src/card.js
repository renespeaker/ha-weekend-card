import {
  HOUR,
  two,
  hm,
  dayKey,
  at,
  weekend,
  holiday,
  normEvent,
  familyDay,
  lanes,
  freeTime,
  weatherDay,
  weatherDaily,
  advice,
  normFeed,
  eventsOf,
  pick,
  whenText,
  readPlaces,
  ideas,
  driveOf,
  venue,
  distanceKm,
  tight,
  plans,
  mapView,
  readRoutes,
  modes,
  pace,
  shops,
  waste,
  cheapest,
  readParking,
  garageList,
  parkingQuery,
  bestParking,
  parkingText,
} from './logic.js';

const VERSION = '0.7.0';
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
const MAP_W = 260;
const MAP_H = 296;
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ROUTER = 'https://routing.openstreetmap.de/routed-car/route/v1/driving'; // Streckendienst des FOSSGIS e.V.
const BIKE = 'https://routing.openstreetmap.de/routed-bike/route/v1/driving';
const OVERPASS = 'https://overpass-api.de/api/interpreter'; // OpenStreetMap-Abfragen, ebenfalls FOSSGIS
const PARKING_FOR = 60 * 24 * HOUR; // Parkplätze ändern sich selten, so lange merkt die Karte sie sich
const WALK_SPEED = 3, BIKE_SPEED = 10; // km/h mit Kindern
const MODES = { walk: 'Runde', car: 'Auto', bike: 'Fahrrad' };
const num = (x) => (x < 10 ? x.toFixed(1).replace('.', ',') : String(Math.round(x)));
const BIG_W = 800, BIG_H = 896;
const CREATE_EVENT = 1; // CalendarEntityFeature in Home Assistant
const KEEP = 15 * 60000; // so lange zeigt die Karte Eingeplantes selbst, falls der Kalender nachhängt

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
  big: '<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  tiere: '<path d="M12 21c-2.500 0-3.500-2-3.500-4.500S9.500 12 12 12s3.500 2 3.500 4.500S14.500 21 12 21zM10 12C7 11 5 8 5.500 3.500M14 12c3-1 5-4 4.500-8.500M6 8 3 6.500M18 8l3-1.500"/>',
  spielplatz: '<path d="M4 21V8l5-4v17M9 7h5l6 13M4 12h5M4 16h5"/>',
  natur: '<path d="M2 20 9 7l4.500 8 2.500-4 6 9z"/>',
  schwimmen: '<path d="M3 17c1.500-1.300 3-1.300 4.500 0s3 1.300 4.500 0 3-1.300 4.500 0 3 1.300 4.500 0M3 21c1.500-1.300 3-1.300 4.500 0s3 1.300 4.500 0 3-1.300 4.500 0 3 1.300 4.500 0M6 13l5-4-3-3 5-2"/><circle cx="17" cy="10" r="2"/>',
  museum: '<path d="M3 9.500 12 4l9 5.500zM5 9.500V18M10 9.500V18M14 9.500V18M19 9.500V18M3 21h18M4 18h16"/>',
  burg: '<path d="M4 21V6h3v2h3V6h4v2h3V6h3v15zM10 21v-5a2 2 0 0 1 4 0v5M4 11h16"/>',
  toben: '<circle cx="12" cy="12" r="8.500"/><path d="M4 9.500c5 2 11 2 16 0M9.500 4c2 5 2 11 0 16"/>',
  bauernhof: '<path d="M3 21V10l9-6 9 6v11zM8 21v-7h8v7M8 14l8 7M16 14l-8 7"/>',
  park: '<path d="M12 21v-7M12 14c-4 0-6-2-6-5 0-3.500 3-6 6-6s6 2.500 6 6c0 3-2 5-6 5zM5 21h14"/>',
  wandern: '<circle cx="13" cy="4" r="1.800"/><path d="M12.500 8 9 11v4M12.500 8l1 5 3 3v5M12.500 8l3 3h3M11.500 14.500 8 21M19 9v12"/>',
  ziel: '<path d="M12 21s7-6.500 7-11.500A7 7 0 0 0 5 9.500C5 14.500 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>',
  cart: '<path d="M3 4h2.500l2.300 11h10.400L20.500 8H6.300"/><circle cx="9" cy="19" r="1.500"/><circle cx="17" cy="19" r="1.500"/>',
  fuel: '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M7 7h4v4H7zM14 12h2a1.500 1.500 0 0 1 1.500 1.500V17a1.700 1.700 0 0 0 3.500 0V9l-3-3"/>',
  shop: '<path d="M4 10v10h16V10M3 10l2-6h14l2 6zM9.500 20v-6h5v6"/>',
  park_p: '<rect x="3.500" y="3.500" width="17" height="17" rx="4"/><path d="M9.500 17V7.500h3.700a2.900 2.900 0 0 1 0 5.800H9.500"/>',
  bin: '<path d="M5 7h14M9 7V4h6v3M6.500 7l1 14h9l1-14M10.500 11v6M13.500 11v6"/>',
};
const PLACE_ICONS = ['tiere', 'spielplatz', 'natur', 'schwimmen', 'museum', 'burg', 'toben', 'bauernhof', 'park', 'wandern'];
const ic = (name) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[name] || P.ziel}</svg>`;
const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NAMES = ['Samstag', 'Sonntag'];

const STYLE = `
:host{display:block;position:relative;overflow:hidden;box-sizing:border-box;font-family:Inter,Roboto,system-ui,sans-serif;background:var(--bg);
  --bg:#F2F4F6;--card:#FFF;--inner:#EEF1F4;--line:#D9DFE5;--text:#16202A;--muted:#55626E;--border:#B5C0CA;--accent:#F2B544;--good:#13795C;--rain:#3D8FE6;--cloud:#C3CCD4;--soft:#46525D;--ok:#1E9E7A;--warn:#C98A00;--bad:#D64545}
:host([data-theme="dark"]){--bg:#0F1418;--card:#182028;--inner:#1F2933;--line:#26313B;--text:#E8EEF2;--muted:#9AA8B4;--border:#33414D;--good:#5FD4B1;--rain:#6CB6FF;--cloud:#4A5966;--soft:#B4C0CA;--ok:#5FD4B1;--warn:#F2B544;--bad:#FF6B6B}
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
.plan{align-items:stretch;justify-content:flex-start;text-align:left;padding:8px 12px 10px;gap:0;cursor:pointer}
.plan>small{font-size:13px;font-weight:600;color:var(--muted);flex:none}
.plan .st{margin-top:10px}.plan .st+.st{border-top:1px solid var(--line);margin-top:14px;padding-top:12px}
.plan b{font-size:16px;line-height:1.25;font-weight:600;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:break-word;hyphens:auto}
.plan span{font-size:13px;max-width:none;display:block}.plan .go{font-size:13px;font-weight:600;margin-top:3px}
.plan .bt{margin-top:auto;display:grid;gap:8px;flex:none}
.plan.s{padding:5px 12px;justify-content:center}.plan.s .st{margin-top:0}.plan.s b{-webkit-line-clamp:1}.plan.m .st{margin-top:4px}
.btn{height:44px;border:1px solid var(--border);border-radius:10px;font-size:15px;font-weight:600;text-align:center;padding:0 8px}
.btn.on{background:var(--text);border-color:var(--text);color:var(--card);font-weight:700}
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
.map{position:relative;height:${MAP_H}px;border-radius:10px;overflow:hidden;flex:none;background:var(--inner)}
.map img{position:absolute;max-width:none;filter:grayscale(.45)}
:host([data-theme="dark"]) .map img{filter:invert(1) hue-rotate(180deg) grayscale(.75) brightness(.95) contrast(.8)}
.map i{position:absolute;left:5px;bottom:5px;font:11px Inter,Roboto,sans-serif;color:var(--text);background:color-mix(in srgb,var(--card) 82%,transparent);padding:1px 5px;border-radius:4px}
.pin{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:14px;font-weight:700;line-height:1;background:var(--card);border:2px solid var(--text);color:var(--text)}
.pin.on{background:var(--text);color:var(--card)}
.map .pin{position:absolute;margin:-13px}
.map svg.way{position:absolute;inset:0;width:100%;height:100%;fill:none;stroke-linecap:round;stroke-linejoin:round}
.map .zoom{position:absolute;right:6px;top:6px;width:36px;height:36px;border-radius:9px;background:var(--card);border:1px solid var(--border);display:grid;place-items:center}.map .zoom svg{width:20px;height:20px}
button.map{display:block;width:100%}
.sheet.wide{width:1216px;height:960px;max-height:none;padding:32px;display:grid;grid-template-columns:${BIG_W}px minmax(0,1fr);gap:28px}
.wide .map{width:${BIG_W}px;height:${BIG_H}px}.wide .map i{font-size:13px;left:8px;bottom:8px;padding:3px 8px}
.wide .pin{width:44px;height:44px;font-size:20px}.wide .map .pin{margin:-22px;box-shadow:0 0 0 3px var(--card)}.wide .pin svg{width:26px;height:26px}
.wide .side{display:flex;flex-direction:column;min-height:0;min-width:0}
.wide h2{font-size:28px;overflow-wrap:break-word;hyphens:auto}
.wide .side h4{font-size:18px;margin:22px 0 4px}
.wide .row{height:76px;grid-template-columns:44px minmax(0,1fr) auto;border-top:1px solid var(--line)}.wide .row .n{font-size:17px}.wide .row .p{font-size:14px}.wide .row .m{font-size:20px}
.wide .all{align-self:flex-start;height:48px;padding:0 18px 0 10px;border:1px solid var(--border);border-radius:10px;font-weight:600;font-size:16px;display:flex;align-items:center;gap:6px;margin-bottom:22px;flex:none}
.wide .modes{display:flex;gap:8px;margin-top:20px;flex:none}.wide .modes .btn{flex:1;height:48px}
.wide .big{font-size:40px;font-weight:700;line-height:1.1;margin-top:24px}.wide .big small{font-size:20px;font-weight:600;margin-left:6px}
.wide .where{margin-top:6px}.wide .via{font-size:18px;font-weight:600;margin-top:8px;line-height:1.35}
.wide .sub{font-size:16px;color:var(--muted);margin-top:6px;line-height:1.4}
.wide hr{border:0;border-top:1px solid var(--line);margin:22px 0 0;width:100%}
.sheet.wide .f{margin-top:auto;padding-top:16px}
.mapped .grp{border:0;padding:0;margin-top:12px}.mapped .gh{height:38px;margin:0}
.row{display:grid;grid-template-columns:26px minmax(0,1fr) auto;gap:10px;align-items:center;height:48px;width:100%;flex:none}
.row .n{font-weight:600;font-size:15px;line-height:1.25;display:block}.row .p{font-size:13px;color:var(--muted);line-height:1.25}
.row .m{font-weight:700;font-size:18px}.row .m small{font-size:12px;font-weight:600;color:var(--muted);margin-left:3px}
.empty{flex:1;display:grid;place-items:center;text-align:center;color:var(--muted);padding:8px}

.foot{grid-column:1/4;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.foot .c{flex-direction:row;gap:14px;align-items:center;padding:0 18px}.foot svg{width:30px;height:30px}
.foot .c>div{min-width:0}.foot.five .c{gap:12px;padding:0 16px}.foot button.c{font:inherit;text-align:left}
.foot b{font-size:18px;display:block;line-height:1.25;margin-top:3px}
.foot span{font-size:14px;color:var(--muted);line-height:1.3;margin-top:1px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}

.pill{position:absolute;transform:translate(-50%,-50%);display:flex;align-items:center;gap:8px;height:40px;padding:0 13px;border-radius:20px;background:var(--card);border:2px solid var(--k,var(--text));font-size:16px;font-weight:600;white-space:nowrap;box-shadow:0 1px 6px rgba(0,0,0,.25)}
.pill b{font-size:19px;font-weight:700}.pill em{font-style:normal;font-size:15px;color:var(--muted)}.pill u{width:11px;height:11px;border-radius:50%;background:var(--k)}
.pr{flex:0 1 76px;min-height:60px;border-top:1px solid var(--line);display:grid;grid-template-columns:minmax(0,1fr) auto;align-content:center;column-gap:10px}
.pr>b{font-size:17px;font-weight:600;line-height:1.25;grid-column:1}.pr>span{font-size:14px;color:var(--muted);grid-column:1}
.pr>strong{font-size:24px;line-height:1;align-self:center;grid-row:1/3;grid-column:2;text-align:right}.pr>strong small{display:block;font-size:12px;font-weight:600;color:var(--muted);margin-top:3px}
.pr>i{grid-column:1/3;height:6px;border-radius:3px;background:var(--inner);margin-top:7px;overflow:hidden}.pr>i u{display:block;height:100%;background:var(--k);border-radius:3px}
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
.sheet .st{margin-top:18px}.sheet .st b{font-size:22px;display:block;margin-top:2px}.sheet .st span{font-size:18px;color:var(--muted);display:block}
.sheet .err{font-weight:600}
.x.on{background:var(--text);border-color:var(--text);color:var(--card);padding:0 20px}.x:disabled{opacity:.6}
.x{height:52px;padding:0 20px 0 14px;border:1px solid var(--border);border-radius:10px;font-size:17px;font-weight:700;display:flex;align-items:center;gap:8px}
`;

const KINDS = ['kinder', 'markt'];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

class HaWeekendCard extends HTMLElement {
  setConfig(config) {
    const c = { theme: 'auto', title: 'Wochenende', refresh: 4, travel: 'waze', region: 'eu', holidays_west: true, map: true, tiles: TILES, hide: [], show: [], ...(config || {}) };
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
      if (o.only != null) o.only = [].concat(o.only).map(String).filter(Boolean);
      if (o.until != null && !(Number(o.until) > 0 && Number(o.until) <= 24)) throw new Error('ha-weekend-card: "until" ist eine Stunde, z. B. 20');
      if (o.until != null) o.until = Number(o.until);
      return o;
    });
    this._places = readPlaces(c.places);
    if (c.plan_calendar && !/^calendar\./.test(c.plan_calendar)) throw new Error('ha-weekend-card: "plan_calendar" ist ein Kalender (calendar.…) oder false');
    if (c.route && c.route !== true && !/^https:\/\//.test(c.route)) throw new Error('ha-weekend-card: "route" ist true, false oder die Adresse eines OSRM-Dienstes (https://…)');
    if (c.bike && !(Number(c.bike) > 0)) throw new Error('ha-weekend-card: "bike" ist die größte Entfernung in Kilometern, z. B. 8');
    if (c.bike && c.route !== true) throw new Error('ha-weekend-card: "bike" braucht "route: true"');
    this._parking = readParking(c.parking);
    this._ways = {};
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
    this._added = this._added || [];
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
    const garages = this._parking.garages.map((g) => hass && hass.states && hass.states[g.entity]);
    const seen = [!!(hass && hass.themes && hass.themes.darkMode), ...feeds, ...garages];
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
    this._root.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') this._show(null);
      if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.getAttribute('role') === 'button') { ev.preventDefault(); ev.target.click(); }
    });
    try {
      this._mem = JSON.parse(localStorage.getItem(STORE)) || {};
    } catch (e) {
      this._mem = {};
    }
    this._drive = this._mem.drive || {};
    this._checked = this._mem.checked || 0;
    this._lots = this._mem.lots || {};
    this._watch();
    this._queue();
  }

  _save() {
    const now = this._now().getTime();
    for (const k of Object.keys(this._drive)) if (now - this._drive[k].t > 24 * HOUR) delete this._drive[k];
    try {
      localStorage.setItem(STORE, JSON.stringify({ drive: this._drive, checked: this._checked, lots: Object.fromEntries(Object.entries(this._lots || {}).filter(([, x]) => x.t && now - x.t < PARKING_FOR)) }));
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
    if ((this._page || this._alt) && !this._open && now > this._turned + TURN_BACK) {
      this._alt = null;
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
    const next = () => this._want.find((p) => Number.isFinite(p.lat) && !(this._drive[p.name] && this._drive[p.name].via !== undefined && this._now().getTime() - this._drive[p.name].t < DRIVE_FOR));
    if (!next()) return;
    this._driving = true;
    await sleep(700); // beim schnellen Blättern nicht jede Seite abfragen
    for (let p = next(); p; p = next()) {
      try {
        const r = await h.callWS({ type: 'call_service', domain: 'waze_travel_time', service: 'get_travel_times', service_data: { origin: `${home.lat},${home.lon}`, destination: `${p.lat},${p.lon}`, region: this._config.region }, return_response: true });
        const way = readRoutes(r && r.response && r.response.routes);
        if (!way) throw new Error('keine Strecke');
        this._drive[p.name] = { ...way, t: this._now().getTime() };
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

  /** Verlauf der Strecke zum gewählten Ziel, nur mit `route`; der Start ist auf etwa 100 m gerundet. */
  async _way(p, mode) {
    const home = this._home();
    const key = `${mode}|${p.name}`;
    if (mode === 'walk' || !this._config.route || !home || this._ways[key]) return;
    const ways = this._ways;
    ways[key] = { line: null };
    try {
      const url = mode === 'bike' ? BIKE : this._config.route === true ? ROUTER : String(this._config.route).replace(/\/$/, '');
      const r = await fetch(`${url}/${home.lon.toFixed(3)},${home.lat.toFixed(3)};${p.lon},${p.lat}?overview=full&geometries=geojson`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      const way = j && j.routes && j.routes[0];
      const line = way && way.geometry && way.geometry.coordinates;
      if (!Array.isArray(line) || line.length < 2) throw new Error('keine Strecke');
      Object.assign(ways[key], { line, km: Number(way.distance) / 1000 });
    } catch (e) {
      console.warn('ha-weekend-card: Streckenverlauf nicht verfügbar', p.name, e);
      ways[key].failed = true;
      setTimeout(() => { delete ways[key]; }, 60000); // danach beim nächsten Antippen noch einmal versuchen
    }
    this._queue();
  }

  /** Parkplatz zum gewählten Ziel aus OpenStreetMap, nur mit `parking: { nearby: true }` und nur beim Antippen. */
  async _lot(p) {
    if (!this._parking.nearby || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) return;
    this._lots = this._lots || {};
    const key = `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`;
    const now = this._now().getTime();
    const old = this._lots[key];
    if (old && (old.busy || old.failed || now - old.t < PARKING_FOR)) return;
    this._lots[key] = { busy: true };
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 25000);
    try {
      // Der Dienst verlangt von Browsern einen Referer, den Home Assistant sonst unterdrückt.
      const r = await fetch(OVERPASS, { method: 'POST', body: new URLSearchParams({ data: parkingQuery(p) }), referrerPolicy: 'strict-origin-when-cross-origin', signal: stop.signal });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      // Überlastet antwortet der Dienst mit 200 und einem Hinweis statt Daten.
      if (!Array.isArray(j.elements) || /error|timed out/i.test(j.remark || '')) throw new Error(j.remark || 'keine Daten');
      this._lots[key] = { t: now, lot: bestParking(j.elements, p) };
      this._save();
    } catch (e) {
      console.warn('ha-weekend-card: Parkplätze nicht verfügbar', p.name, e);
      this._lots[key] = { failed: true };
      setTimeout(() => { delete this._lots[key]; }, 5 * 60000);
    }
    clearTimeout(timer);
    this._queue();
  }

  _lotOf(p) { return (this._parking.nearby && Number.isFinite(p.lat) && (this._lots || {})[`${p.lat.toFixed(4)},${p.lon.toFixed(4)}`]) || null; }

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
    const alt = path.find((n) => n.dataset && n.dataset.alt !== undefined);
    if (alt) {
      const key = alt.dataset.alt;
      const n = ((this._alt && this._alt[key]) || 0) + 1;
      this._alt = { ...this._alt, [key]: n };
      this._follow = key; // rechts die Seite zeigen, auf der das Ziel steht
      this._turned = this._now().getTime();
      if (this._open) this._show({ type: 'plan', key });
      this._queue();
      return;
    }
    const mode = path.find((n) => n.dataset && n.dataset.mode !== undefined);
    if (mode && this._open && this._open.type === 'map') {
      this._pick(this._open, this._open.sel, mode.dataset.mode);
      return;
    }
    const tab = path.find((n) => n.dataset && n.dataset.tab !== undefined);
    if (tab && this._open && this._open.type === 'parking') {
      this._open.tab = tab.dataset.tab;
      this._until = this._now().getTime() + CLOSE_AFTER;
      this._queue();
      return;
    }
    const sel = path.find((n) => n.dataset && n.dataset.sel !== undefined);
    if (sel && this._open && this._open.type === 'map') {
      this._pick(this._open, sel.dataset.sel);
      return;
    }
    if (path.some((n) => n.dataset && n.dataset.big !== undefined)) {
      this._show({ type: 'map', list: this._spots });
      return;
    }
    if (path.some((n) => n.id === 'enter')) {
      this._enter();
      return;
    }
    const b = path.find((n) => n.dataset && n.dataset.i !== undefined);
    if (b) {
      const item = this._items[Number(b.dataset.i)] || null;
      this._show(item);
      if (item && item.type === 'map') this._pick(item, item.sel);
    }
    else if (this._open && (path.some((n) => n.id === 'close') || !path.some((n) => n.id === 'sheet'))) this._show(null);
  }

  /** Kalender für „Einplanen“: der genannte, sonst der erste eigene, in den Home Assistant schreiben darf. */
  _target() {
    const c = this._config.plan_calendar;
    if (c === false) return null;
    const st = (this._hass && this._hass.states) || {};
    const can = (id) => st[id] && Number(st[id].attributes.supported_features || 0) & CREATE_EVENT;
    const id = c ? (can(c) ? c : null) : (this._family.find((f) => can(f.entity)) || {}).entity;
    return id ? { id, name: (this._family.find((f) => f.entity === id) || {}).name || st[id].attributes.friendly_name || id } : null;
  }

  /** Den geöffneten Vorschlag in den Kalender eintragen. */
  async _enter() {
    const o = this._open;
    const to = this._target();
    const plan = o && o.type === 'plan' && o.plan;
    if (!plan || !to || this._entering) return;
    this._entering = true;
    this._until = this._now().getTime() + CLOSE_AFTER;
    o.error = '';
    this._queue();
    const time = (t) => `${dayKey(t)} ${two(new Date(t).getHours())}:${two(new Date(t).getMinutes())}:00`;
    try {
      for (const s of plan) {
        // Nach einem Fehler beim zweiten Ziel das erste nicht doppelt eintragen.
        if (this._added.some((a) => a.id === to.id && a.e.title === s.name && a.e.start === s.start)) continue;
        const location = s.kind === 'event' ? s.sub : [s.name, s.item.town].filter(Boolean).join(', ');
        await this._hass.callService('calendar', 'create_event', {
          summary: s.name, start_date_time: time(s.start), end_date_time: time(s.end),
          ...(location ? { location } : {}), ...(s.leave ? { description: `Losfahren um ${hm(s.leave)}, etwa ${s.min} Minuten Fahrt` } : {}),
        }, { entity_id: to.id });
        this._added.push({ id: to.id, t: this._now().getTime(), e: { title: s.name, start: s.start, end: s.end, allDay: false, location, description: '' } });
      }
      this._entering = false;
      if (this._open === o) this._show(null);
      this._queue();
      await this._load();
    } catch (e) {
      this._entering = false;
      o.error = 'Eintragen hat nicht geklappt. Bitte noch einmal versuchen.';
      console.warn('ha-weekend-card: Termin nicht eingetragen', to.id, e);
      this._queue();
    }
  }

  /** Eigene Kalender samt eben Eingeplantem, solange der Kalender es noch nicht selbst meldet. */
  _own() {
    const now = this._now().getTime();
    this._added = this._added.filter((a) => now - a.t < KEEP);
    const out = { ...this._byCal };
    for (const { id, e } of this._added) if (!(out[id] || []).some((x) => x.title === e.title && x.start === e.start)) out[id] = [...(out[id] || []), e];
    return out;
  }

  _show(item) {
    if (!item && !this._open) return;
    this._open = item;
    this._until = this._now().getTime() + CLOSE_AFTER;
    this._queue();
  }

  _modes(p) { return modes(p, { home: !!this._home(), bike: Number(this._config.bike) || 0 }); }

  /** In der großen Karte ein Ziel wählen, leer zeigt wieder alle. */
  _pick(o, name, mode) {
    o.sel = name || '';
    this._until = this._now().getTime() + CLOSE_AFTER;
    const p = o.list.find((x) => x.name === o.sel);
    if (p) {
      o.mode = mode || this._modes(p)[0] || '';
      this._way(p, o.mode);
      if (o.mode !== 'bike') this._lot(p);
    }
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
        for (const e of this._byCal[s.entity] || []) out.push({ ...e, kind: s.kind, source: s.name || '', only: s.only, until: s.until, first: s.first, last: s.last, wholeDay: s.all_day });
      } else {
        const list = st && st.attributes && st.attributes.entries;
        if (!Array.isArray(list) || st.state === 'unavailable') down.push(s.name || s.entity);
        for (const x of list || []) {
          const e = normFeed(x, s);
          if (e) out.push({ ...e, kind: s.kind, source: s.name || '', only: s.only, until: s.until, first: s.first, last: s.last, wholeDay: s.all_day });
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
      const top = y(d.free.start) + 3;
      const height = y(d.free.end) - y(d.free.start) - 6;
      const h = Math.floor((d.free.end - d.free.start) / HOUR);
      const name = d.free.whole ? 'Ganzer Tag frei' : `${h} ${h === 1 ? 'Stunde' : 'Stunden'} frei`;
      if (d.plan) box += this._plan(d, name, top, height);
      else {
        const inside = d.weather && d.weather.inside;
        const text = d.weather ? `${{ sun: 'sonnig', cloud: 'trocken', rain: 'Regen', snow: 'Schnee' }[d.weather.icon]}, ${inside ? 'besser drinnen' : `bis ${d.weather.max} Grad`}` : `${hm(d.free.start)} bis ${hm(d.free.end)}`;
        box += `<div class="free" style="top:${top}px;height:${height}px"><b>${name}</b><span>${text}</span></div>`;
      }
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

  /** Vorschlag für die freie Zeit; je weniger Platz, desto knapper. Antippen öffnet ihn groß. */
  _plan(d, free, top, height) {
    const both = d.plan.length > 1;
    const size = height < 158 ? 's' : height < 230 && !both ? 'm' : '';
    const stops = d.plan.map((s) => `<div class="st">${size ? '' : `<span>${esc(this._span(s))}</span>`}<b>${esc(s.name)}</b>${size === 's' ? (height > 90 ? `<span class="cut">${esc(this._span(s))}</span>` : '') : `<span class="cut">${esc(size ? this._span(s) : s.sub)}</span>`}${s.leave ? `<div class="go">${this._leave(s)}</div>` : ''}</div>`).join('');
    const bt = [!size && d.plans > 1 ? `<button class="btn" data-alt="${d.key}">Anderer Vorschlag</button>` : '', size !== 's' ? `<button class="btn${this._target() ? ' on' : ''}" ${this._tap({ type: 'plan', key: d.key })}>${this._target() ? 'Einplanen' : 'Ansehen'}</button>` : ''].join('');
    return `<div class="free plan ${size}" style="top:${top}px;height:${height}px" ${size === 's' ? 'role="button" tabindex="0" ' : ''}${this._tap({ type: 'plan', key: d.key })}>${size === 's' && height < 120 ? '' : `<small>${free}</small>`}${stops}${bt ? `<div class="bt">${bt}</div>` : ''}</div>`;
  }

  _span(s) { return s.known ? `${hm(s.start)} bis ${hm(s.end)}` : `${hm(s.start)} Uhr`; }

  _leave(s) { return `Losfahren ${s.about ? 'etwa' : 'um'} ${hm(s.leave)}`; }

  _event(e, long) {
    const fit = this._family.length && this._ready ? (!e.clash && e.tight ? `<div class="fit no"><span class="cut">wird knapp, ${e.tight} Min. Fahrt</span></div>` : e.clash ? `<div class="fit no"><span class="cut">überschneidet: ${esc(e.clash)}</span></div>` : `<div class="fit">${ic('check')}passt in eure freie Zeit</div>`) : '';
    const sub = [e.place, e.age].filter(Boolean).join(', ');
    return `<button class="e" ${this._tap({ type: 'event', e })}><span class="h">${e.best.allDay ? 'Tag' : hm(e.best.start)}</span><span><span class="n">${esc(e.title)}</span>${sub ? `<div class="p cut">${esc(sub)}</div>` : ''}${long && e.slots.length > 1 ? `<div class="p cut">${esc(whenText(e))}</div>` : ''}${fit}</span></button>`;
  }

  _idea(p) {
    const drive = this._drive[p.name];
    const m = drive ? `${drive.min}<small>Min.</small>` : p.km !== null ? `${p.km < 10 ? p.km.toFixed(1).replace('.', ',') : Math.round(p.km)}<small>km</small>` : '';
    const sub = [p.town, p.age ? `ab ${p.age}` : ''].filter(Boolean).join(', ');
    return `<button class="d" ${this._tap({ type: 'place', p })}>${ic(PLACE_ICONS.includes(p.icon) ? p.icon : 'ziel')}<span><span class="n">${esc(p.name)}</span>${sub ? `<div class="p cut">${esc(sub)}</div>` : ''}</span><span class="m">${m}</span></button>`;
  }

  /** Dasselbe als Zeile unter der kleinen Karte, mit der Nummer des Pins. */
  _row(p, big) {
    const d = driveOf(p, this._drive);
    const sub = [p.town, p.track ? `${p.round ? 'Runde' : 'Weg'} ${num(p.length)} km` : '', p.age ? `ab ${p.age}` : ''].filter(Boolean).join(', ');
    const m = d && !d.about ? `${d.min}<small>Min.</small>` : p.km !== null ? `${p.km < 10 ? p.km.toFixed(1).replace('.', ',') : Math.round(p.km)}<small>km</small>` : '';
    return `<button class="row" ${big ? `data-sel="${esc(p.name)}"` : this._tap(Number.isFinite(p.lat) && Number.isFinite(p.lon) ? { type: 'map', list: this._spots, sel: p.name } : { type: 'place', p })}><span class="pin${p.on ? ' on' : ''}">${p.no}</span><span style="min-width:0"><span class="n cut">${esc(p.name)}</span><span class="p cut" style="display:block">${esc(sub)}</span></span><span class="m">${m}</span></button>`;
  }

  _tiles(v) {
    return v.tiles.map((t) => `<img alt="" referrerpolicy="strict-origin-when-cross-origin" src="${esc(String(this._config.tiles).replace('{z}', t.z).replace('{x}', t.x).replace('{y}', t.y))}" style="left:${t.left.toFixed(1)}px;top:${t.top.toFixed(1)}px;width:${(t.size + 0.6).toFixed(1)}px;height:${(t.size + 0.6).toFixed(1)}px">`).join('');
  }

  _hideBroken(el) { el.querySelectorAll('img').forEach((x) => { x.onerror = () => { x.style.visibility = 'hidden'; }; }); }

  /** Karten bleiben beim Neuzeichnen als Element erhalten, damit sie nicht jede Minute flackern. */
  _map(slot, list, w, h, opt = {}) {
    const key = JSON.stringify([this._config.tiles, opt.id, opt.dash, opt.line && opt.line.length, opt.fixed, list.map((p) => [p.no, p.on, p.lot, p.lat, p.lon])]);
    this._maps = this._maps || {};
    const old = this._maps[slot];
    if (old && old.key === key) return old.el;
    const v = mapView(list, w, h, opt);
    const small = slot === 'small';
    const el = document.createElement(small ? 'button' : 'div');
    el.className = 'map';
    if (small) {
      el.dataset.big = '';
      el.setAttribute('aria-label', 'Karte groß zeigen');
    }
    const line = opt.line || opt.dash ? (opt.line ? v.line : v.line.filter((q, i) => !list[i].lot)).map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ') : '';
    const way = !line ? '' : opt.line
      ? `<svg class="way" aria-hidden="true"><polyline points="${line}" stroke="var(--card)" stroke-width="11"/><polyline points="${line}" stroke="var(--text)" stroke-width="5"/></svg>`
      : `<svg class="way" aria-hidden="true"><polyline points="${line}" stroke="var(--text)" stroke-width="4" stroke-dasharray="1 11"/></svg>`;
    const pin = (p, q) => {
      const at = `style="left:${q.x.toFixed(1)}px;top:${q.y.toFixed(1)}px"`;
      if (p.home) return `<span class="pin" ${at} role="img" aria-label="Zuhause">${ic('home')}</span>`;
      if (p.lot) return `<span class="pin" ${at} role="img" aria-label="Parkplatz">P</span>`;
      return small || opt.fixed ? `<span class="pin${p.on || opt.fixed ? ' on' : ''}" ${at}>${p.no}</span>` : `<button class="pin${p.on ? ' on' : ''}" ${at} data-sel="${esc(p.name)}" aria-label="${esc(p.name)}">${p.no}</button>`;
    };
    // Home Assistant unterdrückt den Referer, die Kachel-Server von OpenStreetMap verlangen ihn.
    el.innerHTML = `${this._tiles(v)}${way}${v.pins.map((q, i) => pin(list[i], q)).join('')}<i>© OpenStreetMap${opt.line && opt.id !== 'walk' && this._config.route === true ? ', Strecke: OSRM, FOSSGIS' : ''}</i>${small ? `<span class="zoom">${ic('big')}</span>` : ''}`;
    this._hideBroken(el);
    this._maps[slot] = { key, el };
    return el;
  }

  /** Große Karte im Fenster: alle Ideen oder der Weg zum gewählten Ziel. */
  _bigMap() {
    const o = this._open;
    const home = this._home();
    const start = home ? [{ home: true, lat: home.lat, lon: home.lon }] : [];
    const p = o.list.find((x) => x.name === o.sel);
    const look = { pad: 70, gap: 50, zoomMax: 15 };
    if (!p) return this._map('big', [...start, ...o.list], BIG_W, BIG_H, look);
    const found = o.mode === 'bike' ? null : (this._lotOf(p) || {}).lot;
    const lot = found ? [{ lot: true, lat: found.lat, lon: found.lon }] : [];
    if (o.mode === 'walk') return this._map('big', [{ ...p, lon: p.track[0][0], lat: p.track[0][1] }, ...lot], BIG_W, BIG_H, { ...look, id: 'walk', fixed: true, line: p.track });
    const line = (this._ways[`${o.mode}|${p.name}`] || {}).line;
    return this._map('big', [...start, p, ...lot], BIG_W, BIG_H, { ...look, id: o.mode, fixed: true, ...(line ? { line } : { dash: !!home }) });
  }

  /** Karte im Parken-Fenster mit Schildern statt Nummern. */
  _parkMap(tab, list) {
    const key = JSON.stringify([tab, list.map((g) => [g.short, g.free, g.level])]);
    this._maps = this._maps || {};
    if (this._maps.parking && this._maps.parking.key === key) return this._maps.parking.el;
    const v = mapView(list, BIG_W, BIG_H, { pad: 90, gap: 52, zoomMax: 16 });
    const el = document.createElement('div');
    el.className = 'map';
    el.innerHTML = `${this._tiles(v)}${v.pins.map((q, i) => {
      const g = list[i];
      return `<span class="pill" style="left:${Math.min(BIG_W - 105, Math.max(105, q.x)).toFixed(1)}px;top:${q.y.toFixed(1)}px${g.level ? `;--k:var(--${g.level})` : ''}">${g.level ? '<u></u>' : ''}${esc(g.short)}${tab === 'garages' ? `<b>${g.free === null ? '–' : g.free}</b>` : g.label ? `<em>${esc(g.label)}</em>` : ''}</span>`;
    }).join('')}<i>© OpenStreetMap</i>`;
    this._hideBroken(el);
    this._maps.parking = { key, el };
    return el;
  }

  /** Reiter des Parken-Fensters mit ihren Einträgen; leere fallen weg. */
  _parkTabs() {
    const states = (this._hass && this._hass.states) || {};
    return [['garages', 'Parkhäuser', garageList(this._parking.garages, states)], ['ride', 'Park & Ride', this._parking.ride]].filter((t) => t[2].length);
  }

  _parkTab(o) {
    const tabs = this._parkTabs();
    return tabs.find((t) => t[0] === o.tab) || tabs[0];
  }

  _parkSheet(o) {
    const tabs = this._parkTabs();
    const [id, , list] = this._parkTab(o);
    const title = `Parken${this._config.town ? ` in ${this._config.town}` : ''}`;
    const row = (g, value, unit, bar) => `<div class="pr"${g.level ? ` style="--k:var(--${g.level})"` : ''}><b class="cut"${value ? '' : ' style="grid-column:1/3"'}>${esc(g.name)}</b><span class="cut"${value ? '' : ' style="grid-column:1/3"'}>${esc(g.text)}</span>${value ? `<strong>${esc(value)}<small>${esc(unit)}</small></strong>` : ''}${bar || ''}</div>`;
    let body;
    if (id === 'garages') {
      body = `<div class="sub" style="margin:14px 0 12px">Freie Plätze</div>${list.map((g) => (g.free === null
        ? row(g, '–', 'keine Angabe')
        : row(g, String(g.free), { bad: 'fast voll', warn: 'wird voll' }[g.level] || (g.spaces ? `von ${g.spaces}` : 'frei'), g.spaces ? `<i><u style="width:${Math.max(3, g.share * 100).toFixed(0)}%"></u></i>` : ''))).join('')}`;
    } else {
      const part = (head, l) => (l.length ? `<h4>${head}</h4>${l.map((g) => (g.price ? row(g, g.price, 'je Stunde') : row(g, g.spaces ? String(g.spaces) : '', 'Plätze'))).join('')}` : '');
      body = `${part('Kostenlos, dann Bahn oder Bus', list.filter((g) => !g.walk))}${part('Parken und zu Fuß weiter', list.filter((g) => g.walk))}<div class="sub" style="margin-top:14px">Wie viel gerade frei ist, melden diese Plätze nicht.</div>`;
    }
    const modes = tabs.length > 1 ? `<div class="modes">${tabs.map((t) => `<button class="btn${t[0] === id ? ' on' : ''}" data-tab="${t[0]}" aria-pressed="${t[0] === id}">${esc(t[1])}</button>`).join('')}</div>` : '';
    return `<div class="veil"><div class="sheet wide" id="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div id="bigmap"></div><div class="side"><h2>${esc(title)}</h2>${modes}${body}<div class="f"><button class="x" id="close" style="margin-left:auto">${ic('close')}Schließen</button></div></div></div></div>`;
  }

  /** Was zum Parken am gewählten Ziel im Fenster steht. */
  _lotText(p) {
    const x = this._lotOf(p);
    if (!x) return '';
    if (x.busy) return '<div class="sub" style="margin-top:18px">Parkplatz wird gesucht …</div>';
    if (x.failed) return '<div class="sub" style="margin-top:18px">Parkplätze sind gerade nicht abrufbar.</div>';
    if (!x.lot) return '<div class="sub" style="margin-top:18px">In der Nähe ist kein Parkplatz eingetragen.</div>';
    const l = x.lot;
    return `<div class="via" style="margin-top:18px">Parken: ${esc(l.name || 'Parkplatz')}</div><div class="sub" style="margin-top:2px">${esc(parkingText(l))}</div>${l.near ? `<div class="sub" style="margin-top:2px">Näher dran: ${esc([l.near.name, parkingText(l.near)].filter(Boolean).join(', '))}</div>` : ''}`;
  }

  _mapSheet(o) {
    const p = o.list.find((x) => x.name === o.sel);
    let side;
    if (p) {
      const w = p.when.weather;
      const list = this._modes(p);
      const way = this._ways[`${o.mode}|${p.name}`] || {};
      const tabs = list.length > 1 ? `<div class="modes">${list.map((m) => `<button class="btn${m === o.mode ? ' on' : ''}" data-mode="${m}" aria-pressed="${m === o.mode}">${MODES[m]}</button>`).join('')}</div>` : '';
      let drive = '';
      let hint = '';
      if (o.mode === 'walk') {
        drive = `<div class="big">${num(p.length)}<small>km ${p.round ? 'Rundweg' : 'zu Fuß'}</small></div><div class="sub">${pace(p.length, WALK_SPEED)} mit Kindern, ohne Pausen</div>${p.heights ? `<div class="sub">zwischen ${p.heights[0]} und ${p.heights[1]} m Höhe</div>` : ''}`;
      } else if (o.mode === 'bike') {
        drive = way.line ? `<div class="big">${num(way.km)}<small>km je Strecke</small></div><div class="sub">${pace(way.km, BIKE_SPEED)} mit Kindern, ohne Pausen</div>` : `<div class="sub">${way.failed ? 'Die Radstrecke ist gerade nicht verfügbar.' : 'Radstrecke wird geladen …'}</div>`;
      } else {
        const d = this._drive[p.name];
        drive = d
          ? `<div class="big">${d.min}<small>Minuten Fahrt</small></div>${d.km ? `<div class="sub">${num(d.km)} km mit dem Auto</div>` : ''}${d.via ? `<div class="via">über ${esc(d.via)}</div>` : ''}${d.other ? `<div class="sub">oder ${d.other.min} Minuten über ${esc(d.other.via)}</div>` : ''}`
          : p.km !== null ? `<div class="big">${num(p.km)}<small>km Luftlinie</small></div>` : '';
        hint = way.line ? 'Die Linie zeigt die übliche Strecke, ohne Stau.' : p.km !== null ? 'Die gepunktete Linie zeigt nur die Richtung.' : '';
      }
      side = `<button class="all" data-sel="">${ic('back')}Alle Ziele</button><h2>${esc(p.name)}</h2><div class="where">${esc([p.town, p.age ? `ab ${p.age} Jahren` : ''].filter(Boolean).join(', '))}</div>${tabs}${drive}${hint ? `<div class="sub">${hint}</div>` : ''}${o.mode === 'bike' ? '' : this._lotText(p)}<hr>${p.note ? `<p>${esc(p.note)}</p>` : ''}${w ? `<div class="via" style="margin-top:16px">${p.when.name}: ${w.max}°, ${esc(w.text)}</div>` : ''}<div class="sub">${p.track ? 'Wegverlauf aus OpenStreetMap, vor Ort gilt die Beschilderung.' : 'Öffnungszeiten bitte vorher prüfen, die kennt die Karte nicht.'}</div>`;
    } else {
      side = `<h2>Ausflugsideen</h2>${NAMES.map((n) => [n, o.list.filter((x) => x.when.name === n)]).filter((x) => x[1].length).map(([n, l]) => `<h4>${n}</h4>${l.map((x) => this._row(x, true)).join('')}`).join('')}`;
    }
    return `<div class="veil"><div class="sheet wide" id="sheet" role="dialog" aria-modal="true" aria-label="${esc(p ? p.name : 'Ausflugsideen')}"><div id="bigmap"></div><div class="side">${side}<div class="f"><button class="x" id="close" style="margin-left:auto">${ic('close')}Schließen</button></div></div></div></div>`;
  }

  _sheet() {
    const o = this._open;
    // Eingetragen wird genau, was im Fenster steht, auch wenn sich der Vorschlag dahinter inzwischen ändert.
    if (o && o.type === 'plan' && !o.plan) o.plan = this._plans[o.key];
    if (!o || (o.type === 'plan' && !o.plan)) return '';
    if (o.type === 'map') return this._mapSheet(o);
    if (o.type === 'parking') return this._parkSheet(o);
    let more = '';
    let body = '';
    let foot = '';
    let title = '';
    if (o.type === 'event') {
      title = o.e.title;
      const day = new Date(o.e.best.start).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
      body = `<div class="when">${esc(day)}, ${esc(whenText(o.e))}</div><div class="where">${esc([o.e.place, o.e.age].filter(Boolean).join(', '))}</div>${o.e.text ? `<p>${esc(o.e.text)}</p>` : ''}${o.e.price ? `<p>Eintritt: ${esc(o.e.price)}</p>` : ''}`;
      foot = o.e.source ? `Quelle: ${o.e.source}` : '';
    } else if (o.type === 'plan') {
      const plan = o.plan;
      const to = this._target();
      const day = new Date(plan[0].start);
      title = `Vorschlag für ${day.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}`;
      body = plan.map((s) => `<div class="st"><span>${esc(this._span(s))}</span><b>${esc(s.name)}</b><span>${esc(s.sub)}</span>${s.leave ? `<span>${this._leave(s)}, ${s.about ? 'etwa ' : ''}${s.min} Minuten Fahrt</span>` : ''}</div>`).join('')
        + `${plan.some((s) => s.kind === 'place') ? '<p>Öffnungszeiten bitte vorher prüfen, die kennt die Karte nicht.</p>' : ''}${o.error ? `<p class="err" role="alert">${o.error}</p>` : ''}`;
      foot = to ? `Kommt in den Kalender ${to.name}` : 'Kein Kalender zum Eintragen gefunden';
      more = `${this._planCount[o.key] > 1 ? `<button class="x" style="padding:0 20px" data-alt="${o.key}">Anderer Vorschlag</button>` : ''}${to ? `<button class="x on" id="enter"${this._entering ? ' disabled' : ''}>${this._entering ? 'Trägt ein …' : 'Eintragen'}</button>` : ''}`;
    } else if (o.type === 'place') {
      title = o.p.name;
      const drive = this._drive[o.p.name];
      body = `<div class="when">${esc([o.p.town, drive ? `${drive.min} Minuten Fahrt` : o.p.km !== null ? `${Math.round(o.p.km)} km Luftlinie` : ''].filter(Boolean).join(', '))}</div>${o.p.age ? `<div class="where">ab ${o.p.age} Jahren</div>` : ''}${o.p.note ? `<p>${esc(o.p.note)}</p>` : ''}<p>Öffnungszeiten bitte vorher prüfen, die kennt die Karte nicht.</p>`;
    } else {
      title = `${o.name}: alles auf einen Blick`;
      body = `<div class="l">${o.list.map((e) => this._event(e, true)).join('')}</div>`;
    }
    return `<div class="veil"><div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h2>${esc(title)}</h2>${body}<div class="f"><span>${esc([foot, `Karte ${VERSION}`].filter(Boolean).join(', '))}</span>${more}<button class="x" id="close">${ic('close')}Schließen</button></div></div></div>`;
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
    const park = this._parkTabs();
    if (park.length) {
      const best = park[0][0] === 'garages' ? park[0][2][0] : null;
      const text = !best ? ['Park & Ride', park[0][2].map((g) => g.short).join(', ')] : best.free === null ? ['Kein Empfang', 'Park & Ride antippen'] : [`${best.free} Plätze frei`, best.name];
      if (best && best.free === null && park.length < 2) text[1] = 'keine aktuellen Zahlen';
      out.push(['park_p', 'Parken', ...text, this._tap({ type: 'parking', tab: '' })]);
    }
    const s = shops(days, now, this._sundays, c.holidays_west !== false);
    out.push(['shop', 'Geschäfte', s.title, s.text]);
    if (this._wasteCals.length) {
      const w = waste(this._wasteCals.flatMap((id) => this._byCal[id] || []), now);
      const lost = this._wasteCals.every((id) => this._down.has(id));
      out.push(['bin', 'Müll', w ? w.title : !this._ready ? 'Lädt …' : lost ? 'Kein Empfang' : 'Keine Abholung', w ? w.text : !this._ready ? '' : lost ? 'Kalender nicht lesbar' : 'in den nächsten Tagen']);
    }
    return `<section class="foot${out.length > 4 ? ' five' : ''}" style="grid-template-columns:repeat(${out.length},minmax(0,1fr))">${out.map((f) => `<${f[4] ? `button ${f[4]}` : 'div'} class="c">${ic(f[0])}<div><h3>${f[1]}</h3><b class="cut">${esc(f[2])}</b><span>${esc(f[3])}</span></div></${f[4] ? 'button' : 'div'}>`).join('')}</section>`;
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
    const mine = this._own();
    const near = this._places.map((p) => ({ ...p, km: distanceKm(home, p) }));
    const days = week.map((day, i) => {
      const own = familyDay(mine, this._family, c.codes, day);
      const free = this._ready || !this._family.length ? freeTime(own, day, now) : null;
      const weather = weatherDay(this._wx, day) || weatherDaily(this._daily, day);
      const all = eventsOf(raw, day, { now, own, hide: [].concat(c.hide), show: [].concat(c.show), home: c.town || '' });
      for (const e of all) e.tight = tight(e, own, (driveOf(venue(e, near), this._drive) || {}).min, now);
      return { name: NAMES[i], day, own, free, weather, all, past: at(day, 20) < now };
    });
    let shown = [];
    let used = [];
    let planned = [];
    this._plans = {};
    this._planCount = {};
    for (const x of days) {
      x.pick = pick(x.all, 3, shown);
      shown = shown.concat(x.pick);
      const all = x.past ? [] : ideas(this._places, { day: x.day, weather: x.weather, free: x.free, home, n: PER_PAGE, not: used });
      // Nur die erste Seite zählt als vergeben, sonst würde Blättern am Samstag den Sonntag umsortieren.
      used = used.concat(all.slice(0, PER_PAGE).map((p) => p.name));
      x.key = dayKey(x.day.getTime());
      x.pages = Math.ceil(all.length / PER_PAGE);
      if (!x.past && x.free) {
        // Zuerst, was auch in der Mitte und rechts steht; Orte der Veranstaltungen kommen aus der ganzen Liste.
        const list = plans({ day: x.day, free: x.free, weather: x.weather, events: [...x.pick, ...x.all.filter((e) => !x.pick.includes(e))], places: all, venues: near, drive: this._drive, not: planned });
        const n = list.length ? ((this._alt && this._alt[x.key]) || 0) % list.length : 0;
        x.plan = list[n] || null;
        x.plans = list.length;
        this._planCount[x.key] = list.length;
        if (x.plan) {
          this._plans[x.key] = x.plan;
          planned = planned.concat(list[0].map((s) => s.name));
          const i = all.findIndex((p) => x.plan.some((s) => s.kind === 'place' && s.name === p.name));
          if (this._follow === x.key && i >= 0) this._page = { ...this._page, [x.key]: Math.floor(i / PER_PAGE) };
        }
      }
      const page = ((((this._page && this._page[x.key]) || 0) % x.pages) + x.pages) % x.pages || 0;
      x.ideas = all.slice(page * PER_PAGE, (page + 1) * PER_PAGE);
    }
    this._follow = null;
    const picked = days.flatMap((x) => x.ideas);
    days.forEach((x, i) => x.ideas.forEach((p) => {
      p.no = days.slice(0, i).reduce((n, o) => n + o.ideas.length, 0) + x.ideas.indexOf(p) + 1;
      p.when = { name: x.name, weather: x.past ? null : x.weather };
      p.on = !!x.plan && x.plan.some((s) => s.name === p.name || (s.kind === 'event' && venue(s.item, [p])));
    }));
    const dots = c.map === false ? [] : picked.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
    this._spots = dots;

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
      ? days.map((x) => `<div class="grp"><div class="gh"><b>${x.name}${x.weather && !x.past ? (x.weather.inside ? ' drinnen' : ' raus') : ''}</b>${x.pages > 1 ? `<span class="turn"><button data-turn="${x.key}|-1" aria-label="Vorige Ideen für ${x.name}">${ic('back')}</button><button data-turn="${x.key}|1" aria-label="Weitere Ideen für ${x.name}">${ic('next')}</button></span>` : ''}</div>${x.ideas.length ? x.ideas.map((p) => (dots.length ? this._row(p) : this._idea(p))).join('') : `<div class="empty">${x.past ? 'Schon vorbei.' : 'Kein passendes Ziel.'}</div>`}</div>`).join('')
      : '<div class="empty">Noch keine Ausflugsziele eingetragen (places).</div>';
    const timed = picked.length && picked.every((p) => this._drive[p.name]);

    const html = `
<header class="c head"><div class="ico">${ic('cal')}</div><div class="t"><b>${esc(c.title)}</b><span class="cut">${esc(line)}</span></div>
${this._sources.length ? `<button class="again${this._busy ? ' on' : ''}" id="again" title="Jetzt nach neuen Veranstaltungen suchen">${ic('again')}<span>${stand}</span></button>` : ''}
<div class="clock"><b>${two(d.getHours())}:${two(d.getMinutes())}</b><span>${esc(d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }))}</span></div></header>
<section class="c days${whole ? ' whole' : ''}" style="display:grid"><div></div>${heads}<div class="axis">${axis}</div>${days.map((x) => this._day(x, now, colH)).join('')}</section>
<section class="c"><h3 style="margin-bottom:12px">Was ist los</h3>${los}</section>
<section class="c${dots.length ? ' mapped' : ''}"><h3 style="margin-bottom:12px">Ideen zum Wetter<em>${timed ? 'Fahrzeit' : ''}</em></h3>${dots.length ? '<div id="map"></div>' : ''}${wohin}</section>
${this._foot(week, now)}${this._sheet()}`;
    if (this._ready && this._wxTried) this._drives([...new Map([...picked, ...days.flatMap((x) => [...(x.plan || []).filter((s) => s.kind === 'place').map((s) => s.item), ...x.pick.map((e) => venue(e, near)).filter(Boolean)])].map((p) => [p.name, p])).values()]);
    const mapEl = dots.length ? this._map('small', dots, MAP_W, MAP_H) : null;
    const bigEl = this._open && this._open.type === 'map' ? this._bigMap() : this._open && this._open.type === 'parking' ? this._parkMap(...[this._parkTab(this._open)].map((t) => [t[0], t[2]])[0]) : null;
    if (html === this._html && bigEl === this._bigEl) return;
    this._html = html;
    this._bigEl = bigEl;
    this._stage.innerHTML = html;
    if (mapEl) this._root.getElementById('map').replaceWith(mapEl);
    if (bigEl) this._root.getElementById('bigmap').replaceWith(bigEl);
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
