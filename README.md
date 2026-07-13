# Eignungstest-Plattform

Eine schlanke, erweiterbare Plattform für Eignungstests in der IT-Ausbildung.
Die Anwendung ist ein **generischer Test-Runner**: Inhalte kommen aus **JSON-Dateien**,
neue Tests und sogar neue Fragetypen lassen sich **ohne Umbau der Programmlogik** ergänzen.

Läuft vollständig im Browser – **ohne Backend, ohne Tracking, ohne Datenübertragung**.
Mitgeliefert ist der Test **FISI · Systemintegration** (`data/fisi.json`, 24 Aufgaben).

---

## Ablauf

```
Übersicht (Kacheln)  →  Prüfer-Login  →  Bewerberdaten  →  Test  →  Ergebnisbericht (Druck/PDF)
```

- **Übersicht:** liest alle Tests aus `data/tests.json` und zeigt sie als Kacheln
  (verfügbare + „in Vorbereitung").
- **Prüfer-Login:** einfacher Passcode-Riegel, damit nicht jeder Tests startet.
- **Bewerberdaten:** Vorname, Nachname, Datum, Stelle – erscheinen im Bericht.
- **Test:** sechs Fragetypen, objektive Aufgaben werden automatisch bewertet.
- **Bericht:** Bewerber, Datum, Test, Punkte, Prozent, Bearbeitungszeit, falsche/offene
  Aufgaben, Gesamtauswertung – druckbar / als PDF.

> **Wichtig – Grenzen des Prüfer-Riegels:** Da alles im Browser läuft (statische Seite),
> ist die Anmeldung **kein echter Zugriffsschutz**, sondern nur ein Riegel gegen
> zufälligen Zugriff. Wer den Quelltext liest, kommt vorbei. Für echten Schutz das
> Repository **privat** halten oder später ein Backend ergänzen.
> Ebenso ist der Test eine *Standortbestimmung*, kein rechtssicherer Prüfungsersatz –
> die offenen Aufgaben bewertet ein Prüfer.

---

## Starten

Weil die Inhalte per `fetch()` aus JSON geladen werden, muss die Seite über **HTTP**
laufen – **nicht** per Doppelklick (`file://`) öffnen.

**Lokal** (im Projektordner):

```bash
python3 -m http.server 8000
# dann: http://localhost:8000/
```

**GitHub Pages:** Ordnerinhalt ins Repo laden → *Settings → Pages* →
*Deploy from a branch*, Branch `main`, Ordner `/ (root)`. Danach läuft alles automatisch.

---

## Prüfer-Passcode ändern

Der Passcode wird als **SHA-256-Hash** in `data/config.json` (`auth.sha256`) gespeichert.
**Standard-Passcode: `pruefer`.**

Neuen Passcode setzen – Hash im Browser erzeugen (DevTools-Konsole, F12):

```js
crypto.subtle.digest("SHA-256", new TextEncoder().encode("MEIN-NEUER-CODE"))
  .then(b => console.log([...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")));
```

Den ausgegebenen Hash in `data/config.json` bei `auth.sha256` eintragen.
(Alternativ ohne Hash: `"passcode": "klartext"` – einfacher, aber im Klartext sichtbar.)

---

## Weitere Tests hinzufügen (Linux, Windows, Netzwerke …)

1. Neue Datei `data/linux.json` anlegen (Aufbau siehe unten).
2. In `data/tests.json` einen Eintrag ergänzen und `"available": true` setzen:

   ```json
   { "id":"linux", "file":"linux.json", "available":true,
     "title":"Linux", "subtitle":"Grundlagen & CLI",
     "description":"…", "icon":"LX", "accent":"#22B8CF" }
   ```

Fertig – die Kachel erscheint automatisch. Bewertung, Prozentanzeige, Bericht und
Design gelten für jeden Test ohne Codeänderung.

---

## Aufbau einer Test-JSON

```jsonc
{
  "id": "fisi",
  "kicker": "Eignungstest · Systemintegration",
  "title": "Fachinformatiker/in",
  "titleAccent": "für Systemintegration",
  "intro": "…",
  "minutes": "~30",
  "sections": [ { "key":"A", "name":"IT-Grundlagen & Hardware", "blurb":"…" } ],
  "items": [ /* Aufgaben */ ]
}
```

### Fragetypen (`items[]`)

Gemeinsam: `teil` (= section.key), `code` (eindeutig), `type`, `title`, `q`.

```jsonc
{ "type":"single",  "options":[…], "correct":2, "expl":"…" }        // eine richtig (0-basiert)
{ "type":"multi",   "options":[…], "correct":[0,1,3], "expl":"…" }  // mehrere richtig
{ "type":"numeric", "inputs":[{"label":"a) …","accept":["40"],"ph":"…"},
                              {"label":"Bonus","accept":["1"],"bonus":true}], "expl":"…" }
{ "type":"match",   "descs":["…","…"], "terms":[{"t":"Begriff","c":2}], "expl":"…" }  // c 1-basiert
{ "type":"fill",    "bank":["Router","Switch"], "parts":["Ein ", " …"],
                    "blanks":["Router"], "expl":"…" }                // Lücken = parts.length-1
{ "type":"text",    "prompt":"…", "model":"Musterlösung" }          // nicht auto-bewertet
                                                                     // "noModel":true = reiner Freitext
```

### Optionale Felder (für Zukunftssicherheit)

- `"image": "assets/bild.png"` und optional `"imageAlt": "…"` – Bild in Frage & Bericht.
- `"level": "leicht" | "mittel" | "schwer"` – Schwierigkeits-Badge.
- `"learn": "https://…"` **oder** `{ "url":"…", "label":"…" }` – **OpenLearn-Verweis**:
  Bei falsch/offen beantworteten Fragen erscheint im Bericht ein Link „Passende
  Lerneinheit öffnen". So verknüpfen sich Test und OpenLearn, bleiben aber getrennte
  Projekte auf gleicher Basis (HTML/CSS/JS/JSON, GitHub Pages).

---

## Neuen Fragetyp ergänzen (ohne Umbau)

Fragetypen sind in `js/questionTypes.js` als **Registry** (`QTYPES`) gekapselt. Ein neuer
Typ = ein neuer Eintrag mit `init / render / isComplete / score / review`. Die restliche
Logik (`app.js`) bleibt unberührt.

---

## Projektstruktur

```
eignungstest/
├── index.html
├── css/
│   └── styles.css        Design (dunkles Theme, Druck-Layout, Komponenten)
├── js/
│   ├── util.js           Hilfsfunktionen (Escaping, Zeit, SHA-256 …)
│   ├── questionTypes.js  Registry der Fragetypen  ← neue Typen hier
│   └── app.js            Controller (Flow, Bewertung, Bericht)
├── data/
│   ├── config.json       Plattform-Titel, Prüfer-Hash, OpenLearn-Basis-URL
│   ├── tests.json        Manifest – listet alle Tests
│   └── fisi.json         Test „FISI · Systemintegration"  ← Inhalte pflegen
└── README.md
```

## Technik

Reines HTML/CSS/JavaScript (Vanilla), keine Frameworks/Abhängigkeiten, keine Cookies.
Barrierearm: Tastatur (Ziffern 1–8, Enter, ←), sichtbarer Fokus, `prefers-reduced-motion`.
Inhalte werden zur Laufzeit aus JSON geladen (`fetch`); der Prüfer-Login nutzt
`crypto.subtle` (verfügbar über https bzw. http://localhost).
