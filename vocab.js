// Vokabeltrainer: Buchseiten fotografieren, Vokabeln erkennen, zufällig abfragen.
(() => {
  const { shrinkImage, recognizeData, esc, uid } = window.HA;
  const STORE_KEY = 'vokabeln.v1';

  const LANGS = {
    Englisch:    { ocr: 'eng', tts: 'en-GB', flag: '🇬🇧' },
    Französisch: { ocr: 'fra', tts: 'fr-FR', flag: '🇫🇷' },
    Spanisch:    { ocr: 'spa', tts: 'es-ES', flag: '🇪🇸' },
  };
  const langOf = l => LANGS[l] || LANGS.Englisch;

  let lists = [];
  try { lists = JSON.parse(localStorage.getItem(STORE_KEY)) || []; } catch { lists = []; }
  const save = () => localStorage.setItem(STORE_KEY, JSON.stringify(lists));
  const $ = id => document.getElementById(id);

  // ================= Übersicht =================
  function renderLists() {
    const total = lists.reduce((n, l) => n + l.pairs.length, 0);
    $('vocabSummary').textContent = lists.length
      ? `${lists.length} ${lists.length === 1 ? 'Liste' : 'Listen'} · ${total} Vokabeln`
      : 'Fotografiere eine Buchseite mit Vokabeln';
    if (!lists.length) {
      $('vocabLists').innerHTML = `<div class="empty"><div class="big">🗣️</div>
        <p>Noch keine Vokabeln.<br>Tippe unten auf <b>Neue Vokabelliste</b> und fotografiere die Vokabelseite aus deinem Buch.</p></div>`;
      return;
    }
    $('vocabLists').innerHTML = lists.slice().sort((a, b) => (b.updated || 0) - (a.updated || 0)).map(l => `
      <div class="vlist" data-id="${l.id}">
        <div class="flag">${langOf(l.lang).flag}</div>
        <button class="info" data-act="edit">
          <div class="name">${esc(l.name)}</div>
          <div class="meta">${l.pairs.length} Vokabeln${l.last ? ` · zuletzt ${l.last.right}/${l.last.total} gewusst` : ''}</div>
        </button>
        <button class="go" data-act="quiz" ${l.pairs.length ? '' : 'disabled'}>Abfragen</button>
      </div>`).join('');
  }
  $('vocabLists').addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const list = lists.find(l => l.id === b.closest('.vlist').dataset.id);
    if (!list) return;
    if (b.dataset.act === 'edit') openEditor(list); else openQuiz(list);
  });
  $('vocabAddBtn').addEventListener('click', () => openEditor());

  // ================= Editor =================
  document.body.insertAdjacentHTML('beforeend', `
    <div class="screen" id="vEditor"><div class="screen-inner">
      <div class="topbar">
        <button class="link" id="vCancel">Abbrechen</button>
        <h3 id="vTitle">Neue Vokabelliste</h3>
        <button class="link right" id="vSave">Speichern</button>
      </div>
      <div class="label">Name der Liste</div>
      <input class="field" id="vName" placeholder="z. B. Unit 4 oder Seite 182" autocomplete="off">
      <div class="label">Sprache</div>
      <div class="chips" id="vLangs">${Object.keys(LANGS).map(l =>
        `<button type="button" class="chip" data-lang="${l}">${LANGS[l].flag} ${l}</button>`).join('')}</div>

      <div class="label">Buchseite scannen</div>
      <div class="scan-box">
        <button type="button" class="camera-btn" id="vCamera">📷 Vokabelseite fotografieren</button>
        <input type="file" id="vCameraInput" accept="image/*" hidden>
        <div class="scan-status" id="vScanStatus">Tipp: Seite gerade von oben fotografieren, bei gutem Licht. Du kannst danach weitere Seiten hinzufügen.</div>
        <div class="progress" id="vScanBar" hidden><div></div></div>
      </div>

      <div class="pairs-head">
        <div class="label" id="vCount">Vokabeln</div>
        <button type="button" class="small-btn" id="vSwap">⇄ Spalten tauschen</button>
      </div>
      <div class="pair-cols"><span id="vColForeign">Englisch</span><span>Deutsch</span><span></span></div>
      <div id="vPairs"></div>
      <button type="button" class="btn add-pair" id="vAddPair">＋ Vokabel hinzufügen</button>
      <button type="button" class="btn danger" id="vDelete" style="width:100%;margin-top:28px" hidden>Liste löschen</button>
    </div></div>`);

  let editing = null;
  let edLang = 'Englisch';

  function pairRow(p = { f: '', d: '' }) {
    return `<div class="pair">
      <input value="${esc(p.f)}" data-k="f" autocomplete="off" autocapitalize="off" spellcheck="false">
      <input value="${esc(p.d)}" data-k="d" autocomplete="off" autocapitalize="off" spellcheck="false">
      <button type="button" class="del" aria-label="Vokabel entfernen">×</button></div>`;
  }
  function readPairs() {
    return [...document.querySelectorAll('#vPairs .pair')].map(r => ({
      f: r.querySelector('[data-k=f]').value.trim(),
      d: r.querySelector('[data-k=d]').value.trim(),
    }));
  }
  function setPairs(pairs) {
    $('vPairs').innerHTML = pairs.map(pairRow).join('');
    updateEditor();
  }
  function updateEditor() {
    document.querySelectorAll('#vLangs .chip').forEach(c => c.classList.toggle('sel', c.dataset.lang === edLang));
    $('vColForeign').textContent = edLang;
    const n = readPairs().filter(p => p.f && p.d).length;
    $('vCount').textContent = `Vokabeln (${n})`;
  }

  function openEditor(list) {
    editing = list || null;
    edLang = list ? list.lang : (lists[0] ? lists[0].lang : 'Englisch');
    $('vTitle').textContent = list ? 'Liste bearbeiten' : 'Neue Vokabelliste';
    $('vName').value = list ? list.name : '';
    $('vDelete').hidden = !list;
    $('vScanBar').hidden = true;
    setPairs(list ? list.pairs : []);
    $('vEditor').scrollTop = 0;
    $('vEditor').classList.add('show');
  }
  const closeEditor = () => { $('vEditor').classList.remove('show'); document.activeElement && document.activeElement.blur(); };

  $('vLangs').addEventListener('click', e => {
    const c = e.target.closest('[data-lang]');
    if (c) { edLang = c.dataset.lang; updateEditor(); }
  });
  $('vPairs').addEventListener('click', e => {
    if (e.target.closest('.del')) { e.target.closest('.pair').remove(); updateEditor(); }
  });
  $('vPairs').addEventListener('input', updateEditor);
  $('vAddPair').addEventListener('click', () => {
    $('vPairs').insertAdjacentHTML('beforeend', pairRow());
    const inputs = $('vPairs').querySelectorAll('.pair:last-child input');
    inputs[0].focus();
    updateEditor();
  });
  $('vSwap').addEventListener('click', () => setPairs(readPairs().map(p => ({ f: p.d, d: p.f }))));
  $('vCancel').addEventListener('click', closeEditor);
  $('vDelete').addEventListener('click', () => {
    if (editing && confirm(`Liste „${editing.name}“ löschen?`)) {
      lists = lists.filter(l => l.id !== editing.id);
      save(); renderLists(); closeEditor();
    }
  });
  $('vSave').addEventListener('click', () => {
    const pairs = readPairs().filter(p => p.f && p.d);
    const name = $('vName').value.trim() || `${edLang} ${new Date().toLocaleDateString('de-DE')}`;
    if (!pairs.length && !confirm('Die Liste hat noch keine Vokabeln. Trotzdem speichern?')) return;
    if (editing) Object.assign(editing, { name, lang: edLang, pairs, updated: Date.now() });
    else lists.push({ id: uid(), name, lang: edLang, pairs, updated: Date.now() });
    save(); renderLists(); closeEditor();
  });

  // ----- Scannen -----
  $('vCamera').addEventListener('click', () => $('vCameraInput').click());
  $('vCameraInput').addEventListener('change', async e => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const status = $('vScanStatus'), bar = $('vScanBar');
    $('vCamera').disabled = true;
    bar.hidden = false; bar.firstElementChild.style.width = '0';
    status.textContent = 'Texterkennung wird geladen … (beim ersten Mal kann das etwas dauern)';
    try {
      const blob = await shrinkImage(file, 2400);
      const data = await recognizeData(blob, `${langOf(edLang).ocr}+deu`, m => {
        if (m.status === 'recognizing text') {
          status.textContent = 'Vokabeln werden erkannt …';
          bar.firstElementChild.style.width = Math.round(m.progress * 100) + '%';
        }
      });
      const found = parsePairs(data);
      if (!found.length) {
        status.textContent = '😕 Keine Vokabeln erkannt. Versuch es nochmal näher dran, gerade von oben und mit mehr Licht – oder trage sie unten von Hand ein.';
      } else {
        const existing = readPairs().filter(p => p.f || p.d);
        setPairs(existing.concat(found));
        status.textContent = `✅ ${found.length} Vokabeln erkannt. Bitte kurz kontrollieren und Fehler korrigieren. Falls die Sprachen vertauscht sind: „⇄ Spalten tauschen“.`;
        if (!$('vName').value.trim()) $('vName').focus();
      }
    } catch (err) {
      status.textContent = '⚠️ ' + (err.message || 'Texterkennung fehlgeschlagen.');
    }
    bar.hidden = true;
    $('vCamera').disabled = false;
    $('vCamera').textContent = '📷 Weitere Seite fotografieren';
  });

  // Erkennt Vokabelpaare aus dem OCR-Ergebnis anhand der Spalten auf der Seite.
  function parsePairs(data) {
    let words = data.words && data.words.length ? data.words : [];
    if (!words.length && data.blocks) {
      for (const b of data.blocks) for (const p of b.paragraphs) for (const l of p.lines) words.push(...l.words);
    }
    words = words
      .map(w => ({ text: w.text.replace(/[|©®™•_]/g, '').trim(), conf: w.confidence, ...w.bbox }))
      .filter(w => w.text && /[\p{L}]/u.test(w.text) && w.conf > 25);
    if (!words.length) return [];

    const heights = words.map(w => w.y1 - w.y0).sort((a, b) => a - b);
    const h = heights[Math.floor(heights.length / 2)] || 20;

    // 1) Wörter zu Zeilen gruppieren
    words.sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1));
    const rows = [];
    for (const w of words) {
      const yc = (w.y0 + w.y1) / 2;
      const row = rows.slice(-3).find(r => Math.abs(r.yc - yc) < h * 0.55);
      if (row) { row.words.push(w); row.yc = (row.yc * (row.words.length - 1) + yc) / row.words.length; }
      else rows.push({ yc, words: [w] });
    }
    rows.forEach(r => r.words.sort((a, b) => a.x0 - b.x0));

    // 2) Spaltengrenze finden: die x-Position, an der die meisten Zeilen eine große Lücke haben
    const minGap = h * 1.2;
    const gaps = [];
    for (const r of rows) {
      const g = [];
      for (let i = 1; i < r.words.length; i++) {
        const a = r.words[i - 1].x1, b = r.words[i].x0;
        if (b - a > minGap) g.push([a, b]);
      }
      gaps.push(g);
    }
    const maxX = Math.max(...words.map(w => w.x1));
    const step = Math.max(2, maxX / 300);
    let best = -1, bestCount = 0, bestEnd = -1;
    for (let x = 0; x < maxX; x += step) {
      const c = gaps.reduce((n, g) => n + (g.some(([a, b]) => a < x && x < b) ? 1 : 0), 0);
      if (c > bestCount) { bestCount = c; best = bestEnd = x; }
      else if (c === bestCount && bestEnd === x - step) bestEnd = x;
    }
    if (best >= 0) best = (best + bestEnd) / 2; // Mitte des Bereichs
    const multiRows = rows.filter(r => r.words.length > 1).length;
    const useBoundary = best >= 0 && bestCount >= Math.max(2, multiRows * 0.3);

    // 3) Zeilen in links/rechts aufteilen
    const pairs = [];
    let prev = null;
    for (const r of rows) {
      const text = r.words.map(w => w.text).join(' ');
      let left, right;
      const sep = text.match(/^(.+?)\s+[-–—=]\s+(.+)$/);
      if (useBoundary) {
        // Spalten erkannt: Überschriften (alles auf einer Seite) werden so automatisch übersprungen
        const lw = r.words.filter(w => (w.x0 + w.x1) / 2 < best);
        const rw = r.words.filter(w => (w.x0 + w.x1) / 2 >= best);
        if (lw.length && rw.length && rw[0].x0 - lw[lw.length - 1].x1 < minGap * 0.8) {
          left = text; right = ''; // keine echte Spaltenlücke, z. B. eine Überschrift
        } else {
          left = lw.map(w => w.text).join(' ');
          right = rw.map(w => w.text).join(' ');
        }
      } else if (sep) { left = sep[1]; right = sep[2]; }
      else {
        // keine klare Spalte: größte Lücke in der Zeile nehmen
        let gi = -1, gw = minGap;
        for (let i = 1; i < r.words.length; i++) {
          const d = r.words[i].x0 - r.words[i - 1].x1;
          if (d > gw) { gw = d; gi = i; }
        }
        if (gi > 0) {
          left = r.words.slice(0, gi).map(w => w.text).join(' ');
          right = r.words.slice(gi).map(w => w.text).join(' ');
        } else { left = text; right = ''; }
      }
      left = tidy(left); right = tidy(right);
      const yTop = Math.min(...r.words.map(w => w.y0));
      if (left && right) {
        prev = { f: left, d: right, yBottom: Math.max(...r.words.map(w => w.y1)) };
        pairs.push(prev);
      } else if (prev && yTop - prev.yBottom < h * 0.9) {
        // Fortsetzung der vorigen Vokabel in der nächsten Zeile
        if (left) prev.f += ' ' + left; else prev.d += ' ' + right;
        prev.yBottom = Math.max(...r.words.map(w => w.y1));
      } else {
        prev = null; // vermutlich Überschrift o. Ä.
      }
    }
    let result = pairs.map(({ f, d }) => ({ f, d }));

    // 4) Deutsch soll rechts stehen
    const de = s => (s.match(/[äöüß]|\b(der|die|das|ein|eine|sich|und|nicht|mit|zu)\b/gi) || []).length;
    const leftDe = result.reduce((n, p) => n + de(p.f), 0);
    const rightDe = result.reduce((n, p) => n + de(p.d), 0);
    if (leftDe > rightDe) result = result.map(p => ({ f: p.d, d: p.f }));
    return result;
  }
  const tidy = s => (s || '').replace(/\s+/g, ' ').replace(/^[^\p{L}(]+|[^\p{L}\p{N})!?.]+$/gu, '').trim();

  // ================= Abfrage =================
  document.body.insertAdjacentHTML('beforeend', `
    <div class="screen" id="vQuiz"><div class="screen-inner">
      <div class="topbar">
        <button class="link" id="qClose">Beenden</button>
        <h3 id="qTitle"></h3>
        <span class="link right" id="qCounter"></span>
      </div>
      <div id="qBody"></div>
    </div></div>`);

  let quiz = null;
  const QUIZ_PREF = 'vokabeln.quizPrefs';
  let prefs = { dir: 'f2d', mode: 'type' };
  try { prefs = Object.assign(prefs, JSON.parse(localStorage.getItem(QUIZ_PREF))); } catch {}

  function openQuiz(list) {
    quiz = { list };
    $('qTitle').textContent = list.name;
    $('qCounter').textContent = '';
    renderSetup();
    $('vQuiz').scrollTop = 0;
    $('vQuiz').classList.add('show');
  }
  $('qClose').addEventListener('click', () => {
    if (quiz && quiz.queue && quiz.queue.length && !confirm('Abfrage wirklich beenden?')) return;
    $('vQuiz').classList.remove('show');
    window.speechSynthesis && speechSynthesis.cancel();
    quiz = null;
  });

  function renderSetup() {
    const l = quiz.list.lang;
    const chip = (group, val, label) =>
      `<button type="button" class="chip${prefs[group] === val ? ' sel' : ''}" data-${group}="${val}">${label}</button>`;
    $('qBody').innerHTML = `
      <div class="setup-group"><div class="label">Abfragerichtung</div><div class="chips">
        ${chip('dir', 'f2d', `${langOf(l).flag} ${l} → Deutsch`)}
        ${chip('dir', 'd2f', `Deutsch → ${langOf(l).flag} ${l}`)}
        ${chip('dir', 'mix', '🔀 Gemischt')}
      </div></div>
      <div class="setup-group"><div class="label">Wie willst du antworten?</div><div class="chips">
        ${chip('mode', 'type', '⌨️ Eintippen')}
        ${chip('mode', 'think', '💭 Im Kopf (selbst bewerten)')}
      </div></div>
      <div class="quiz-actions">
        <button class="btn primary" id="qStart">Los geht's! (${quiz.list.pairs.length} Vokabeln)</button>
      </div>`;
  }

  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function startQuiz(pairs) {
    quiz.all = pairs;
    quiz.queue = shuffle(pairs.map((p, i) => ({
      p, dir: prefs.dir === 'mix' ? (Math.random() < 0.5 ? 'f2d' : 'd2f') : prefs.dir, tries: 0, key: i,
    })));
    quiz.total = pairs.length;
    quiz.firstTry = 0;
    quiz.done = 0;
    quiz.wrong = new Map();
    nextQuestion();
  }

  function speak(text, lang) {
    if (!window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/\(.*?\)/g, ''));
    u.lang = lang; u.rate = 0.9;
    speechSynthesis.speak(u);
  }

  function nextQuestion() {
    if (!quiz.queue.length) return renderResult();
    const q = quiz.cur = quiz.queue[0];
    const l = quiz.list.lang;
    const fromForeign = q.dir === 'f2d';
    const prompt = fromForeign ? q.p.f : q.p.d;
    const fromLabel = fromForeign ? `${langOf(l).flag} ${l}` : '🇩🇪 Deutsch';
    const toLabel = fromForeign ? 'Deutsch' : l;
    $('qCounter').textContent = `${quiz.done + 1}/${quiz.total}`;
    $('qBody').innerHTML = `
      <div class="quiz-progress"><div style="width:${(quiz.done / quiz.total) * 100}%"></div></div>
      <div class="card">
        <div class="from">${fromLabel}${q.tries ? ' · nochmal' : ''}</div>
        <div class="word">${esc(prompt)}</div>
        <button class="speak" id="qSpeak">🔊 Vorlesen</button>
        <div class="answer" id="qAnswer">
          ${prefs.mode === 'type'
            ? `<input id="qInput" placeholder="Auf ${toLabel} …" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go">`
            : ''}
        </div>
        <div id="qFeedback"></div>
      </div>
      <div class="quiz-actions" id="qActions">
        ${prefs.mode === 'type'
          ? `<button class="btn primary" id="qCheck">Prüfen</button>
             <button class="btn plain" id="qSkip">Weiß ich nicht</button>`
          : `<button class="btn primary" id="qReveal">Lösung zeigen</button>`}
      </div>`;
    const input = $('qInput');
    if (input) input.focus();
  }

  function showFeedback(ok, note) {
    const q = quiz.cur;
    const sol = q.dir === 'f2d' ? q.p.d : q.p.f;
    $('qFeedback').innerHTML = `<div class="feedback ${ok ? 'ok' : 'bad'}">
      ${ok ? '✅ Richtig!' : '❌ Leider falsch. Richtig ist:'}
      ${ok && !note ? '' : `<div class="sol">${esc(sol)}</div>`}
      ${note ? `<div class="note">${esc(note)}</div>` : ''}</div>`;
  }

  function grade(ok) {
    const q = quiz.queue.shift();
    if (ok) {
      quiz.done++;
      if (q.tries === 0) quiz.firstTry++;
    } else {
      q.tries++;
      quiz.wrong.set(q.key, q.p);
      // später nochmal fragen (nicht direkt als Nächstes)
      const pos = Math.min(quiz.queue.length, 2 + Math.floor(Math.random() * 3));
      quiz.queue.splice(pos, 0, q);
    }
    nextQuestion();
  }

  $('qBody').addEventListener('click', e => {
    const id = e.target.closest('button') && e.target.closest('button').id;
    if (!id || !quiz) return;
    if (id === 'qStart') return startQuiz(quiz.list.pairs.slice());
    if (id === 'qAgain') return startQuiz(quiz.list.pairs.slice());
    if (id === 'qTricky') return startQuiz([...quiz.wrong.values()]);
    if (id === 'qDone') return $('qClose').click();
    const q = quiz.cur;
    if (id === 'qSpeak') {
      const fromForeign = q.dir === 'f2d';
      return speak(fromForeign ? q.p.f : q.p.d, fromForeign ? langOf(quiz.list.lang).tts : 'de-DE');
    }
    if (id === 'qCheck') return check();
    if (id === 'qSkip') { answered(false); return; }
    if (id === 'qReveal') {
      const sol = q.dir === 'f2d' ? q.p.d : q.p.f;
      $('qFeedback').innerHTML = `<div class="feedback"><div class="note">Lösung</div><div class="sol">${esc(sol)}</div></div>`;
      $('qActions').innerHTML = `<div class="row">
        <button class="btn bad" id="qNo">❌ Nicht gewusst</button>
        <button class="btn ok" id="qYes">✅ Gewusst</button></div>`;
      return;
    }
    if (id === 'qYes') return grade(true);
    if (id === 'qNo') return grade(false);
    if (id === 'qNext') return grade(quiz.lastOk);
    if (id === 'qOverride') return grade(true);
  });
  $('qBody').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if ($('qCheck')) check();
    else if ($('qNext')) $('qNext').click();
  });
  $('qBody').addEventListener('click', e => {
    const c = e.target.closest('[data-dir],[data-mode]');
    if (!c) return;
    if (c.dataset.dir) prefs.dir = c.dataset.dir;
    if (c.dataset.mode) prefs.mode = c.dataset.mode;
    localStorage.setItem(QUIZ_PREF, JSON.stringify(prefs));
    renderSetup();
  });

  function check() {
    const q = quiz.cur;
    const input = $('qInput');
    const given = input.value;
    if (!given.trim()) { input.focus(); return; }
    const sol = q.dir === 'f2d' ? q.p.d : q.p.f;
    const res = compare(given, sol);
    input.disabled = true;
    answered(res.ok, res.note);
  }

  function answered(ok, note) {
    quiz.lastOk = ok;
    showFeedback(ok, note);
    $('qActions').innerHTML = ok
      ? `<button class="btn ok" id="qNext">Weiter</button>`
      : `<button class="btn primary" id="qNext">Weiter</button>
         ${$('qInput') && $('qInput').value.trim() ? '<button class="btn plain" id="qOverride">Ich hatte doch recht</button>' : ''}`;
    const q = quiz.cur;
    if (q.dir === 'd2f') speak(q.p.f, langOf(quiz.list.lang).tts); // richtige Aussprache hören
    setTimeout(() => $('qNext') && $('qNext').focus(), 0);
  }

  // ----- Antwort vergleichen (kindgerecht großzügig) -----
  const ARTICLES = /^(der|die|das|den|dem|ein|eine|the|a|an|to|le|la|les|l'|un|une|des|el|los|las|lo|una|unos|unas)\s+/i;
  const norm = s => s.toLowerCase()
    .replace(/[’`´]/g, "'")
    .replace(/[.,!?;:"„“”«»¡¿]/g, ' ')
    .replace(/\s+/g, ' ').trim();
  const noArticle = s => s.replace(/^l'/, '').replace(ARTICLES, '').trim();
  const noAccents = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function variants(sol) {
    // "(sich) freuen; froh sein" -> ["sich freuen", "freuen", "froh sein"]
    const out = new Set();
    for (const part of sol.split(/[;,/]|\boder\b|\bor\b/)) {
      const p = norm(part);
      if (!p) continue;
      out.add(norm(p.replace(/[()]/g, '')));
      out.add(norm(p.replace(/\(.*?\)/g, '')));
    }
    out.add(norm(sol.replace(/[()]/g, '')));
    return [...out].filter(Boolean);
  }
  function lev(a, b) {
    const m = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) m[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return m[a.length][b.length];
  }
  function compare(given, sol) {
    const g = norm(given);
    const vs = variants(sol);
    if (vs.includes(g)) return { ok: true };
    if (vs.some(v => noArticle(v) === noArticle(g))) return { ok: true, note: 'Achte auf den Artikel bzw. das „to“.' };
    if (vs.some(v => noAccents(noArticle(v)) === noAccents(noArticle(g)))) return { ok: true, note: 'Fast! Achte auf die Akzente.' };
    if (vs.some(v => { const a = noArticle(v), b = noArticle(g); return a.length >= 5 && lev(a, b) === 1; }))
      return { ok: true, note: 'Kleiner Tippfehler – zählt trotzdem.' };
    return { ok: false };
  }

  function renderResult() {
    const { firstTry, total } = quiz;
    quiz.list.last = { right: firstTry, total, at: Date.now() };
    save(); renderLists();
    const ratio = total ? firstTry / total : 0;
    const emoji = ratio === 1 ? '🏆' : ratio >= 0.8 ? '🎉' : ratio >= 0.5 ? '👍' : '💪';
    const msg = ratio === 1 ? 'Perfekt, alles gewusst!' : ratio >= 0.8 ? 'Super gemacht!' : ratio >= 0.5 ? 'Gut, weiter so!' : 'Dranbleiben, das wird!';
    const tricky = [...quiz.wrong.values()];
    $('qCounter').textContent = '';
    $('qBody').innerHTML = `
      <div class="quiz-progress"><div style="width:100%"></div></div>
      <div class="result">
        <div class="big">${emoji}</div>
        <h2>${msg}</h2>
        <div class="subtitle">${firstTry} von ${total} beim ersten Versuch gewusst</div>
      </div>
      ${tricky.length ? `<div class="label">Diese waren schwierig</div>
        <div class="tricky">${tricky.map(p => `<div><span>${esc(p.f)}</span><span>${esc(p.d)}</span></div>`).join('')}</div>` : ''}
      <div class="quiz-actions">
        ${tricky.length ? `<button class="btn primary" id="qTricky">Nur die schwierigen üben (${tricky.length})</button>` : ''}
        <button class="btn${tricky.length ? '' : ' primary'}" id="qAgain">Alle nochmal</button>
        <button class="btn plain" id="qDone">Fertig</button>
      </div>`;
    quiz.queue = [];
  }

  renderLists();
})();
