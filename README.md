# Wochenendkarte fürs Wall Panel

Eine Seite für Home Assistant, gebaut für ein Wall Panel (1280 × 1024, quer): Was ist am Wochenende los, wann haben wir Zeit, und was passt zum Wetter?

![Wochenende mit Beispieldaten, hell](docs/vorschau.png)

[Dunkel](docs/vorschau-dunkel.png), [geöffnete Veranstaltung](docs/vorschau-termin.png), [Vorschlag einplanen](docs/vorschau-vorschlag.png), [große Karte](docs/vorschau-karte.png), [Fahrtroute](docs/vorschau-strecke.png), [Parkhäuser](docs/vorschau-parken.png), [Park & Ride](docs/vorschau-park-and-ride.png). *Alle Termine und Orte sind ausgedacht.*

Gleiches Aussehen wie die anderen Wall-Panel-Karten, siehe [docs/design-system.md](docs/design-system.md).

## Was die Karte zeigt

- **Links Samstag und Sonntag** von 8 bis 20 Uhr: eigene Termine, Wetterstreifen (Gelb = Sonne, Blau = Regen) und das größte freie Zeitfenster.
- **Vorschlag für die freie Zeit:** ein Ziel oder eine Veranstaltung mit Uhrzeit und Abfahrtszeit, am ganz freien Tag beides mit Pause dazwischen, draußen möglichst in den trockenen Stunden. „Anderer Vorschlag“ zeigt den nächsten. „Einplanen“ zeigt ihn groß, erst „Eintragen“ schreibt ihn in den Kalender.
- **Was ist los:** bis zu drei Veranstaltungen je Tag aus Kalendern und Feeds, höchstens ein Markt, solange es anderes gibt. Doppelte erscheinen einmal. Kurse, Beratungen, Dauerausstellungen und alles ab 19 Uhr bleiben draußen. Jede wird mit den eigenen Terminen verglichen („passt in eure freie Zeit“). Steht der Ort in `places`, zählt auch die Fahrzeit („wird knapp“). „Weitere“ öffnet die ganze Liste.
- **Ideen zum Wetter:** je Tag drei Ausflugsziele aus der eigenen Liste, drinnen oder draußen je nach Wetter, passend zur Jahreszeit und jede Woche andere, mit Fahrzeit und als Nummer auf einer kleinen Karte; gefüllte Nummern gehören zum Vorschlag. Die Pfeile blättern durch alle passenden Ziele; nach fünf Minuten stehen wieder die ersten da. Ein Tipp auf die Karte zeigt sie groß, ein Tipp auf ein Ziel die Fahrt dorthin mit Minuten, Kilometern, großen Straßen und, falls Waze eine kennt, einer anderen Strecke. Wanderungen zeigen zuerst ihre Runde, nahe Ziele auf Wunsch die Radstrecke; die Zeiten zu Fuß und mit dem Rad rechnen mit Kindertempo (3 und 10 km/h). Auf Wunsch steht beim Ziel der beste Parkplatz in der Nähe, kostenlose zuerst.
- **Unten:** Einkaufsliste, günstigste offene Tankstelle, ob Geschäfte offen sind (Feiertage, verkaufsoffene Sonntage) und die nächste Müllabholung. Mit `parking` kommt eine Kachel mit dem Parkhaus dazu, das die meisten freien Plätze hat; ein Tipp zeigt alle Parkhäuser und Park & Ride auf der Karte.
- **Antippen** öffnet Einzelheiten. Sie schließen sich nach 90 Sekunden von selbst.
- **Aktuell bleiben:** Alle paar Stunden und über den Knopf neben der Uhr lässt die Karte die Quellen neu abrufen.

Von Montag an zeigt sie das kommende Wochenende, am Samstag und Sonntag das laufende.

## Einbau

