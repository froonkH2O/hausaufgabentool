# Hausaufgabentool

Eine kleine Web-App für Kinder, die man auf dem iPhone wie eine normale App auf den Home-Bildschirm legen kann.

## Funktionen

**📚 Aufgaben**
- Hausaufgaben mit Fach, Aufgabe und Abgabedatum eintragen
- Sortiert nach „Überfällig“, „Heute“, „Morgen“ …
- Abhaken, bearbeiten, löschen
- Arbeitsblätter fotografieren und den Text automatisch übernehmen (Texterkennung)

**🗣️ Vokabeln**
- Vokabelseite aus dem Buch fotografieren, die Vokabelpaare werden automatisch erkannt
- Sprachen: Englisch, Französisch, Spanisch (jeweils ↔ Deutsch)
- Abfrage in zufälliger Reihenfolge: Fremdsprache → Deutsch, Deutsch → Fremdsprache oder gemischt
- Eintippen oder „im Kopf“ (selbst bewerten)
- Falsche Vokabeln kommen nochmal dran, am Ende kann man nur die schwierigen üben
- Vorlesefunktion für die Aussprache

## Datenschutz

Alle Einträge, Fotos und Vokabeln bleiben **nur auf dem jeweiligen Gerät** gespeichert. Die Texterkennung läuft
direkt auf dem iPhone, es werden keine Fotos an Server geschickt.

Hinweis: Wird die App vom Home-Bildschirm gelöscht, sind auch die gespeicherten Daten weg.

## Auf dem iPhone installieren

1. Link in **Safari** öffnen
2. Unten auf **Teilen** (Quadrat mit Pfeil) tippen
3. **„Zum Home-Bildschirm“** wählen → **Hinzufügen**

## Technik

- Reines HTML/CSS/JavaScript, kein Build-Schritt nötig
- Offline-fähig über einen Service Worker (`sw.js`)
- Texterkennung: [Tesseract.js](https://github.com/naptha/tesseract.js) 5.1.1 (Apache-2.0), mit Sprachdaten
  unter `vendor/ocr/`
- Lokal testen: `python3 -m http.server` im Projektordner, dann http://localhost:8000 öffnen
