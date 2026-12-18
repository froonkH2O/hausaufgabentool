// Erkennt Vokabelpaare aus dem Ergebnis der Texterkennung (Wörter mit Position).
// Typische Buchseite: Spalte 1 = Fremdwort (+ Lautschrift), Spalte 2 = Deutsch,
// evtl. Spalte 3 = Beispielsatz (wird ignoriert).
(function (root) {
  const median = a => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
  const JUNK = /[\[\]{}|<>«»©®™•_~#§¥€]/;

  // data: Ergebnis der deutschen Texterkennung (gut für Umlaute)
  // foreign: optional Ergebnis mit der Fremdsprache (besser für Spalte 1)
  function parsePairs(data, foreign, opts = {}) {
    const de = toWords(data);
    const fo = foreign ? toWords(foreign) : [];
    if (!de.length && !fo.length) return [];
    const tilt = tiltOf(data) || (foreign ? tiltOf(foreign) : 0);
    const base = de.length ? de : fo;
    const h = setup(base, tilt);
    setup(fo, tilt);

    // 1) Spalten bestimmen
    const cols = findColumns(makeSegs(makeLines(base, h), h), h);
    if (!cols) return fallbackPairs(makeLines(base, h));

    // 2) Wörter beider Erkennungen zusammenführen und Spalten zuordnen
    const colIdx = w => {
      let c = -1;
      for (let i = 0; i < cols.peaks.length; i++) if (w.x0 >= cols.colX(cols.peaks[i], w.cy) - h * 1.5) c = i;
      if (c === 0 && w.x1 < cols.colX(cols.peaks[0], w.cy) - h * 1.5) c = -1; // Rand
      return c;
    };
    const words = fo.length && de.length ? mergeWords(de, fo, w => colIdx(w) === 0) : base;

    // 3) Jede Spalte für sich in Zeilen aufteilen
    const lines = [];
    for (const c of [0, 1]) {
      for (const l of makeLines(words.filter(w => colIdx(w) === c), h)) {
        // Lautschrift /.../: ab dem ersten Wort mit "/" ist der Rest der Zeile Lautschrift
        const i = l.words.findIndex(w => w.text.includes('/'));
        if (i >= 0) l.words = l.words.slice(0, i);
        if (l.words.length) lines.push({ ...l, col: c });
      }
    }

    // 4) Zeilen der beiden Spalten nebeneinanderlegen
    lines.sort((a, b) => a.cy - b.cy);
    const rows = [];
    for (const l of lines) {
      const row = rows.slice(-3).reverse().find(r => !r.parts[l.col] && Math.abs(r.cy - l.cy) < h * 0.9);
      if (row) row.parts[l.col] = l.words;
      else rows.push({ cy: l.cy, parts: { [l.col]: l.words } });
    }

    return buildPairs(rows, h, opts);
  }

  const toWords = data => (data && data.words || []).map(w => ({
    text: (w.text || '').trim(), conf: w.confidence, ...(w.bbox || {}),
  })).filter(w => w.text && !(JUNK.test(w.text) && w.text.length <= 3));

  // Schräglage der Zeilen schätzen (Foto leicht gedreht)
  function tiltOf(data) {
    const slopes = (data && data.lines || [])
      .filter(l => l.baseline && l.baseline.x1 - l.baseline.x0 > 100)
      .map(l => (l.baseline.y1 - l.baseline.y0) / (l.baseline.x1 - l.baseline.x0));
    return slopes.length >= 3 ? median(slopes) : 0;
  }
  function setup(words, tilt) {
    for (const w of words) {
      w.h = w.y1 - w.y0;
      w.cx = (w.x0 + w.x1) / 2;
      w.cy = (w.y0 + w.y1) / 2 - tilt * w.cx; // "geradegerückte" Höhe
    }
    return median(words.map(w => w.h)) || 20;
  }

  function makeLines(words, h) {
    const sorted = words.slice().sort((a, b) => a.cy - b.cy);
    const lines = [];
    for (const w of sorted) {
      const line = lines.slice(-3).find(r => Math.abs(r.cy - w.cy) < h * 0.6);
      if (line) { line.words.push(w); line.cy += (w.cy - line.cy) / line.words.length; }
      else lines.push({ cy: w.cy, words: [w] });
    }
    for (const l of lines) l.words.sort((a, b) => a.x0 - b.x0);
    return lines;
  }

  // Zeilen in Abschnitte zerlegen (große Lücken = Spaltenwechsel)
  function makeSegs(lines, h) {
    const gapMin = h * 1.3;
    const segs = [];
    for (const l of lines) {
      let cur = null;
      for (const w of l.words) {
        if (cur && w.x0 - cur.x1 < gapMin) { cur.words.push(w); cur.x1 = w.x1; }
        else { cur = { words: [w], x0: w.x0, x1: w.x1, cy: l.cy }; segs.push(cur); }
      }
    }
    return segs;
  }

  // Spalten finden: Die linken Kanten der Abschnitte liegen auf einer (schrägen) Linie.
  // Wegen der Perspektive kann jede Spalte eine eigene Neigung haben -> Spalte für Spalte suchen.
  function findColumns(segs, h) {
    if (!segs.length) return null;
    const weight = s => s.words.reduce((n, w) => n + w.text.length, 0);
    const total = segs.reduce((n, s) => n + weight(s), 0);
    const band = Math.max(8, h * 0.9);
    const ys = segs.map(s => s.cy), yMid = (Math.min(...ys) + Math.max(...ys)) / 2;
    let rest = segs.slice();
    const cols = [];
    for (let iter = 0; iter < 5 && rest.length; iter++) {
      let best = null;
      for (let b = -0.25; b <= 0.2501; b += 0.0125) {
        const hist = new Map();
        for (const s of rest) {
          const k = Math.round((s.x0 - b * (s.cy - yMid)) / band);
          hist.set(k, (hist.get(k) || 0) + weight(s));
        }
        for (const [k, v] of hist) {
          const val = v + (hist.get(k - 1) || 0) * 0.5 + (hist.get(k + 1) || 0) * 0.5;
          if (!best || val > best.val) best = { b, k, val };
        }
      }
      if (!best || best.val < total * 0.08) break;
      const at = s => s.x0 - best.b * (s.cy - yMid);
      const x = best.k * band;
      const members = rest.filter(s => Math.abs(at(s) - x) <= band * 1.5);
      const mx = median(members.map(at));
      cols.push({ b: best.b, x: mx });
      rest = rest.filter(s => Math.abs(at(s) - mx) > band * 1.5);
    }
    cols.sort((a, b) => a.x - b.x);
    const peaks = cols.filter((c, i) => i === 0 || c.x - cols[i - 1].x > h * 4);
    if (peaks.length < 2) return null;
    return { peaks, colX: (c, y) => c.x + c.b * (y - yMid) };
  }

  // Beide Erkennungen zusammenführen: In Spalte 1 gewinnt die Fremdsprache, sonst Deutsch.
  // Fehlt ein Wort in einer Erkennung oder ist es sehr unsicher, wird das andere genommen.
  function mergeWords(de, fo, isForeignCol) {
    const overlap = (a, b) => {
      const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
      const oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
      return ox > 0.5 * Math.min(a.x1 - a.x0, b.x1 - b.x0) && oy > 0.5 * Math.min(a.y1 - a.y0, b.y1 - b.y0);
    };
    const out = [];
    const used = new Set();
    for (const w of de) {
      const twin = fo.find(o => !used.has(o) && overlap(w, o));
      if (twin) used.add(twin);
      let pick = isForeignCol(w) ? (twin || w) : w;
      const other = pick === w ? twin : w;
      if (other && pick.conf < 50 && other.conf > pick.conf + 15) pick = other;
      out.push(pick);
    }
    for (const o of fo) if (!used.has(o)) out.push(o);
    return out;
  }

  function buildPairs(rows, h, opts) {
    const minConf = opts.minConf ?? 45;
    const ok = w => w.conf >= minConf || (w.text.length > 3 && w.conf >= minConf - 15);
    const pairs = [];
    let prev = null, pending = null;
    for (const r of rows) {
      const fw = (r.parts[0] || []).filter(ok), dw = (r.parts[1] || []).filter(ok);
      const f = tidy(fw.map(w => w.text).join(' '));
      const d = tidy(dw.map(w => w.text).join(' '));
      const confs = fw.concat(dw).map(w => w.conf);
      const close = prev && r.cy - prev.y < h * 2.4;

      if (f && d) {
        prev = { f, d, y: r.cy, conf: confs }; pairs.push(prev); pending = null;
      } else if (d && pending && r.cy - pending.y < h * 2.4) {
        prev = { f: pending.f, d, y: r.cy, conf: pending.conf.concat(confs) }; pairs.push(prev); pending = null;
      } else if (d && close) {
        prev.d += (/[(]$/.test(prev.d) ? '' : ', ') + d; prev.y = r.cy; prev.conf.push(...confs); // Übersetzung geht weiter
      } else if (f && !d) {
        if (close && /[,(]$/.test(prev.f)) { prev.f += ' ' + f; prev.y = r.cy; } // Wort geht weiter
        else pending = { f, y: r.cy, conf: confs };
      }
    }
    // unsichere Paare (Buchstabensalat) verwerfen
    return finish(pairs.filter(p => median(p.conf) >= (opts.minPairConf ?? 70)));
  }

  // Ohne erkennbare Spalten: Trennzeichen wie " - " oder " = " suchen
  function fallbackPairs(lines) {
    const pairs = [];
    for (const l of lines) {
      const text = l.words.map(w => w.text).join(' ');
      const m = text.match(/^(.+?)\s+[-–—=:]\s+(.+)$/);
      if (m) pairs.push({ f: tidy(m[1]), d: tidy(m[2]) });
    }
    return finish(pairs);
  }

  function finish(pairs) {
    let out = pairs
      .map(p => ({ f: cleanSide(p.f), d: cleanSide(p.d) }))
      .filter(p => letters(p.f) >= 2 && letters(p.d) >= 2);
    // Deutsch soll rechts stehen
    const de = s => (s.match(/[äöüß]|\b(der|die|das|ein|eine|sich|und|nicht|mit|zu|hier)\b/gi) || []).length;
    const l = out.reduce((n, p) => n + de(p.f), 0), r = out.reduce((n, p) => n + de(p.d), 0);
    if (l > r) out = out.map(p => ({ f: p.d, d: p.f }));
    return out;
  }
  const letters = s => (s.match(/\p{L}/gu) || []).length;
  const tidy = s => (s || '').replace(/\s+/g, ' ')
    .replace(/^[^\p{L}(]+|[^\p{L}\p{N})!?.]+$/gu, '').trim();
  const cleanSide = s => tidy(s
    .replace(/\bhier\s*[;:.,]?\s*/g, 'hier: ')   // "hier;" -> "hier:"
    .replace(/,\s*,/g, ',')
    .replace(/,?\s*hier:?\s*$/, '')             // angefangenes "hier:" am Ende
    .replace(/\s+\p{L}$/u, '')               // einzelner Buchstabe am Ende (Rauschen)
    .replace(/\s+\d+$/, '')
    .replace(/\s*[,;]\s*$/, '')
    .replace(/\s+([,;.!?)])/g, '$1')
    .replace(/\.$/, ''));

  const api = { parsePairs };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.VocabParse = api;
})(typeof window !== 'undefined' ? window : globalThis);