1. HACS → **Benutzerdefinierte Repositories** → `https://github.com/renespeaker/ha-weekend-card`, Typ **Dashboard**, herunterladen, Browser neu laden.
2. Veranstaltungen anbinden: Kalender-Abos (`.ics`) über die Integration **Remote Calendar**, RSS-Feeds über [Feedparser](https://github.com/custom-components/feedparser) (ab 1.5.0), siehe [examples/feeds.yaml](examples/feeds.yaml).
3. Für Fahrzeiten die Integration **Waze Travel Time** mit mindestens einem Eintrag. Ohne sie steht dort die Luftlinie.
4. Eine Ansicht vom Typ **Panel (eine Karte)** anlegen, siehe [examples/wandpanel.yaml](examples/wandpanel.yaml).

| Option | Bedeutung |
|---|---|
| `family` | Eigene Kalender: `entity`, `name`, `color`, `hide` (Termine mit diesen Wörtern weglassen) |
| `codes` | Kürzel vor dem Doppelpunkt im Titel: `{ M: Mia }` macht aus „M: Turnen“ „Turnen, Mia“ |
| `events` | Quellen für Veranstaltungen: `entity` (Kalender oder Feedparser-Sensor), `name`, `kind` (`kinder` oder `markt`), `category` (nur diese Kategorien des Feeds), `only` (nur Titel mit einem dieser Wörter; dann zählen auch ganztägige Feste bis 6 Tage), `until` (Beginn vor dieser Stunde, Standard `19`), `first: true` (bei der Auswahl für die Übersicht bevorzugen, etwa der eigene Ort), `last: true` (nachrangig, etwa eine große Stadt weiter weg), `all_day: true` (auch ganztägige Termine zeigen) |
| `hide`, `show` | Veranstaltungen mit diesen Wörtern im Titel weglassen, bzw. trotz Kurs-Filter zeigen |
| `places` | Ausflugsziele: `name`, `town`, `at` (Breite, Länge), `where` (`drinnen`, `draußen`, `beides`), `icon`, `age` (ab), `season` (Monate, z. B. `"4-10"`), `note`. Für Wanderungen dazu `track` (Verlauf als [Encoded Polyline](https://developers.google.com/maps/documentation/utilities/polylinealgorithm) mit 5 Stellen, in einfachen Anführungszeichen), `length` (Kilometer, sonst aus dem Verlauf) und `heights` (tiefster und höchster Punkt in Metern); ohne `at` zählt der Anfang des Verlaufs |
| `plan_calendar` | Kalender für „Einplanen“. Ohne Angabe der erste aus `family`, in den Home Assistant schreiben darf; `false` schaltet das Eintragen ab |
| `map` | `false` blendet die kleine Karte aus |
| `route` | `true` zeichnet in der großen Karte den Straßenverlauf zum gewählten Ziel (Dienst des FOSSGIS e.V.); auch die Adresse eines eigenen OSRM-Dienstes bis einschließlich `/route/v1/driving` geht. Standard `false`: nur die Richtung als gepunktete Linie |
| `bike` | Größte Entfernung in Kilometern Luftlinie, bis zu der die große Karte auch die Radstrecke von zu Hause anbietet, z. B. `8`; braucht `route: true` |
| `parking` | Parken, siehe unten |
| `tiles` | Adresse der Kartenkacheln, Standard `https://tile.openstreetmap.org/{z}/{x}/{y}.png` |
| `shopping` | Einkaufsliste (`todo.…`) |
| `fuel` | `e10`, `e5` oder `diesel` (nimmt alle Tankstellen der Integration Tankerkönig) oder `{ type: e10, entities: [sensor.…] }` |
| `waste` | Kalender mit den Müllabholungen, einer oder mehrere |
| `open_sundays` | Verkaufsoffene Sonntage: `date`, `place`, `hours`, `tentative` (unter Vorbehalt) |
| `weather` | Wetter-Entität als Rückfall, falls Open-Meteo nicht antwortet |
| `town` | Eigener Ort; er steht dann nicht hinter jedem Veranstaltungsort |
| `refresh` | Stunden zwischen zwei Abrufen der Quellen: Standard `4`, mindestens 1, `0` schaltet es ab |
| `travel` | `waze` (Standard) oder `aus`; `region` ist die Waze-Region, Standard `eu` |
| `holidays_west` | `false`, wo Fronleichnam und Allerheiligen keine Feiertage sind |
| `title` | Überschrift |
| `theme` | `auto` (Standard, folgt Home Assistant), `light` oder `dark` |

**Parken** hat drei Teile, jeder ist freiwillig:

- `nearby: true` sucht beim Antippen eines Ausflugsziels den besten Parkplatz im Umkreis von 800 m in OpenStreetMap. Kostenlose zählen mehr als ein kurzer Weg, private und Plätze am Straßenrand fallen weg. Steht in OpenStreetMap nichts zur Gebühr, sagt die Karte das.
- `garages` sind Parkhäuser mit einem Sensor für die freien Plätze: `name`, `short` (auf der Karte), `text` (Einfahrt), `entity`, `spaces` (alle Plätze), `at`. Grün heißt frei, Gelb unter 20 %, Rot unter 5 % oder unter 20 Plätze.
- `ride` sind feste Plätze für Park & Ride ohne Live-Zahlen: `name`, `short`, `text`, `label` (auf der Karte), `spaces`, `price` (je Stunde), `at`; `walk: true` für Plätze, von denen es zu Fuß weitergeht.

Zeichen für `places`: `tiere`, `spielplatz`, `natur`, `schwimmen`, `museum`, `burg`, `toben`, `bauernhof`, `park`, `wandern`.

**Öffnungszeiten** kennt die Karte nicht. Vor der Fahrt kurz nachsehen.

**Nach außen** geht: der auf zwei Nachkommastellen gerundete Standort an [Open-Meteo](https://open-meteo.com/) (direkt vom Browser) Start und Ziel an Waze (über die Integration in Home Assistant) sowie der Kartenausschnitt um die gezeigten Ausflugsziele an [OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/) (direkt vom Browser; die große Karte zeigt auch das Zuhause, übertragen wird davon nur der Ausschnitt). Nur mit `route: true` gehen beim Antippen eines Ziels (und mit `bike` beim Antippen von „Fahrrad“) der auf drei Nachkommastellen (etwa 100 m) gerundete Standort und das Ziel an [routing.openstreetmap.de](https://routing.openstreetmap.de/) (direkt vom Browser). Nur mit `parking: { nearby: true }` gehen beim Antippen eines Ziels dessen Koordinaten, nicht der eigene Standort, an [overpass-api.de](https://overpass-api.de/) (direkt vom Browser, der auch die Adresse der Home-Assistant-Seite ohne Pfad mitschickt); das Ergebnis bleibt 60 Tage im Browser gespeichert.

## Entwickeln

```sh
npm test                # Logik-Tests
npm run build           # dist/ha-weekend-card.js aus src/ bauen
node test/preview.mjs   # Vorschaubilder in docs/ (braucht Playwright)
```

Lizenz: [MIT](LICENSE)
