/* =========================================================
   明星チャレンジ 共通部品
   ・画面の部品づくり（h）… 文字は必ずテキストとして入るので、データにタグがあっても実行されない
   ・サーバーとのやりとり（api）… config.js の API_URL が空なら「お試しモード」でこの端末だけに保存
   ・ふりがな … シートに「漢字《かんじ》」と書くと、ふりがなON のときルビになる
   ========================================================= */
(function () {
  'use strict';
  const CFG = window.KOBO_CONFIG || {};

  const APPS = [
    { id: 'bosai', name: '府中防災クエスト', team: '防災団体', emoji: '🧯', path: 'bosai/', catch: 'ハザードマップと避難所を確かめて、身近な危険を見つけよう' },
    { id: 'unplug', name: 'アンプラグ', team: 'アンプラグ', emoji: '🌿', path: 'unplug/', catch: 'スマホを置いて、府中で遊ぼう。タイマー・ミニゲーム・チーム対抗' },
    { id: 'sugoroku', name: '府中すごろく', team: '府中すごろく', emoji: '🎲', path: 'sugoroku/', catch: '府中駅から市内をぐるっと一周。クイズとミニゲームでスポットを集めよう' },
  ];

  // ===== 部品 =====
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : String(v)); // ⚠️ href / src にシートや利用者の文字を直接入れない
    }
    for (const c of children.flat(3)) {
      if (c == null || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }
  const $ = (s, root) => (root || document).querySelector(s);
  /** 要素の中身を入れかえる（配列・null がまざっていてもよい） */
  function mount(el, ...nodes) {
    el.replaceChildren(...nodes.flat(5).filter(n => n != null && n !== false));
  }
  const $$ = (s, root) => Array.from((root || document).querySelectorAll(s));

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 保存できない環境 */ } },
  };
  const session = {
    get(k) { try { return sessionStorage.getItem(k) || ''; } catch (e) { return ''; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* 無視 */ } },
    del(k) { try { sessionStorage.removeItem(k); } catch (e) { /* 無視 */ } },
  };
  function clientId() {
    let id = store.get('kobo_cid', '');
    if (!id) {
      const a = new Uint8Array(12);
      window.crypto.getRandomValues(a);
      id = Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
      store.set('kobo_cid', id);
    }
    return id;
  }
  function fmtTime(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    const p = n => String(n).padStart(2, '0');
    return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function shuffle(a) {
    const b = a.slice();
    for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
    return b;
  }
  function toast(text, ms) {
    const t = h('div', { class: 'toast', role: 'status' }, text);
    document.body.append(t);
    setTimeout(() => t.remove(), ms || 2200);
  }
  function confetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const colors = ['#FFE45C', '#FF8FB1', '#8CDCBE', '#7EA6FF', '#FFB45C'];
    const box = h('div', { class: 'confetti', 'aria-hidden': 'true' });
    for (let i = 0; i < 60; i++) {
      box.append(h('i', { style: { left: Math.random() * 100 + 'vw', background: colors[i % colors.length], animationDelay: Math.random() * .6 + 's' } }));
    }
    document.body.append(box);
    setTimeout(() => box.remove(), 2600);
  }

  // ===== ふりがな =====
  const RUBY_RE = /(?:[｜|]([^《｜|]+)|([一-鿿㐀-䶿々〆ヵヶ]+))《([^》]+)》/g;
  function furiganaOn() { return store.get('kobo_furigana', false); }
  /** シートの文字を表示用の要素にする（ふりがなON ならルビ、OFF なら読みを消す） */
  function text(s) {
    const str = String(s == null ? '' : s);
    const frag = document.createDocumentFragment();
    let last = 0, m;
    RUBY_RE.lastIndex = 0;
    while ((m = RUBY_RE.exec(str))) {
      frag.append(document.createTextNode(str.slice(last, m.index)));
      const base = m[1] || m[2];
      frag.append(furiganaOn() ? h('ruby', {}, base, h('rt', {}, m[3])) : document.createTextNode(base));
      last = m.index + m[0].length;
    }
    frag.append(document.createTextNode(str.slice(last)));
    return frag;
  }
  function plain(s) { return String(s == null ? '' : s).replace(RUBY_RE, (_, a, b) => a || b); }
  function bindFuriganaToggle(btn, rerender) {
    if (!btn) return;
    const sync = () => btn.setAttribute('aria-pressed', String(furiganaOn()));
    sync();
    btn.addEventListener('click', () => { store.set('kobo_furigana', !furiganaOn()); sync(); rerender(); });
  }

  // ===== サーバーとのやりとり =====
  const DEMO = !CFG.API_URL;
  async function api(action, payload) {
    const req = Object.assign({ action, client: clientId() }, payload || {});
    if (DEMO) return demoApi(req);
    let res;
    try {
      if (['config', 'content', 'stats'].includes(action)) {
        const q = new URLSearchParams({ action, app: req.app || '' });
        res = await fetch(CFG.API_URL + '?' + q.toString());
      } else {
        // text/plain にすると、ブラウザの事前確認なしで Apps Script に届く
        res = await fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(req) });
      }
    } catch (e) {
      throw new Error('通信に失敗しました。ネットワークを確かめてください');
    }
    let r;
    try { r = await res.json(); } catch (e) { throw new Error('サーバーからの返事を読めませんでした'); }
    if (!r.ok) throw new Error(r.error || 'エラーが起きました');
    return r.data;
  }

  /** アプリの中身（スプレッドシートの各シート）を読む */
  async function loadContent(app) {
    return api('content', { app });
  }
  /** 体験者数を数える（同じ画面を開いている間は1回だけ） */
  function track(app) {
    const k = 'kobo_play_' + app;
    if (session.get(k)) return;
    session.set(k, '1');
    api('add', { table: 'plays', data: { app } }).catch(() => { /* 数えられなくても遊べる */ });
  }

  // ----- お試しモード：Apps Script につなぐ前に、この端末の中だけで動く仮のサーバー -----
  const TABLES = {
    ideas: { mod: 'always', open: true, fields: { group: 20, kind: 20, nickname: 20, body: 1500 }, required: ['group', 'kind', 'body'] },
    survey: { mod: 'setting', fields: { app: 20, who: 20, fun: 1, clear: 1, local: 1, again: 1, comment: 200 }, required: ['app', 'who', 'fun', 'clear', 'local', 'again'] },
    tests: { mod: 'setting', fields: { app: 20, team: 20, hard: 200, good: 200 }, required: ['app', 'team'], any: ['hard', 'good'] },
    records: { mod: 'never', fields: { team: 20, minutes: 3, mission: 40 }, required: ['team', 'minutes'] },
    plays: { mod: 'never', open: true, fields: { app: 20 }, required: ['app'] },
  };
  function demoDb() { return store.get('kobo_demo_db', { ideas: [], survey: [], tests: [], records: [], plays: [] }); }
  function contentFromSample(app) {
    const src = (window.SAMPLE || {})[app];
    if (!src) throw new Error('この操作はできません');
    const out = {};
    for (const [key, def] of Object.entries(src)) {
      out[key] = def.rows.filter(r => r[0] === true).map(r => {
        const o = {};
        def.headers.forEach((hd, i) => { if (i > 0) o[hd] = String(r[i] == null ? '' : r[i]); });
        return o;
      });
    }
    return out;
  }
  function computeStats(db, teams) {
    const avgKeys = ['fun', 'clear', 'local', 'again'];
    const apps = {};
    APPS.forEach(a => { apps[a.id] = { plays: 0, surveys: 0, avg: {}, comments: [] }; });
    const sums = {};
    db.plays.filter(r => r.status !== '非表示').forEach(r => { if (apps[r.app]) apps[r.app].plays++; });
    db.survey.filter(r => r.status !== '非表示').forEach(r => {
      const a = apps[r.app]; if (!a) return;
      a.surveys++;
      sums[r.app] = sums[r.app] || { fun: 0, clear: 0, local: 0, again: 0 };
      avgKeys.forEach(k => { sums[r.app][k] += Number(r[k]) || 0; });
      if (r.status === '公開' && r.comment) a.comments.push({ comment: r.comment, who: r.who, at: r.at });
    });
    Object.keys(apps).forEach(id => {
      avgKeys.forEach(k => { apps[id].avg[k] = apps[id].surveys ? Math.round(sums[id][k] / apps[id].surveys * 10) / 10 : 0; });
      apps[id].comments = apps[id].comments.slice(-20).reverse();
    });
    const tests = db.tests.filter(r => r.status === '公開').slice(-60).reverse().map(r => ({ app: r.app, team: r.team, hard: r.hard, good: r.good, at: r.at }));
    const byTeam = {};
    (teams || []).forEach(t => { byTeam[t['チーム名']] = { team: t['チーム名'], emoji: t['絵文字'], minutes: 0, count: 0 }; });
    db.records.filter(r => r.status !== '非表示').forEach(r => {
      const t = byTeam[r.team] || (byTeam[r.team] = { team: r.team, emoji: '', minutes: 0, count: 0 });
      t.minutes += Number(r.minutes) || 0; t.count++;
    });
    const ranking = Object.values(byTeam).sort((a, b) => b.minutes - a.minutes);
    return { apps, tests, teams: ranking, updated: new Date().toISOString() };
  }
  async function demoApi(req) {
    const db = demoDb();
    const save = () => store.set('kobo_demo_db', db);
    if (req.action === 'config') return { 'タイトル': '明星チャレンジ', 'お知らせ': '', '受付中': true };
    if (req.action === 'content') {
      if (req.app === 'portal') return contentFromSample('portal');
      if (!APPS.some(a => a.id === req.app)) throw new Error('この操作はできません');
      return contentFromSample(req.app);
    }
    if (req.action === 'stats') return computeStats(db, contentFromSample('unplug').teams);
    if (req.action === 'add') {
      const t = TABLES[req.table];
      if (!t) throw new Error('この操作はできません');
      const row = { id: Math.random().toString(16).slice(2, 10), at: new Date().toISOString() };
      for (const [f, max] of Object.entries(t.fields)) {
        const v = String((req.data || {})[f] == null ? '' : req.data[f]).trim();
        if (t.required.includes(f) && !v) throw new Error('入力していない欄があります');
        if (v.length > max) throw new Error(`${max}文字以内にしてください`);
        row[f] = v;
      }
      if (t.any && !t.any.some(f => row[f])) throw new Error('どちらか1つは書いてください');
      if (/[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}/i.test(JSON.stringify(row))) throw new Error('メールアドレスは書かないでください');
      row.status = t.mod === 'always' ? '承認待ち' : '公開';
      db[req.table].push(row);
      save();
      return { status: row.status === '公開' ? 'published' : 'pending' };
    }
    if (req.action === 'admin') {
      if (req.pass !== 'demo') throw new Error('パスコードが違います（お試しモードでは demo）');
      if (req.op === 'ping') return { ok: true };
      if (req.op === 'listAll') return (db[req.table] || []).slice().reverse();
      if (req.op === 'setStatus') {
        const r = (db[req.table] || []).find(x => x.id === req.id);
        if (!r) throw new Error('見つかりません');
        r.status = req.status; save();
        return { id: r.id, status: r.status };
      }
    }
    throw new Error('この操作はできません');
  }

  // ===== 画面の共通処理 =====
  function setMsg(el, msg, kind) { el.textContent = msg; el.className = 'msg' + (kind ? ' ' + kind : ''); }
  function bindCounters(root) {
    $$('[data-count]', root).forEach(span => {
      const field = $(`[name="${span.dataset.count}"]`, root);
      const max = field.getAttribute('maxlength');
      const update = () => { span.textContent = `${field.value.length} / ${max}`; };
      field.addEventListener('input', update);
      update();
    });
  }
  function ready(fn) {
    const v = $('#ver');
    if (v) v.textContent = CFG.VERSION || '';
    const d = $('#demo');
    if (d) d.hidden = !DEMO;
    fn();
  }

  window.KOBO = { CFG, APPS, DEMO, h, $, $$, mount, store, session, clientId, fmtTime, shuffle, toast, confetti,
    text, plain, furiganaOn, bindFuriganaToggle, api, loadContent, track, setMsg, bindCounters, ready, computeStats };
})();
