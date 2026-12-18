// Vokabeltrainer: Buchseiten fotografieren, Vokabeln erkennen, zufällig abfragen.
(() => {
  const { recognizeData, esc, uid } = window.HA;
  const STORE_KEY = 'vokabeln.v1';

  const LANGS = {
    Englisch:    { ocr: 'eng', tts: 'en-GB', flag: '🇬🇧' },
    Französisch: { ocr: 'fra', tts: 'fr-FR', flag: '🇫🇷' },
    Spanisch:    { ocr: 'spa', tts: 'es-ES', flag: '🇪🇸' },
  };
  const langOf = l => LANGS[l] || LANGS.Englisch;
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

  let lists = [];
  try { lists = JSON.parse(localStorage.getItem(STORE_KEY)) || []; } catch { lists = []; }
  const save = () => localStorage.setItem(STORE_KEY, JSON.stringify(lists));
  const $ = id => document.getElementById(id);

  // ================= Übersicht =================
  function renderLists() {
    const total = lists.reduce((n, l) => n + l.pairs.length, 0);
    $('vocabSummary').textContent = lists.length
      ? `${lists.length} ${lists.length === 1 ? 'Liste' : 'Listen'} · ${total} Vokabeln`
      : 'Buchseite fotografieren und abfragen lassen';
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
        <div class="scan-status" id="vScanStatus"></div>
        <div class="progress" id="vScanBar" hidden><div></div></div>
      </div>

      <div class="pairs-head">
        <div class="label" id="vCount">Vokabeln</div>
        <button type="button" class="small-btn" id="vSwap">⇄ Spalten tauschen</button>
      </div>
      <div class="pair-cols"><span id="vColForeign">Fremdsprache</span><span>Deutsch</span><span></span></div>
      <div id="vPairs"></div>
      <button type="button" class="btn add-pair" id="vAddPair">＋ Vokabel hinzufügen</button>
      <button type="button" class="btn danger" id="vDelete" style="width:100%;margin-top:28px" hidden>Liste löschen</button>
    </div></div>`);

  const SCAN_TIP = 'Tipp: Seite gerade von oben fotografieren, bei gutem Licht und ohne Schatten.';
  let editing = null;
  let edLang = null;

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
    $('vColForeign').textContent = edLang || 'Fremdsprache';
    const n = readPairs().filter(p => p.f && p.d).length;
    $('vCount').textContent = `Vokabeln (${n})`;
  }

  function openEditor(list) {
    editing = list || null;
    edLang = list ? list.lang : null; // bewusst nichts vorauswählen
    $('vTitle').textContent = list ? 'Liste bearbeiten' : 'Neue Vokabelliste';
    $('vName').value = list ? list.name : '';
    $('vDelete').hidden = !list;
    $('vScanBar').hidden = true;
    $('vCamera').textContent = '📷 Vokabelseite fotografieren';
    $('vScanStatus').textContent = SCAN_TIP;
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
    $('vPairs').querySelector('.pair:last-child input').focus();
    updateEditor();
  });
  $('vSwap').addEventListener('click', () => setPairs(readPairs().map(p => ({ f: p.d, d: p.f }))));
  $('vCancel').addEventListener('click', () => {
    if (!editing && readPairs().some(p => p.f || p.d) && !confirm('Liste nicht speichern?')) return;
    closeEditor();
  });
  $('vDelete').addEventListener('click', () => {
    if (editing && confirm(`Liste „${editing.name}“ löschen?`)) {
      lists = lists.filter(l => l.id !== editing.id);
      save(); renderLists(); closeEditor();
    }
  });
  $('vSave').addEventListener('click', () => {
    if (!edLang) { alert('Bitte wähle zuerst die Sprache aus.'); return; }
    const pairs = readPairs().filter(p => p.f && p.d);
    const name = $('vName').value.trim() || `${edLang} ${new Date().toLocaleDateString('de-DE')}`;
    if (!pairs.length && !confirm('Die Liste hat noch keine Vokabeln. Trotzdem speichern?')) return;
    if (editing) Object.assign(editing, { name, lang: edLang, pairs, updated: Date.now() });
    else lists.push({ id: uid(), name, lang: edLang, pairs, updated: Date.now() });
    save(); renderLists(); closeEditor();
  });

  // ================= Foto: drehen und zuschneiden =================
  document.body.insertAdjacentHTML('beforeend', `
    <div class="screen crop-screen" id="vCrop"><div class="screen-inner">
      <div class="topbar">
        <button class="link" id="cCancel">Abbrechen</button>
        <h3>Bereich wählen</h3>
        <button class="link right" id="cOk">Erkennen</button>
      </div>
      <p class="crop-hint">Zieh an den Ecken, sodass nur <b>die Vokabeln und ihre Übersetzung</b> im Rahmen sind. Beispielsätze und Bilder dürfen draußen bleiben.</p>
      <div class="crop-wrap" id="cWrap">
        <img id="cImg" alt="Foto der Buchseite">
        <div class="crop-box" id="cBox">
          <span class="h" data-h="nw"></span><span class="h" data-h="ne"></span>
          <span class="h" data-h="sw"></span><span class="h" data-h="se"></span>
        </div>
      </div>
      <div class="row" style="margin-top:14px">
        <button class="btn" id="cRotate">↻ Drehen</button>
        <button class="btn" id="cAll">Ganze Seite</button>
      </div>
    </div></div>`);

  let srcCanvas = null;                  // Foto in richtiger Ausrichtung
  let crop = { x: 0, y: 0, w: 1, h: 1 }; // Ausschnitt in Anteilen (0..1)

  function loadPhoto(file, max = 3000) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        // <img> berücksichtigt die Drehung aus den Foto-Infos (EXIF), so wie das Foto auch angezeigt wird
        const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * scale);
        c.height = Math.round(img.naturalHeight * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Das Foto konnte nicht geöffnet werden.')); };
      img.src = url;
    });
  }
  function rotate90(c) {
    const r = document.createElement('canvas');
    r.width = c.height; r.height = c.width;
    const g = r.getContext('2d');
    g.translate(r.width, 0); g.rotate(Math.PI / 2); g.drawImage(c, 0, 0);
    return r;
  }
  function showCropImage() {
    $('cImg').src = srcCanvas.toDataURL('image/jpeg', 0.8);
    drawCrop();
  }
  function drawCrop() {
    const b = $('cBox').style;
    b.left = crop.x * 100 + '%'; b.top = crop.y * 100 + '%';
    b.width = crop.w * 100 + '%'; b.height = crop.h * 100 + '%';
  }
  const fullCrop = () => ({ x: 0.02, y: 0.02, w: 0.96, h: 0.96 });

  let cropResolve = null;
  function askCrop(canvas) {
    srcCanvas = canvas;
    crop = fullCrop();
    showCropImage();
    $('vCrop').scrollTop = 0;
    $('vCrop').classList.add('show');
    return new Promise(res => { cropResolve = res; });
  }
  function endCrop(result) {
    $('vCrop').classList.remove('show');
    const r = cropResolve; cropResolve = null;
    r && r(result);
  }
  $('cCancel').addEventListener('click', () => endCrop(null));
  $('cRotate').addEventListener('click', () => {
    srcCanvas = rotate90(srcCanvas);
    crop = { x: 1 - crop.y - crop.h, y: crop.x, w: crop.h, h: crop.w };
    showCropImage();
  });
  $('cAll').addEventListener('click', () => { crop = fullCrop(); drawCrop(); });
  $('cOk').addEventListener('click', () => {
    const c = document.createElement('canvas');
    const sx = Math.round(crop.x * srcCanvas.width), sy = Math.round(crop.y * srcCanvas.height);
    c.width = Math.max(1, Math.round(crop.w * srcCanvas.width));
    c.height = Math.max(1, Math.round(crop.h * srcCanvas.height));
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(srcCanvas, sx, sy, c.width, c.height, 0, 0, c.width, c.height);
    endCrop(c);
  });

  // Ecken und Rahmen verschieben (Finger oder Maus)
  let drag = null;
  $('cWrap').addEventListener('pointerdown', e => {
    const handle = e.target.closest('[data-h]');
    const inBox = e.target.closest('#cBox');
    if (!handle && !inBox) return;
    e.preventDefault();
    const r = $('cWrap').getBoundingClientRect();
    drag = { mode: handle ? handle.dataset.h : 'move', sx: e.clientX, sy: e.clientY, start: { ...crop }, W: r.width, H: r.height };
    $('cWrap').setPointerCapture(e.pointerId);
  });
  $('cWrap').addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = (e.clientX - drag.sx) / drag.W, dy = (e.clientY - drag.sy) / drag.H;
    const s = drag.start, min = 0.08;
    let { x, y, w, h } = s;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    if (drag.mode === 'move') {
      x = clamp(s.x + dx, 0, 1 - s.w); y = clamp(s.y + dy, 0, 1 - s.h);
    } else {
      if (drag.mode.includes('w')) { x = clamp(s.x + dx, 0, s.x + s.w - min); w = s.x + s.w - x; }
      if (drag.mode.includes('e')) { w = clamp(s.w + dx, min, 1 - s.x); }
      if (drag.mode.includes('n')) { y = clamp(s.y + dy, 0, s.y + s.h - min); h = s.y + s.h - y; }
      if (drag.mode.includes('s')) { h = clamp(s.h + dy, min, 1 - s.y); }
    }
    crop = { x, y, w, h };
    drawCrop();
  });
  const stopDrag = () => { drag = null; };
  $('cWrap').addEventListener('pointerup', stopDrag);
  $('cWrap').addEventListener('pointercancel', stopDrag);

  // ================= Scannen =================
  $('vCamera').addEventListener('click', () => {
    if (!edLang) { alert('Bitte wähle zuerst die Sprache aus (Englisch, Französisch oder Spanisch).'); return; }
    $('vCameraInput').click();
  });
  $('vCameraInput').addEventListener('change', async e => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const status = $('vScanStatus'), bar = $('vScanBar');
    let image;
    try {
      image = await askCrop(await loadPhoto(file));
    } catch (err) {
      status.textContent = '⚠️ ' + err.message;
      return;
    }
    if (!image) return;

    $('vCamera').disabled = true;
    bar.hidden = false;
    const setBar = p => { bar.firstElementChild.style.width = Math.round(p * 100) + '%'; };
    setBar(0);
    try {
      // Zwei Durchgänge: Deutsch (für Umlaute) und die Fremdsprache (für die erste Spalte)
      status.textContent = 'Texterkennung wird geladen … (beim ersten Mal kann das etwas dauern)';
      const deData = await recognizeData(image, 'deu', m => {
        if (m.status === 'recognizing text') { status.textContent = 'Deutsche Wörter werden erkannt …'; setBar(m.progress / 2); }
      });
      const foData = await recognizeData(image, langOf(edLang).ocr, m => {
        if (m.status === 'recognizing text') { status.textContent = `Wörter auf ${edLang} werden erkannt …`; setBar(0.5 + m.progress / 2); }
      });
      const found = window.VocabParse.parsePairs(deData, foData);
      if (!found.length) {
        status.textContent = '😕 Keine Vokabeln erkannt. Versuch es nochmal näher dran, gerade von oben und mit mehr Licht – oder trage sie unten von Hand ein.';
      } else {
        const existing = readPairs().filter(p => p.f || p.d);
        setPairs(existing.concat(found));
        status.textContent = `✅ ${found.length} Vokabeln erkannt. Bitte kurz kontrollieren und Fehler korrigieren.`;
        $('vCamera').textContent = '📷 Weitere Seite fotografieren';
      }
    } catch (err) {
      status.textContent = '⚠️ ' + (err.message || 'Texterkennung fehlgeschlagen.');
    }
    bar.hidden = true;
    $('vCamera').disabled = false;
  });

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
  if (prefs.mode === 'speak' && !SpeechRec) prefs.mode = 'type';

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
    stopListening();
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
        ${SpeechRec ? chip('mode', 'speak', '🎤 Sprechen') : ''}
        ${chip('mode', 'think', '💭 Im Kopf (selbst bewerten)')}
      </div></div>
      <div class="quiz-actions">
        <button class="btn primary" id="qStart">Los geht's! (${quiz.list.pairs.length} Vokabeln)</button>
      </div>`;
  }

  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function startQuiz(pairs) {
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
    const u = new SpeechSynthesisUtterance(text.replace(/\(.*?\)/g, '').replace(/hier:/g, ''));
    u.lang = lang; u.rate = 0.9;
    speechSynthesis.speak(u);
  }

  const solutionOf = q => (q.dir === 'f2d' ? q.p.d : q.p.f);
  const targetLang = q => (q.dir === 'f2d' ? 'de-DE' : langOf(quiz.list.lang).tts);

  function nextQuestion() {
    stopListening();
    if (!quiz.queue.length) return renderResult();
    const q = quiz.cur = quiz.queue[0];
    const l = quiz.list.lang;
    const fromForeign = q.dir === 'f2d';
    const prompt = fromForeign ? q.p.f : q.p.d;
    const fromLabel = fromForeign ? `${langOf(l).flag} ${l}` : '🇩🇪 Deutsch';
    const toLabel = fromForeign ? 'Deutsch' : l;
    $('qCounter').textContent = `${quiz.done + 1}/${quiz.total}`;
    let answer = '', actions = '';
    if (prefs.mode === 'type') {
      answer = `<input id="qInput" placeholder="Auf ${toLabel} …" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go">`;
      actions = `<button class="btn primary" id="qCheck">Prüfen</button>
                 <button class="btn plain" id="qSkip">Weiß ich nicht</button>`;
    } else if (prefs.mode === 'speak') {
      answer = `<button class="mic" id="qMic">🎤<span>Tippen und auf ${toLabel} sagen</span></button>
                <div class="heard" id="qHeard"></div>`;
      actions = `<button class="btn plain" id="qSkip">Weiß ich nicht</button>`;
    } else {
      actions = `<button class="btn primary" id="qReveal">Lösung zeigen</button>`;
    }
    $('qBody').innerHTML = `
      <div class="quiz-progress"><div style="width:${(quiz.done / quiz.total) * 100}%"></div></div>
      <div class="card">
        <div class="from">${fromLabel}${q.tries ? ' · nochmal' : ''}</div>
        <div class="word">${esc(prompt)}</div>
        <button class="speak" id="qSpeak">🔊 Vorlesen</button>
        <div class="answer" id="qAnswer">${answer}</div>
        <div id="qFeedback"></div>
      </div>
      <div class="quiz-actions" id="qActions">${actions}</div>`;
    const input = $('qInput');
    if (input) input.focus();
  }

  function showFeedback(ok, note, heard) {
    const sol = solutionOf(quiz.cur);
    $('qFeedback').innerHTML = `<div class="feedback ${ok ? 'ok' : 'bad'}">
      ${heard ? `<div class="note">Du hast gesagt: „${esc(heard)}“</div>` : ''}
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
    const c = e.target.closest('[data-dir],[data-mode]');
    if (c) {
      if (c.dataset.dir) prefs.dir = c.dataset.dir;
      if (c.dataset.mode) prefs.mode = c.dataset.mode;
      localStorage.setItem(QUIZ_PREF, JSON.stringify(prefs));
      renderSetup();
      return;
    }
    const btn = e.target.closest('button');
    const id = btn && btn.id;
    if (!id || !quiz) return;
    if (id === 'qStart' || id === 'qAgain') return startQuiz(quiz.list.pairs.slice());
    if (id === 'qTricky') return startQuiz([...quiz.wrong.values()]);
    if (id === 'qDone') return $('qClose').click();
    const q = quiz.cur;
    if (id === 'qSpeak') {
      const fromForeign = q.dir === 'f2d';
      return speak(fromForeign ? q.p.f : q.p.d, fromForeign ? langOf(quiz.list.lang).tts : 'de-DE');
    }
    if (id === 'qCheck') return check();
    if (id === 'qSkip') return answered(false);
    if (id === 'qMic') return listen();
    if (id === 'qReveal') {
      $('qFeedback').innerHTML = `<div class="feedback"><div class="note">Lösung</div><div class="sol">${esc(solutionOf(q))}</div></div>`;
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

  function check() {
    const input = $('qInput');
    if (!input.value.trim()) { input.focus(); return; }
    const res = compare(input.value, solutionOf(quiz.cur));
    input.disabled = true;
    answered(res.ok, res.note, null, true);
  }

  function answered(ok, note, heard, gaveAnswer) {
    stopListening();
    quiz.lastOk = ok;
    showFeedback(ok, note, heard);
    $('qActions').innerHTML = ok
      ? `<button class="btn ok" id="qNext">Weiter</button>`
      : `<button class="btn primary" id="qNext">Weiter</button>
         ${gaveAnswer ? '<button class="btn plain" id="qOverride">Ich hatte doch recht</button>' : ''}`;
    const mic = $('qMic');
    if (mic) { mic.disabled = true; mic.classList.remove('on'); }
    const q = quiz.cur;
    if (q.dir === 'd2f') speak(q.p.f, langOf(quiz.list.lang).tts); // richtige Aussprache hören
    setTimeout(() => $('qNext') && $('qNext').focus(), 0);
  }

  // ----- Spracheingabe -----
  let rec = null;
  function stopListening() {
    if (rec) { const r = rec; rec = null; try { r.abort(); } catch {} }
  }
  function listen() {
    if (!SpeechRec) return;
    stopListening();
    const q = quiz.cur;
    const mic = $('qMic'), heardEl = $('qHeard');
    const reset = msg => {
      mic.classList.remove('on');
      mic.querySelector('span').textContent = 'Nochmal tippen und sprechen';
      heardEl.textContent = msg;
    };
    const r = rec = new SpeechRec();
    r.lang = targetLang(q);
    r.interimResults = false;
    r.maxAlternatives = 5;
    mic.classList.add('on');
    mic.querySelector('span').textContent = 'Ich höre zu …';
    heardEl.textContent = '';
    let got = false;
    r.onresult = ev => {
      if (rec !== r) return;
      got = true;
      const alts = [...ev.results[0]].map(a => a.transcript.trim()).filter(Boolean);
      const sol = solutionOf(q);
      const hit = alts.map(a => ({ a, res: compare(a, sol) })).find(x => x.res.ok);
      if (hit) answered(true, hit.res.note, hit.a, true);
      else answered(false, null, alts[0] || '', true);
    };
    r.onerror = ev => {
      if (rec !== r) return;
      got = true;
      reset(ev.error === 'not-allowed' || ev.error === 'service-not-allowed'
        ? '⚠️ Mikrofon ist nicht erlaubt. Bitte erlauben oder „Eintippen“ wählen.'
        : ev.error === 'no-speech' ? 'Ich habe nichts gehört. Nochmal versuchen?' : '⚠️ Spracherkennung hat nicht geklappt.');
    };
    r.onend = () => {
      if (rec !== r) return;
      rec = null;
      if (!got) reset('Ich habe nichts verstanden. Nochmal versuchen?');
    };
    try { r.start(); } catch { reset('⚠️ Spracherkennung ist hier nicht verfügbar.'); }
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
    // "(sich) freuen, hier: froh sein" -> ["sich freuen", "freuen", "froh sein"]
    const out = new Set();
    for (let part of sol.split(/[;,/]|\boder\b|\bor\b/)) {
      part = part.replace(/^\s*hier\s*:?/i, '');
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
    if (vs.some(v => noAccents(noArticle(v)) === noAccents(noArticle(g)))) return { ok: true, note: 'Fast! Achte auf die Akzente und Umlaute.' };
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
