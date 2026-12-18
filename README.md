# Vokabeltrainer (Hausaufgabentool)

Eine Web-App für Kinder: Vokabelseite aus dem Schulbuch fotografieren, und die App fragt die Vokabeln ab.
Man kann sie auf dem iPhone wie eine normale App auf den Home-Bildschirm legen.

**Link:** https://froonkh2o.github.io/hausaufgabentool/

## So funktioniert's

1. **Neue Vokabelliste** → Sprache wählen (Englisch, Französisch oder Spanisch)
2. **📷 Vokabelseite fotografieren**
3. Rahmen so ziehen, dass nur **Spalte 1 (Wort) und Spalte 2 (Übersetzung)** drin sind → **Erkennen**
4. Erkannte Vokabeln kurz prüfen, ggf. korrigieren → **Speichern**
5. **Abfragen**: zufällige Reihenfolge, Fremdsprache → Deutsch, Deutsch → Fremdsprache oder gemischt
   - ⌨️ Eintippen, 🎤 Sprechen (falls das Gerät es unterstützt) oder 💭 im Kopf
   - Falsche Vokabeln kommen nochmal dran, am Ende kann man nur die schwierigen üben
   - 🔊 Vorlesen für die Aussprache

Die Texterkennung ignoriert Lautschrift (`/.../`) und die Spalte mit Beispielsätzen.

## Datenschutz

Alle Vokabellisten bleiben **nur auf dem jeweiligen Gerät**. Die Texterkennung läuft direkt auf dem iPhone,
es werden keine Fotos an Server geschickt. (Die Spracheingabe nutzt die Spracherkennung von Apple.)

Hinweis: Wird die App vom Home-Bildschirm gelöscht, sind auch die gespeicherten Listen weg.

## Auf dem iPhone installieren

1. Link in **Safari** öffnen
2. Unten auf **Teilen** (Quadrat mit Pfeil) tippen
3. **„Zum Home-Bildschirm“** wählen → **Hinzufügen**

## Technik

- Reines HTML/CSS/JavaScript, kein Build-Schritt; wird über GitHub Pages (Branch `main`) ausgeliefert
- `vocab.js`: Oberfläche (Listen, Scannen, Zuschneiden, Abfrage)
- `vocab-parse.js`: erkennt die Spalten auf der Buchseite (auch bei schräg fotografierten Seiten)
  und bildet die Vokabelpaare; die Seite wird zweimal erkannt (Deutsch + Fremdsprache) für bessere Umlaute
- Offline-fähig über einen Service Worker (`sw.js`) – bei Änderungen die Versionsnummer dort erhöhen
- Texterkennung: [Tesseract.js](https://github.com/naptha/tesseract.js) 5.1.1 (Apache-2.0) mit Sprachdaten unter `vendor/ocr/`
- Lokal testen: `python3 -m http.server` im Projektordner, dann http://localhost:8000 öffnen
