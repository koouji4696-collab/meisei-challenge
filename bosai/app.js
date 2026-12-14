/* ふちゅう防災クエスト  —  app.js
   府中の高校生チームが企画した「楽しく災害にそなえる」アプリ
   ------------------------------------------------------------ */
'use strict';

/* ========= 設定（ここを書きかえてOK） ========= */
const CONFIG = {
  TEAM: '府中の高校生チーム',           // 制作チーム名
  GAS_URL: '',                          // GitHub Pages版で投稿を共有するとき、GASのウェブアプリURLを入れる
};

/* ========= 小さな道具 ========= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const R = (k, f) => `<ruby>${k}<rt>${f}</rt></ruby>`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
function lsGet(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
function distM(a, b) {
  const R0 = 6371000, t = Math.PI / 180;
  const dLa = (b.lat - a.lat) * t, dLo = (b.lng - a.lng) * t;
  const x = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dLo / 2) ** 2;
  return 2 * R0 * Math.asin(Math.sqrt(x));
}
function bearing(a, b) {
  const t = Math.PI / 180, y = Math.sin((b.lng - a.lng) * t) * Math.cos(b.lat * t);
  const x = Math.cos(a.lat * t) * Math.sin(b.lat * t) - Math.sin(a.lat * t) * Math.cos(b.lat * t) * Math.cos((b.lng - a.lng) * t);
  return (Math.atan2(y, x) / t + 360) % 360;
}
const DIRS = ['北', '北東', '東', '南東', '南', '南西', '西', '北西'];
const dirName = deg => DIRS[Math.round(deg / 45) % 8];
const fmtDist = m => m < 1000 ? `${Math.round(m / 10) * 10}m` : `${(m / 1000).toFixed(1)}km`;
const walkMin = m => Math.max(1, Math.round(m / 67));
function timeAgo(ms) {
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return 'たった今'; if (s < 3600) return `${Math.floor(s / 60)}分前`;
  if (s < 86400) return `${Math.floor(s / 3600)}時間前`; if (s < 86400 * 30) return `${Math.floor(s / 86400)}日前`;
  const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()}`;
}
function toast(msg, ms = 2400) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), ms); }

/* ========= 定数 ========= */
const FLOOD = [
  { c: 0, label: '浸水の想定なし', short: 'なし', kid: 'この場所は、多摩川などがあふれても水につかる想定はありません。', col: null },
  { c: 1, label: '0.5m未満', short: 'ひざくらい', kid: '床下浸水くらい。大人のひざくらいまで水がくるかも。', col: '#f7f5a9', m: 0.4 },
  { c: 2, label: '0.5〜3m', short: '1階がつかる', kid: '1階の天井くらいまで水がくるかも。1階にいるのは危険。', col: '#ffd8c0', m: 2.6 },
  { c: 3, label: '3〜5m', short: '2階までつかる', kid: '2階の天井くらいまで水がくるかも。家の中にいるのは危険。', col: '#ffb7b7', m: 4.6 },
  { c: 4, label: '5〜10m', short: '3階以上つかる', kid: '3階・4階くらいまで水がくるかも。とても危険。', col: '#ff9191', m: 7 },
  { c: 5, label: '10〜20m', short: 'ビルがしずむ', kid: '大きなビルもしずむくらい。とても危険。', col: '#f285c9', m: 12 },
  { c: 6, label: '20m以上', short: 'ビルがしずむ', kid: 'とても危険。', col: '#dc7adc', m: 20 },
];
const FLOOD_PAL = [[247, 245, 169, 1], [255, 216, 192, 2], [255, 183, 183, 3], [255, 145, 145, 4], [242, 133, 201, 5], [220, 122, 220, 6]];
const RISK = [
  { face: '😊', label: 'ハザードマップ上の心配は 少なめ', cls: 'lv0' },
  { face: '🙂', label: 'ちょっと注意', cls: 'lv1' },
  { face: '😐', label: '注意', cls: 'lv1' },
  { face: '😟', label: '注意が必要', cls: 'lv3' },
  { face: '😨', label: '危険', cls: 'lv4' },
  { face: '😱', label: 'とても危険', cls: 'lv5' },
];
const CATS = {
  block: { e: '🧱', t: 'ブロック塀・へい', k: 'danger' },
  fall: { e: '🪧', t: '看板・落ちてきそうな物', k: 'danger' },
  topple: { e: '🥤', t: '自動販売機・たおれそうな物', k: 'danger' },
  pole: { e: '⚡', t: '電柱・電線', k: 'danger' },
  water: { e: '🌊', t: '川・用水路・側溝', k: 'danger' },
  slope: { e: '⛰️', t: '崖・斜面', k: 'danger' },
  narrow: { e: '🚧', t: 'せまい道・通れなくなりそうな道', k: 'danger' },
  oldbldg: { e: '🏚️', t: '古い建物・ガラス', k: 'danger' },
  lowland: { e: '💧', t: '水がたまりやすい低い場所', k: 'danger' },
  fire: { e: '🔥', t: '燃えやすい物・火事の心配', k: 'danger' },
  other: { e: '❓', t: 'その他の危険', k: 'danger' },
  extinguisher: { e: '🧯', t: '消火器・消火栓', k: 'sonae' },
  aed: { e: '❤️', t: 'AED', k: 'sonae' },
  storage: { e: '📦', t: '防災倉庫・備蓄', k: 'sonae' },
  shelter_sign: { e: '🏫', t: '避難所・避難場所の看板', k: 'sonae' },
  depth_sign: { e: '📏', t: '想定浸水深・海抜の表示', k: 'sonae' },
  water_supply: { e: '🚰', t: '給水・井戸', k: 'sonae' },
  sonae_other: { e: '✨', t: 'その他のそなえ', k: 'sonae' },
  none: { e: '📷', t: '防災とは関係ない写真', k: 'none' },
};
const LEVEL_PTS = [0, 5, 10, 20, 30, 40];
const LEVEL_WORD = ['', 'ほとんど危なくない', '少し気をつけたい', '注意が必要', '災害のとき危ない', '今すぐ危ない'];
const RANKS = [
  { min: 0, e: '🥚', t: 'ぼうさい たまご' },
  { min: 30, e: '🐣', t: 'ぼうさい ひよこ' },
  { min: 80, e: '🔍', t: 'まちの たんけん隊' },
  { min: 150, e: '🦺', t: 'ぼうさい レンジャー' },
  { min: 300, e: '🛡️', t: 'まもりの リーダー' },
  { min: 500, e: '🏅', t: '府中ぼうさいマスター' },
  { min: 800, e: '👑', t: '府中ぼうさいレジェンド' },
];
const AVATARS = ['🦊', '🐶', '🐱', '🐼', '🐸', '🐧', '🦁', '🐰', '🐻', '🐯', '🦉', '🐢'];
const DISASTERS = {
  flood: { e: '🌊', t: '大雨・洪水', need: ['1', '2'], sub: '多摩川があふれそう' },
  quake: { e: '🏚️', t: '地震', need: ['4'], sub: '大きなゆれ' },
  dosha: { e: '⛰️', t: '土砂くずれ', need: ['2'], sub: '崖・斜面の近く' },
  fire: { e: '🔥', t: '大きな火事', need: ['6'], sub: '火事が広がった' },
};
const SH_FLAGS = { '1': '洪水', '2': '土砂', '4': '地震', '6': '大規模火事', '7': '内水', '8': '火山' };

/* 府中市の避難場所データ（国土地理院「指定緊急避難場所データ」より：府中市が指定）＋ハザード判定 */
/* SHELTERS, BOUNDARY は index.html に埋め込み */

const QUIZ = [
  { q: '府中市で、いちばん大きな水害の心配があるのは どの川があふれたとき？', a: ['多摩川', '野川', '隅田川', '荒川'], ok: 0, ex: '府中市の南を流れる多摩川があふれると、市の南側の低い土地に広く浸水が想定されています。' },
  { q: '多摩川があふれそうなとき、府中市ではどっちの方向へ避難するのが基本？', a: ['川と反対の「北」の高い方', '川に近い「南」の方', 'どっちでもいい', '川を見に行く'], ok: 0, ex: '川と反対の北側の高い土地（崖の上）へ向かう「水平避難」が基本です。' },
  { q: '災害のとき、家族と連絡をとるのに使える「災害用伝言ダイヤル」の番号は？', a: ['171', '117', '177', '119'], ok: 0, ex: '171にかけると、伝言を録音したり聞いたりできます。毎月1日などに体験利用ができます。' },
  { q: '「警戒レベル4」で出る「避難指示」。どうすればいい？', a: ['危険な場所にいる人は全員避難', 'まだ様子を見る', '高齢の人だけ避難', 'テレビを見続ける'], ok: 0, ex: 'レベル4「避難指示」が出たら、危険な場所から全員避難します。レベル5を待ってはいけません。' },
  { q: '地震でゆれはじめたら、まず何をする？', a: ['頭を守って、じょうぶな机の下などに', 'すぐ外に走り出す', 'エレベーターに乗る', '窓を開けに行く'], ok: 0, ex: 'まずは頭を守ること（だんごむしのポーズ）。ゆれている間に走り出すと、ガラスや落下物でけがをします。' },
  { q: '地震のあと、道を歩くときに近づかない方がいいのは？', a: ['ブロック塀や自動販売機', '広い公園', '学校の校庭', 'ひらけた道'], ok: 0, ex: 'ブロック塀や自動販売機はたおれてくるおそれがあります。はなれて歩きましょう。' },
  { q: '大雨で道が水につかっているとき、歩いて避難するのは？', a: ['ひざくらいの深さでも、とても危ない', '腰くらいまでなら平気', '子どもなら大丈夫', '長ぐつなら平気'], ok: 0, ex: '流れる水は、ひざくらい（約50cm）でも大人が歩けなくなることがあります。浸水する前に早めに避難を。' },
  { q: '府中市で、家がこわれて住めなくなったときに避難生活をする「一次避難所」は主にどこ？', a: ['市立の小学校・中学校', 'コンビニ', '駅のホーム', '近所の公園のベンチ'], ok: 0, ex: '府中市では、市立小中学校の体育館と総合体育館が一次避難所になっています。' },
  { q: '飲み水の備えの目安は、1人1日あたり どれくらい？', a: ['3リットル', '0.5リットル', '10リットル', 'いらない'], ok: 0, ex: '1人1日3リットルが目安。最低3日分（できれば1週間分）あると安心です。' },
  { q: '家具がたおれないようにするには？', a: ['L字金具やつっぱり棒で固定する', '高い所に重い物をのせる', '寝る場所の近くに置く', '何もしない'], ok: 0, ex: '家具は固定し、重い物は下に。寝る場所のまわりには背の高い家具を置かないのが安全です。' },
  { q: '「家屋倒壊等氾濫想定区域」とは どんな場所？', a: ['堤防がこわれたとき、家が流されたりこわれたりするおそれがある場所', '地震で家がゆれる場所', '火事が広がりやすい場所', '家を建ててはいけない場所'], ok: 0, ex: 'はげしい水の流れや川岸がけずられることで、家がこわれるおそれがある区域です。ここでは早めの「立ち退き避難」が必要です。' },
  { q: '府中第五小学校と府中第十小学校が、大雨のときの避難所から外されているのはなぜ？', a: ['土砂災害警戒区域にあるから', '学校が小さいから', '駅から遠いから', '水道がないから'], ok: 0, ex: '2校は土砂災害警戒区域に指定されたため、大雨のときは避難所として使わないことになっています（府中市水害ハザードマップより）。' },
  { q: '府中市の電柱についている「想定浸水深」の看板は、何をあらわしている？', a: ['その場所で想定される浸水の深さ', '電柱の高さ', '海までの距離', '避難所までの距離'], ok: 0, ex: '府中市は、浸水が3m以上と想定される場所の電柱に看板をつけています。まちで見つけたら投稿してみよう！' },
  { q: '火事の煙から逃げるときのポイントは？', a: ['ハンカチで口と鼻をおさえ、姿勢を低く', '大きく息をすって走る', '煙の方へ向かう', 'エレベーターで降りる'], ok: 0, ex: '煙は上にたまります。低い姿勢で、口と鼻をおおって逃げましょう。' },
  { q: '大きな地震のあと、避難で家を出るときに やっておくといいことは？', a: ['電気のブレーカーを落とす', '窓を全部あける', 'ガスを全開にする', 'テレビをつけたままにする'], ok: 0, ex: '電気が復旧したときに起きる「通電火災」を防ぐため、ブレーカーを落としてから出ます。' },
  { q: '大雨のとき、用水路や側溝に近づくと？', a: ['足をとられて流される危険がある', '水が少ないので安全', '魚がとれる', '涼しい'], ok: 0, ex: '水があふれると、側溝や用水路のふちが見えなくなります。落ちて流される事故が毎年おきています。' },
  { q: '崖の近くで、土砂くずれの「前ぶれ」と言われるのはどれ？', a: ['小石がぱらぱら落ちる・わき水がにごる', '鳥が鳴く', '空が晴れる', '風がやむ'], ok: 0, ex: '小石が落ちる、わき水がにごる、地鳴りがする…などは前ぶれ。すぐに崖からはなれましょう。' },
  { q: '住吉小学校や南白糸台小学校のあたりで想定されている、多摩川の浸水の深さは？', a: ['3〜5m（2階までつかる）', '0.5m未満', '浸水しない', '20m以上'], ok: 0, ex: 'ハザードマップでは3〜5mの浸水が想定されています。だから洪水のときは、この2校は避難先になりません。' },
];
const BAG = ['飲み水', '食べ物（3日分）', 'ライト', 'モバイルバッテリー', 'ラジオ', '救急セット', 'いつものお薬', 'マスク', '歯みがきシート', '着がえ・下着', '笛（ホイッスル）', '小銭・現金', '家族の連絡先メモ', '軍手', '雨がっぱ'];
const MISSIONS = [
  { id: 'post1', e: '📸', t: 'まちの「あぶない」を1つ投稿しよう', key: 'posts', n: 1 },
  { id: 'block', e: '🧱', t: 'ブロック塀・へいをみつけて投稿しよう', key: 'cat_block', n: 1 },
  { id: 'sonae', e: '🧯', t: '消火器やAEDなど「そなえ」をみつけよう', key: 'sonae', n: 1 },
  { id: 'depth', e: '📏', t: '電柱の「想定浸水深」の看板をさがそう', key: 'cat_depth_sign', n: 1 },
  { id: 'quiz3', e: '❓', t: '防災クイズに3問正解しよう', key: 'quiz', n: 3 },
  { id: 'card2', e: '🏫', t: '避難所カードを2まいゲットしよう', key: 'cards', n: 2 },
  { id: 'risk', e: '📍', t: '「いまいる場所」の危険度をしらべよう', key: 'risk', n: 1 },
  { id: 'bag3', e: '🎒', t: '持ち出し袋チェックを3つ進めよう', key: 'bag', n: 3 },
  { id: 'drill', e: '🆘', t: '災害モードで避難所までのルートを確認しよう', key: 'drill', n: 1 },
  { id: 'post3', e: '🔥', t: '投稿を3つしよう', key: 'posts', n: 3 },
];
const BADGES = [
  { id: 'first', e: '🌱', t: 'はじめの一歩', d: 'はじめて投稿した', ok: s => s.posts >= 1 },
  { id: 'post5', e: '📷', t: 'まちの写真家', d: '5回投稿した', ok: s => s.posts >= 5 },
  { id: 'post15', e: '🕵️', t: '調査隊長', d: '15回投稿した', ok: s => s.posts >= 15 },
  { id: 'river', e: '🌊', t: '川ぞい調査員', d: '浸水想定区域で投稿した', ok: s => s.floodPosts >= 1 },
  { id: 'cliff', e: '⛰️', t: 'がけチェッカー', d: '崖・斜面か土砂の区域で投稿した', ok: s => s.cliffPosts >= 1 },
  { id: 'sonae1', e: '🧯', t: 'そなえ発見', d: '防災設備をみつけた', ok: s => s.sonae >= 1 },
  { id: 'sonae5', e: '🦸', t: 'そなえマスター', d: '防災設備を5つみつけた', ok: s => s.sonae >= 5 },
  { id: 'quiz10', e: '🎓', t: 'クイズ博士', d: 'クイズに10問正解', ok: s => s.quiz >= 10 },
  { id: 'cards10', e: '🏫', t: '避難所マスター', d: '避難所カード10まい', ok: s => s.cards >= 10 },
  { id: 'bag', e: '🎒', t: '持ち出し袋かんぺき', d: 'チェックリスト全部', ok: s => s.bag >= BAG.length },
  { id: 'risk', e: '📍', t: 'いまここチェック', d: '今いる場所の危険度をしらべた', ok: s => s.risk >= 1 },
  { id: 'drill', e: '🆘', t: '避難訓練クリア', d: '災害モードで避難所を確認', ok: s => s.drill >= 1 },
];

/* ========= プロフィール（この端末） ========= */
const PKEY = 'fbq_profile_v1';
let P = lsGet(PKEY, null);
function newProfile() {
  return { uid: 'L' + rid(), name: '', avatar: '🦊', points: 0, badges: {}, quizOk: {}, bag: {}, cards: {}, stats: { posts: 0, sonae: 0, floodPosts: 0, cliffPosts: 0, risk: 0, drill: 0 }, daily: {}, missionDone: {}, furi: true, onboarded: false };
}
if (!P) P = newProfile();
function saveP() { lsSet(PKEY, P); }
function day() { const k = todayKey(); if (!P.daily[k]) { P.daily = { [k]: {} }; } return P.daily[k]; }
function rankOf(pts) { let r = RANKS[0]; for (const x of RANKS) if (pts >= x.min) r = x; return r; }
function nextRank(pts) { return RANKS.find(x => x.min > pts) || null; }
function statsAll() {
  return { ...P.stats, quiz: Object.keys(P.quizOk).length, cards: Object.keys(P.cards).length, bag: Object.values(P.bag).filter(Boolean).length };
}

/* ========= タイル（府中市の地図とハザードを埋め込み） ========= */
const PACKS = {}; const PACK_WAIT = {};
window.FBQ_TILE_PACK = (id, data) => { PACKS[id] = data; if (PACK_WAIT[id]) PACK_WAIT[id].resolve(data); };
function loadPack(id) {
  if (PACKS[id]) return Promise.resolve(PACKS[id]);
  if (PACK_WAIT[id]) return PACK_WAIT[id].p;
  let resolve; const p = new Promise(r => resolve = r); PACK_WAIT[id] = { p, resolve };
  const s = document.createElement('script');
  s.src = id === 'hazard' ? 'hazard.js' : `tiles_${id}.js`;
  s.onerror = () => { PACKS[id] = {}; resolve({}); };
  document.head.appendChild(s);
  return p;
}
const PACK_RANGE = { 14: [14537, 14542, 6450, 6453, 99], 15: [29074, 29084, 12901, 12907, 6], 16: [58148, 58168, 25802, 25815, 6] };
function packFor(z, x, y) {
  if (z === 14 && x >= 14536 && x <= 14543 && y >= 6449 && y <= 6454 && !(x >= 14537 && x <= 14542 && y >= 6450 && y <= 6453)) return 'z14_1';
  const r = PACK_RANGE[z]; if (!r) return null;
  if (x < r[0] || x > r[1] || y < r[2] || y > r[3]) return null;
  return `z${z}_${Math.floor((x - r[0]) / r[4])}`;
}
let LIVE_TILES = true; // 外部の地図タイルが読めない環境（claude.ai など）では自動的に埋め込みタイルだけにする
/* 埋め込みタイルを探す。その倍率のタイルがなければ、1段・2段あらいタイルを拡大して使う */
async function packTile(c) {
  for (let dz = 0; c.z - dz >= 14; dz++) {
    const z = c.z - dz, x = c.x >> dz, y = c.y >> dz, pid = packFor(z, x, y);
    if (!pid) continue;
    const pk = await loadPack(pid), src = pk[`${z}/${x}/${y}`];
    if (src) return { src, k: 1 << dz, ox: c.x - (x << dz), oy: c.y - (y << dz), exact: dz === 0 };
  }
  return null;
}
function applyBg(div, t) {
  div.style.backgroundImage = `url("${t.src}")`;
  if (t.k > 1) { div.style.backgroundSize = `${256 * t.k}px ${256 * t.k}px`; div.style.backgroundPosition = `${-256 * t.ox}px ${-256 * t.oy}px`; }
  else div.style.backgroundSize = '100% 100%';
}
function makeBaseLayer(opts) {
  const Cls = L.GridLayer.extend({
    createTile(c, done) {
      const div = document.createElement('div'); div.style.backgroundRepeat = 'no-repeat';
      (async () => {
        const t = await packTile(c);
        if (t && t.exact) { applyBg(div, t); done(null, div); return; }
        if (LIVE_TILES) {
          const u = `https://cyberjapandata.gsi.go.jp/xyz/pale/${c.z}/${c.x}/${c.y}.png`, im = new Image();
          im.onload = () => { applyBg(div, { src: u, k: 1 }); done(null, div); };
          im.onerror = () => { LIVE_TILES = false; if (t) applyBg(div, t); done(null, div); };
          im.src = u; return;
        }
        if (t) applyBg(div, t); done(null, div);
      })();
      return div;
    }
  });
  return new Cls(opts);
}
function makeTileLayer(srcFn, opts) {
  const Cls = L.GridLayer.extend({
    createTile(coords, done) {
      const img = document.createElement('img'); img.alt = ''; img.setAttribute('role', 'presentation');
      Promise.resolve(srcFn(coords)).then(src => {
        if (!src) { img.style.visibility = 'hidden'; done(null, img); return; }
        img.onload = () => done(null, img);
        img.onerror = () => { img.removeAttribute('src'); img.style.visibility = 'hidden'; done(null, img); };
        img.src = src;
      });
      return img;
    }
  });
  return new Cls(opts);
}

/* ハザードの読みとり（埋め込んだタイルの色から判定） */
const TD = new Map();
function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
async function tileData(layer, key) {
  const k = layer + '/' + key; if (TD.has(k)) return TD.get(k);
  const src = PACKS.hazard && PACKS.hazard[layer] && PACKS.hazard[layer][key];
  if (!src) { TD.set(k, null); return null; }
  try {
    const img = await loadImg(src);
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, 256, 256).data; TD.set(k, d); return d;
  } catch (e) { TD.set(k, null); return null; }
}
function toTile(lng, lat, z) {
  const n = 2 ** z, x = (lng + 180) / 360 * n, r = lat * Math.PI / 180;
  const y = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n;
  return { x: Math.floor(x), y: Math.floor(y), px: Math.min(255, Math.floor((x % 1) * 256)), py: Math.min(255, Math.floor((y % 1) * 256)) };
}
function inPoly(lat, lng, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if (((yi > lat) !== (yj > lat)) && (lng < (xj - xi) * (lat - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}
const inFuchu = (lat, lng) => BOUNDARY.some(r => inPoly(lat, lng, r));
async function hazardAt(lat, lng) {
  await loadPack('hazard');
  const t = toTile(lng, lat, 15), key = `15/${t.x}/${t.y}`, i = (t.py * 256 + t.px) * 4;
  const out = { flood: 0, collapse: 0, dosha: 0, river: 0, inCity: inFuchu(lat, lng) };
  const rd = await tileData('river', key);
  if (rd && rd[i + 3] > 100) out.river = 1;
  const fd = await tileData('flood', key);
  if (fd && fd[i + 3] > 100) {
    let best = 0, bd = 1e9;
    for (const [r, g, b, c] of FLOOD_PAL) { const d = (fd[i] - r) ** 2 + (fd[i + 1] - g) ** 2 + (fd[i + 2] - b) ** 2; if (d < bd) { bd = d; best = c; } }
    out.flood = best;
  }
  const cd = await tileData('collapse', key);
  if (cd && cd[i + 3] > 25) out.collapse = 1;
  const dd = await tileData('dosha', key);
  if (dd) {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const x = t.px + dx, y = t.py + dy; if (x < 0 || y < 0 || x > 255 || y > 255) continue;
      const j = (y * 256 + x) * 4; if (dd[j + 3] > 100) out.dosha = Math.max(out.dosha, dd[j + 1] < 100 ? 2 : 1);
    }
  }
  return out;
}
function riskScore(h) {
  let s = [0, 1, 3, 4, 5, 5, 5][h.flood] || 0;
  if (h.collapse || h.river) s = 5;
  if (h.dosha === 2) s = 5; else if (h.dosha === 1) s = Math.max(s, 4);
  return s;
}

/* ========= バックエンド（保存・共有・AI） ========= */
const BE = {
  mode: 'local',        // 'local' | 'claude' | 'gas'
  db: null, user: null, sample: null, canWrite: false, isOwner: false, uid: null,
  shared: [], local: lsGet('fbq_local_posts_v1', []), players: [],
  aiMode: 'none',       // 'claude' | 'gas' | 'none'
  listeners: [],
};
const allPosts = () => {
  const m = new Map();
  for (const p of BE.shared) m.set(p.id, p);
  for (const p of BE.local) if (!m.has(p.id)) m.set(p.id, p);
  return [...m.values()].sort((a, b) => b.createdAt - a.createdAt);
};
function postsChanged() { BE.listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } }); }

/* 写真はこの端末の IndexedDB にしまう（ローカル保存のとき） */
const IDB = {
  db: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise(res => {
      try {
        const r = indexedDB.open('fbq', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('photos');
        r.onsuccess = () => { this.db = r.result; res(this.db); };
        r.onerror = () => res(null);
      } catch (e) { res(null); }
    });
  },
  async put(k, v) { const d = await this.open(); if (!d) return; return new Promise(r => { try { const t = d.transaction('photos', 'readwrite'); t.objectStore('photos').put(v, k); t.oncomplete = () => r(); t.onerror = () => r(); } catch (e) { r(); } }); },
  async get(k) { const d = await this.open(); if (!d) return null; return new Promise(r => { try { const q = d.transaction('photos').objectStore('photos').get(k); q.onsuccess = () => r(q.result || null); q.onerror = () => r(null); } catch (e) { r(null); } }); },
};

async function gas(action, payload = {}) {
  const r = await fetch(CONFIG.GAS_URL, { method: 'POST', body: JSON.stringify({ action, ...payload }) });
  const j = await r.json(); if (!j.ok) throw new Error(j.error || 'GAS error'); return j;
}

async function initBackend() {
  // 1) claude.ai のアーティファクトとして開いたとき
  let cl = window.claude;
  for (let i = 0; i < 10 && !cl; i++) { await sleep(150); cl = window.claude; }
  if (cl && typeof cl.use === 'function') {
    const use = n => cl.use(n).catch(() => null);
    const [db, user, sample] = await Promise.all([use('db'), use('user'), use('sample')]);
    BE.sample = sample; if (sample) BE.aiMode = 'claude';
    if (user) {
      BE.user = user;
      try { BE.isOwner = !!(await user.isOwner()); } catch (e) { }
      try { BE.uid = await user.id(); } catch (e) { }
    }
    if (db) {
      BE.db = db; BE.mode = 'claude';
      let cw = null; try { cw = user ? await user.can('data.write') : null; } catch (e) { }
      BE.canWrite = cw !== false;
      if (BE.uid) P.uid = BE.uid;
      subscribeClaude();
    }
  } else if (CONFIG.GAS_URL) {
    BE.mode = 'gas'; BE.aiMode = 'gas'; BE.canWrite = true;
    refreshGas(); setInterval(refreshGas, 60000);
  }
  updateStatusChip();
}
function subscribeClaude() {
  const timer = setTimeout(() => toast('みんなの投稿を読みこめません（あとで自動で表示します）'), 10000);
  BE.db.collection('posts').orderBy('createdAt', 'desc').limit(500).onSnapshot(snap => {
    clearTimeout(timer);
    BE.shared = snap.docs.map(d => ({ ...d.data(), id: d.id, _shared: true }));
    postsChanged();
  }, err => { clearTimeout(timer); console.warn('posts', err); });
  BE.db.collection('players').orderBy('points', 'desc').limit(50).onSnapshot(snap => {
    BE.players = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    if (currentView === 'quest') renderQuest();
  }, err => console.warn('players', err));
}
async function refreshGas() {
  try {
    const j = await gas('list');
    BE.shared = (j.posts || []).map(p => ({ ...p, _shared: true }));
    BE.players = j.players || [];
    postsChanged(); if (currentView === 'quest') renderQuest();
  } catch (e) { console.warn(e); }
}
function updateStatusChip() {
  const c = $('#status-chip');
  if (BE.mode !== 'local' && BE.canWrite) c.textContent = '☁️ みんなと共有中';
  else if (BE.mode !== 'local') c.textContent = '👀 みんなの投稿を表示中（自分の投稿はこの端末に保存）';
  else c.textContent = '📱 この端末に保存';
}
async function savePost(meta, photo) {
  if (BE.mode === 'claude' && BE.canWrite) {
    try {
      await BE.db.doc('photos/' + meta.id).set({ data: photo });
      await BE.db.doc('posts/' + meta.id).set(meta);
      return 'shared';
    } catch (e) {
      console.warn(e);
      if (e && e.code === 'quota_exceeded') toast('共有の保存場所がいっぱいです。この端末に保存します');
      BE.canWrite = false; updateStatusChip();
    }
  } else if (BE.mode === 'gas') {
    try { await gas('add', { post: meta, photo }); refreshGas(); return 'shared'; } catch (e) { console.warn(e); toast('共有に失敗したので、この端末に保存します'); }
  }
  BE.local.unshift(meta); lsSet('fbq_local_posts_v1', BE.local.slice(0, 300));
  await IDB.put(meta.id, photo);
  return 'local';
}
async function getPhoto(p) {
  const loc = await IDB.get(p.id); if (loc) return loc;
  if (p._shared && BE.mode === 'claude') { try { const s = await BE.db.doc('photos/' + p.id).get(); if (s.exists) return s.data().data; } catch (e) { } }
  if (p._shared && BE.mode === 'gas') { try { const j = await gas('photo', { id: p.id }); return j.data; } catch (e) { } }
  return p.thumb;
}
async function deletePost(p) {
  if (p._shared && BE.mode === 'claude') { try { await BE.db.doc('posts/' + p.id).delete(); await BE.db.doc('photos/' + p.id).delete(); } catch (e) { toast('消せませんでした'); return; } }
  BE.local = BE.local.filter(x => x.id !== p.id); lsSet('fbq_local_posts_v1', BE.local);
  postsChanged(); toast('投稿を消しました');
}
let playerTimer = null;
function pushPlayer() {
  clearTimeout(playerTimer);
  playerTimer = setTimeout(async () => {
    const r = rankOf(P.points);
    const doc = { name: P.name || 'ななし', avatar: P.avatar, points: P.points, posts: P.stats.posts, rank: r.t, updatedAt: Date.now() };
    if (BE.mode === 'claude' && BE.canWrite && BE.uid) { try { await BE.db.doc('players/' + BE.uid).set(doc); } catch (e) { } }
    else if (BE.mode === 'gas') { try { await gas('player', { uid: P.uid, player: doc }); } catch (e) { } }
  }, 1500);
}

/* ========= AI判定 ========= */
function aiPrompt(ctx) {
  const hz = [];
  hz.push(ctx.hz.flood ? `多摩川などの洪水で浸水${FLOOD[ctx.hz.flood].label}の想定` : '洪水の浸水想定なし');
  if (ctx.hz.river) hz.push('多摩川の河川敷（堤防の内側）');
  if (ctx.hz.collapse) hz.push('家屋倒壊等氾濫想定区域（堤防決壊で家が流されるおそれ）');
  if (ctx.hz.dosha) hz.push(ctx.hz.dosha === 2 ? '土砂災害特別警戒区域' : '土砂災害警戒区域');
  return `あなたは東京都府中市の「防災まち歩きアプリ」のAI判定係です。小学生から大人までが、まちで撮った写真を投稿します。
写真を見て、地震・大雨・洪水・土砂くずれ・火事のときにどれくらい危ないか、または防災の「そなえ」になる物かを判定してください。

【撮影場所のハザードマップ情報】${hz.join('、')}${ctx.inCity ? '' : '（府中市の外）'}
【投稿者のひとこと】${ctx.comment ? ctx.comment.slice(0, 200) : '（なし）'}

次のJSONだけを返してください（説明文やコードブロックは不要）:
{"kind":"danger|sonae|none","category":"${Object.keys(CATS).join('|')}","level":0,"title":"18文字以内の見出し","reason":"なぜ危ないのか／なぜ役立つのか。小学生にもわかる言葉で70文字以内","advice":"災害のときどうすればいいか。70文字以内","disasters":["地震","大雨・洪水","土砂くずれ","火事"],"privacy":false,"privacy_note":""}

ルール:
- kind: 危険なもの→"danger"、消火器・AED・防災倉庫・避難所の看板・想定浸水深の表示板・給水など防災設備→"sonae"、防災と関係ない写真→"none"
- level（dangerのときだけ1〜5、それ以外は0）: 5=今すぐ危ない（大きく傾いた塀・崩れかけた崖など）、4=災害のとき大きな被害につながりそう、3=注意が必要、2=少し気をつけたい、1=ほとんど危なくない
- ハザードマップ情報は参考にしてよいが、写真に写っている物を中心に判定する
- disasters には関係のある災害だけを入れる
- 人の顔がはっきり写っている、表札・車のナンバー・名札など個人がわかる物が写っている場合は privacy を true にし、privacy_note に短く理由を書く
- こわがらせすぎず、具体的で前向きな言葉にする`;
}
function parseAI(text) {
  const m = String(text || '').match(/\{[\s\S]*\}/); if (!m) throw new Error('no json');
  const o = JSON.parse(m[0]);
  const category = CATS[o.category] ? o.category : (o.kind === 'sonae' ? 'sonae_other' : o.kind === 'none' ? 'none' : 'other');
  const kind = CATS[category].k;
  return {
    kind, category, level: kind === 'danger' ? Math.max(1, Math.min(5, Math.round(+o.level || 1))) : 0,
    title: String(o.title || CATS[category].t).slice(0, 30), reason: String(o.reason || '').slice(0, 160), advice: String(o.advice || '').slice(0, 160),
    disasters: Array.isArray(o.disasters) ? o.disasters.slice(0, 4).map(String) : [], privacy: !!o.privacy, privacy_note: String(o.privacy_note || '').slice(0, 80), ai: true,
  };
}
async function aiJudge(blob, dataUrl, ctx) {
  if (BE.aiMode === 'claude') {
    let lim = null; try { lim = await BE.sample.limits(); } catch (e) { }
    if (lim && !lim.images) throw Object.assign(new Error('images not allowed'), { code: 'no_images' });
    const res = await BE.sample(aiPrompt(ctx), { images: [blob], modelTier: 'default' });
    return parseAI(res.text);
  }
  if (BE.aiMode === 'gas') { const j = await gas('judge', { image: dataUrl, ctx }); return parseAI(j.text); }
  throw Object.assign(new Error('no ai'), { code: 'no_ai' });
}

/* ========= 画像 ========= */
async function readImage(file) {
  const url = URL.createObjectURL(file);
  try { const img = await loadImg(url); return img; } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
}
function resize(img, max, q, type = 'image/jpeg') {
  const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return { url: c.toDataURL(type, q), canvas: c };
}
function squareThumb(img, size = 120) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const s = Math.min(img.naturalWidth, img.naturalHeight);
  c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
  return c.toDataURL('image/jpeg', 0.6);
}
const canvasBlob = (c, q) => new Promise(r => c.toBlob(r, 'image/jpeg', q));
/* 写真のEXIFから位置（GPS）を読む */
async function exifGPS(file) {
  try {
    const buf = new DataView(await file.slice(0, 196608).arrayBuffer());
    if (buf.getUint16(0) !== 0xFFD8) return null;
    let o = 2;
    while (o < buf.byteLength - 4) {
      const mk = buf.getUint16(o), len = buf.getUint16(o + 2);
      if (mk === 0xFFE1 && buf.getUint32(o + 4) === 0x45786966) {
        const t = o + 10, le = buf.getUint16(t) === 0x4949;
        const u16 = p => buf.getUint16(t + p, le), u32 = p => buf.getUint32(t + p, le);
        const ifd0 = u32(4); const n = u16(ifd0); let gps = 0;
        for (let i = 0; i < n; i++) { const e = ifd0 + 2 + i * 12; if (u16(e) === 0x8825) gps = u32(e + 8); }
        if (!gps) return null;
        const g = {}; const gn = u16(gps);
        for (let i = 0; i < gn; i++) {
          const e = gps + 2 + i * 12, tag = u16(e);
          if (tag === 1 || tag === 3) g[tag] = String.fromCharCode(buf.getUint8(t + e + 8));
          if (tag === 2 || tag === 4) { const off = u32(e + 8); const r = k => u32(off + k * 8) / (u32(off + k * 8 + 4) || 1); g[tag] = r(0) + r(1) / 60 + r(2) / 3600; }
        }
        if (g[2] == null || g[4] == null) return null;
        const lat = g[2] * (g[1] === 'S' ? -1 : 1), lng = g[4] * (g[3] === 'W' ? -1 : 1);
        if (!lat || !lng) return null; return { lat, lng };
      }
      if ((mk & 0xFF00) !== 0xFF00) break; o += 2 + len;
    }
  } catch (e) { }
  return null;
}

/* ========= 地図 ========= */
let map, layers = {}, shelterLayer, postLayer, meMarker, routeLine, shelterMarkers = [];
let myLoc = lsGet('fbq_last_loc', null);
const vis = lsGet('fbq_layers', { flood: true, collapse: false, dosha: false, shelters: true, posts: true });

function initMap() {
  map = L.map('map', { zoomControl: false, minZoom: 13, maxZoom: 17, maxBounds: [[35.6216, 139.3946], [35.7286, 139.5703]], maxBoundsViscosity: 0.9, attributionControl: true });
  map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
  map.attributionControl.addAttribution('<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>｜ハザード：<a href="https://disaportal.gsi.go.jp/" target="_blank" rel="noopener">重ねるハザードマップ</a>（国土交通省・東京都）');
  layers.base = makeBaseLayer({ minNativeZoom: 14, maxNativeZoom: 16, maxZoom: 17, minZoom: 13 }).addTo(map);
  const hz = name => makeTileLayer(async c => { const pk = await loadPack('hazard'); return (pk[name] || {})[`${c.z}/${c.x}/${c.y}`] || null; },
    { minNativeZoom: 15, maxNativeZoom: 15, maxZoom: 17, minZoom: 13, opacity: name === 'flood' ? 0.62 : name === 'collapse' ? 0.6 : 0.85, zIndex: name === 'flood' ? 2 : name === 'collapse' ? 3 : 4 });
  layers.flood = hz('flood'); layers.collapse = hz('collapse'); layers.dosha = hz('dosha');
  // 府中市の外をうすく
  const world = [[35.4, 139.1], [35.4, 139.9], [35.95, 139.9], [35.95, 139.1]];
  L.polygon([world, ...BOUNDARY.map(r => r.map(([x, y]) => [y, x]))], { stroke: false, fillColor: '#ffffff', fillOpacity: 0.45, interactive: false }).addTo(map);
  L.polygon(BOUNDARY.map(r => r.map(([x, y]) => [y, x])), { color: '#1d2433', weight: 3, dashArray: '8 6', fill: false, interactive: false }).addTo(map);
  shelterLayer = L.layerGroup(); postLayer = L.layerGroup();
  drawShelters(); applyLayers();
  const b = L.latLngBounds(BOUNDARY[0].map(([x, y]) => [y, x]));
  map.fitBounds(b, { padding: [10, 10] });
  if (map.getZoom() < 13) map.setZoom(13);
  $$('#layer-chips .lchip').forEach(btn => btn.addEventListener('click', () => {
    const l = btn.dataset.l; vis[l] = !vis[l]; lsSet('fbq_layers', vis); applyLayers();
  }));
  const zc = () => $('#map').classList.toggle('zlow', map.getZoom() < 14); map.on('zoomend', zc); zc();
  $('#fab-fit').onclick = () => map.flyToBounds(b, { padding: [10, 10], duration: 0.6 });
  $('#fab-here').onclick = () => checkHere();
  if (myLoc) setMe(myLoc, false);
}
function applyLayers() {
  for (const k of ['flood', 'collapse', 'dosha']) { if (vis[k]) layers[k].addTo(map); else layers[k].remove(); }
  if (vis.shelters) shelterLayer.addTo(map); else shelterLayer.remove();
  if (vis.posts) postLayer.addTo(map); else postLayer.remove();
  $$('#layer-chips .lchip').forEach(b => b.classList.toggle('on', !!vis[b.dataset.l]));
  renderLegend();
}
let legendOpen = lsGet('fbq_legend', window.innerWidth >= 560);
function renderLegend() {
  const el = $('#legend');
  const any = vis.flood || vis.collapse || vis.dosha;
  if (!any) { el.classList.add('hide'); return; } el.classList.remove('hide');
  if (!legendOpen) { el.className = 'legend mini'; el.innerHTML = '🗺️ はんれい ▲'; el.onclick = () => { legendOpen = true; lsSet('fbq_legend', true); renderLegend(); }; return; }
  el.className = 'legend'; el.onclick = null;
  let h = '<button class="x" aria-label="はんれいを小さくする">▼</button>';
  if (vis.flood) { h += `<div class="b" style="margin-bottom:2px">🌊 浸水の深さ（想定最大）</div>`; for (let i = 4; i >= 1; i--) h += `<div class="lg"><span class="sw" style="background:${FLOOD[i].col}"></span>${FLOOD[i].label}<span class="muted" style="font-size:11px">${FLOOD[i].short}</span></div>`; }
  if (vis.collapse) h += `<div class="lg" style="margin-top:4px"><span class="sw" style="background:repeating-linear-gradient(45deg,#7b1fa2 0 3px,#e8d4ef 3px 6px)"></span>家がこわれるおそれ</div>`;
  if (vis.dosha) h += `<div class="lg" style="margin-top:4px"><span class="sw" style="background:#ffc800"></span>土砂 警戒区域</div><div class="lg"><span class="sw" style="background:#e60012"></span>土砂 特別警戒区域</div>`;
  el.innerHTML = h;
  $('.x', el).onclick = e => { e.stopPropagation(); legendOpen = false; lsSet('fbq_legend', false); renderLegend(); };
}
function shelterOk(s, dis) { return DISASTERS[dis].need.every(f => s.f.includes(f)); }
function drawShelters(dis = null, selIdx = -1) {
  shelterLayer.clearLayers(); shelterMarkers = [];
  SHELTERS.forEach((s, i) => {
    let cls = 'sm'; if (dis) cls += shelterOk(s, dis) ? ' ok' : ' ng'; if (i === selIdx) cls += ' sel';
    const icon = L.divIcon({ className: '', html: `<div class="${cls}">避</div>`, iconSize: [30, 30], iconAnchor: [15, 15] });
    const m = L.marker([s.lat, s.lng], { icon, title: s.n, zIndexOffset: i === selIdx ? 1000 : (dis && shelterOk(s, dis) ? 500 : 0) }).addTo(shelterLayer);
    m.on('click', () => openShelter(i));
    shelterMarkers.push(m);
  });
}
function drawPosts() {
  if (!postLayer) return; postLayer.clearLayers();
  for (const p of allPosts()) {
    if (typeof p.lat !== 'number') continue;
    const cls = p.kind === 'sonae' ? 'sonae' : p.kind === 'none' ? 'none' : 'l' + p.level;
    const badge = p.kind === 'sonae' ? (CATS[p.category] || CATS.sonae_other).e : p.kind === 'danger' ? '★' + p.level : '';
    const inner = p.thumb ? `<img src="${esc(p.thumb)}" alt="">` : `<span class="em">${(CATS[p.category] || CATS.other).e}</span>`;
    const icon = L.divIcon({ className: '', html: `<div class="pm ${cls}">${inner}</div>${badge ? `<span class="pmb">${badge}</span>` : ''}`, iconSize: [42, 42], iconAnchor: [21, 21] });
    L.marker([p.lat, p.lng], { icon, title: p.title, zIndexOffset: 200 + (p.level || 0) * 10 }).on('click', () => openPost(p)).addTo(postLayer);
  }
}
function setMe(loc, fly = true) {
  myLoc = { lat: loc.lat, lng: loc.lng }; lsSet('fbq_last_loc', myLoc);
  if (!meMarker) meMarker = L.marker([loc.lat, loc.lng], { icon: L.divIcon({ className: '', html: '<div class="me-dot"></div>', iconSize: [22, 22], iconAnchor: [11, 11] }), zIndexOffset: 2000, interactive: false }).addTo(map);
  else meMarker.setLatLng([loc.lat, loc.lng]);
  if (fly) map.flyTo([loc.lat, loc.lng], Math.max(map.getZoom(), 16), { duration: 0.6 });
}

/* 位置：GPS → ダメなら地図で「＋」を合わせる */
function tryGPS(timeout = 7000) {
  return new Promise(res => {
    if (!navigator.geolocation) return res(null);
    let done = false; const t = setTimeout(() => { if (!done) { done = true; res(null); } }, timeout + 500);
    try {
      navigator.geolocation.getCurrentPosition(p => { if (!done) { done = true; clearTimeout(t); res({ lat: p.coords.latitude, lng: p.coords.longitude, src: 'gps' }); } },
        () => { if (!done) { done = true; clearTimeout(t); res(null); } }, { enableHighAccuracy: true, timeout, maximumAge: 30000 });
    } catch (e) { done = true; clearTimeout(t); res(null); }
  });
}
let pickResolve = null, pickReturn = null;
function pickLocation(title, sub, start) {
  return new Promise(res => {
    pickResolve = res; pickReturn = currentView; $('#toast').classList.remove('on');
    const sheetWasOpen = $('#sheet').classList.contains('on');
    pickLocation._sheet = sheetWasOpen ? { title: $('#sheet-title').innerHTML, body: $('#sheet-body'), cls: $('#sheet').className } : null;
    if (sheetWasOpen) { $('#sheet').classList.remove('on'); $('#sheet-bg').classList.remove('on'); }
    show('map', true);
    $('#picker-title').innerHTML = title || 'いまいる場所に「＋」を合わせてね';
    $('#picker-sub').innerHTML = sub || '地図をうごかして、まん中の＋を合わせます';
    document.body.classList.add('picking'); $('#picker').classList.add('on');
    const s = start || myLoc;
    if (s) map.setView([s.lat, s.lng], Math.max(map.getZoom(), 16)); else if (map.getZoom() < 15) map.setZoom(15);
  });
}
function endPick(val) {
  document.body.classList.remove('picking'); $('#picker').classList.remove('on');
  const r = pickResolve; pickResolve = null;
  if (pickReturn && pickReturn !== 'map') show(pickReturn, true);
  if (pickLocation._sheet) { $('#sheet').className = pickLocation._sheet.cls; $('#sheet-bg').classList.add('on'); }
  if (r) r(val);
}
$('#picker-ok').onclick = () => { const c = map.getCenter(); endPick({ lat: c.lat, lng: c.lng, src: 'pick' }); };
$('#picker-cancel').onclick = () => endPick(null);
async function getLocation(title, sub) {
  toast('📡 いまいる場所をさがしています…', 3000);
  const g = await tryGPS();
  if (g) { toast('📍 GPSで場所がわかりました'); return g; }
  return pickLocation(title, sub || 'GPSが使えないので、地図をうごかして＋を合わせてね');
}

/* ========= 画面切りかえ ========= */
let currentView = 'map';
function show(v, silent) {
  currentView = v;
  $$('.view').forEach(x => x.classList.toggle('on', x.id === 'v-' + v));
  $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  if (v === 'map') setTimeout(() => map.invalidateSize(), 50);
  if (silent) return;
  if (v === 'quest') renderQuest();
  if (v === 'feed') renderFeed();
  if (v === 'post') renderPost();
}
$$('#nav button').forEach(b => b.onclick = () => { if (pickResolve) endPick(null); show(b.dataset.v); });

/* ========= シート・モーダル ========= */
function openSheet(title, html, opts = {}) {
  const sh = $('#sheet');
  $('#sheet-title').innerHTML = title; $('#sheet-body').innerHTML = html;
  sh.className = opts.emer ? 'emer' : ''; sh.scrollTop = 0;
  requestAnimationFrame(() => { sh.classList.add('on'); $('#sheet-bg').classList.toggle('on', !opts.noBg); });
  sheetOnClose = opts.onClose || null;
  return $('#sheet-body');
}
let sheetOnClose = null;
function closeSheet() { $('#sheet').classList.remove('on'); $('#sheet-bg').classList.remove('on'); const f = sheetOnClose; sheetOnClose = null; if (f) f(); }
$('#sheet-close').onclick = closeSheet; $('#sheet-bg').onclick = closeSheet;
function modal(html, btns = [{ t: 'OK', cls: 'primary' }]) {
  return new Promise(res => {
    const m = $('#modal'); m.innerHTML = html + `<div class="row" style="margin-top:16px;justify-content:center;flex-wrap:wrap">${btns.map((b, i) => `<button class="btn ${b.cls || ''}" data-i="${i}">${b.t}</button>`).join('')}</div>`;
    $('#modal-bg').classList.add('on');
    $$('button[data-i]', m).forEach(b => b.onclick = () => { $('#modal-bg').classList.remove('on'); res(+b.dataset.i); });
  });
}
function confetti(n = 24) {
  const em = ['⭐', '🎉', '✨', '🌟', '🎊'];
  for (let i = 0; i < n; i++) {
    const s = document.createElement('div'); s.className = 'confetti'; s.textContent = em[i % em.length];
    s.style.left = Math.random() * 100 + 'vw'; s.style.animationDuration = (1.6 + Math.random() * 1.6) + 's'; s.style.animationDelay = (Math.random() * 0.4) + 's';
    document.body.appendChild(s); setTimeout(() => s.remove(), 3800);
  }
}

/* ========= ポイント・バッジ・ミッション ========= */
async function award(pts, why) {
  if (pts <= 0) return;
  const before = rankOf(P.points);
  P.points += pts; saveP(); updateHeader();
  const pop = document.createElement('div'); pop.className = 'pop'; pop.textContent = `+${pts}pt`; document.body.appendChild(pop); setTimeout(() => pop.remove(), 1500);
  if (why) toast(`⭐ ${why} +${pts}pt`);
  const after = rankOf(P.points);
  pushPlayer();
  if (after !== before) {
    await sleep(900); confetti(30);
    await modal(`<div class="e">${after.e}</div><h2 style="margin:6px 0">レベルアップ！</h2><p>「<b>${after.t}</b>」になったよ！</p>`, [{ t: 'やったね！', cls: 'yellow big' }]);
  }
}
async function bump(key, n = 1) {
  const d = day(); d[key] = (d[key] || 0) + n; saveP();
  await checkMissions(); await checkBadges();
}
function todaysMissions() {
  const k = todayKey(); let seed = 0; for (const ch of k) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const arr = MISSIONS.slice(); const out = [];
  while (out.length < 3 && arr.length) { seed = (seed * 1103515245 + 12345) >>> 0; out.push(arr.splice(seed % arr.length, 1)[0]); }
  return out;
}
async function checkMissions() {
  const k = todayKey(), d = day(); P.missionDone[k] = P.missionDone[k] || [];
  for (const m of todaysMissions()) {
    if (P.missionDone[k].includes(m.id)) continue;
    if ((d[m.key] || 0) >= m.n) {
      P.missionDone[k].push(m.id); saveP();
      for (const kk of Object.keys(P.missionDone)) if (kk !== k) delete P.missionDone[kk];
      await sleep(400); confetti(16); toast(`🎯 ミッション達成！「${m.t}」`, 3200); await award(15);
    }
  }
}
async function checkBadges() {
  const s = statsAll();
  for (const b of BADGES) {
    if (P.badges[b.id] || !b.ok(s)) continue;
    P.badges[b.id] = Date.now(); saveP();
    await sleep(500); confetti(20);
    await modal(`<div class="e">${b.e}</div><h2 style="margin:6px 0">バッジゲット！</h2><p><b>${b.t}</b><br><span class="muted">${b.d}</span></p>`, [{ t: 'うれしい！', cls: 'yellow big' }]);
  }
}
function updateHeader() {
  const r = rankOf(P.points);
  $('#hdr-lv').textContent = r.e; $('#hdr-pts').textContent = P.points;
  $('#hdr-sub').textContent = P.name ? `${P.avatar} ${P.name}｜${r.t}` : 'みつけて・まもって・レベルアップ';
}
$('#pts-pill').onclick = () => show('quest');

/* ========= いまいる場所の危険度 ========= */
function houseSVG(fl) {
  const h = [0, 8, 46, 84, 110, 110, 110][fl] || 0;
  return `<svg class="house" width="92" height="112" viewBox="0 0 92 112" aria-hidden="true">
    <path d="M10 48 L46 14 L82 48 V106 H10 Z" fill="#fff" stroke="#1d2433" stroke-width="3"/>
    <line x1="10" y1="77" x2="82" y2="77" stroke="#1d2433" stroke-width="2" stroke-dasharray="4 3"/>
    <rect x="20" y="56" width="16" height="13" fill="#bfe3ff" stroke="#1d2433" stroke-width="2"/><rect x="56" y="56" width="16" height="13" fill="#bfe3ff" stroke="#1d2433" stroke-width="2"/>
    <rect x="40" y="84" width="14" height="22" fill="#ffd27a" stroke="#1d2433" stroke-width="2"/>
    <text x="84" y="70" font-size="9" font-weight="800" fill="#1d2433" text-anchor="end">2F</text><text x="84" y="100" font-size="9" font-weight="800" fill="#1d2433" text-anchor="end">1F</text>
    ${h ? `<rect x="2" y="${106 - h}" width="88" height="${h}" fill="#2f80ed" fill-opacity=".55"/><path d="M2 ${106 - h} q6 -4 12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0" fill="none" stroke="#1565c0" stroke-width="2.5"/>` : ''}
    <line x1="0" y1="106" x2="92" y2="106" stroke="#1d2433" stroke-width="3"/></svg>`;
}
function hzRows(h) {
  let s = h.river ? `<div class="hz-row"><div class="i">🏞️</div><div><div class="t">多摩川の<span class="tag red">河川敷（堤防の内側）</span></div><div class="muted">大雨のときは川の水が流れてくる場所です。雨がふりだしたら近づかない！</div></div></div>` : '';
  s += `<div class="hz-row"><div class="i">🌊</div><div class="grow"><div class="t">${R('洪水', 'こうずい')}（多摩川などがあふれたら）：${h.flood ? FLOOD[h.flood].label : 'なし'}</div><div class="muted">${FLOOD[h.flood].kid}</div></div>${h.flood ? houseSVG(h.flood) : ''}</div>`;
  s += `<div class="hz-row"><div class="i">🏚️</div><div><div class="t">家がこわれるおそれ：${h.collapse ? '<span class="tag red">あり</span>' : 'なし'}</div><div class="muted">${h.collapse ? '堤防がこわれると、はげしい水の流れや川岸のけずれで家がこわれるおそれがあります。早めに遠くへ避難が必要。' : '家屋倒壊等氾濫想定区域ではありません。'}</div></div></div>`;
  s += `<div class="hz-row"><div class="i">⛰️</div><div><div class="t">土砂くずれ：${h.dosha === 2 ? '<span class="tag red">特別警戒区域</span>' : h.dosha === 1 ? '<span class="tag yellow">警戒区域</span>' : 'なし'}</div><div class="muted">${h.dosha ? '大雨のときは崖からはなれて、早めに避難しましょう。' : '土砂災害警戒区域ではありません（すぐ近くに崖があれば注意）。'}</div></div></div>`;
  s += `<div class="hz-row"><div class="i">🏚️</div><div><div class="t">地震</div><div class="muted">地震は府中市のどこでも起こります。ブロック塀・自動販売機・ガラスに注意。</div></div></div>`;
  return s;
}
function nearbyPosts(loc, r = 200) { return allPosts().filter(p => typeof p.lat === 'number' && distM(loc, p) <= r); }
async function checkHere() {
  const loc = await getLocation('いまいる場所に「＋」を合わせてね');
  if (!loc) return;
  setMe(loc);
  const h = await hazardAt(loc.lat, loc.lng), sc = riskScore(h), rk = RISK[sc];
  const near = nearbyPosts(loc), danger = near.filter(p => p.kind === 'danger'), sonae = near.filter(p => p.kind === 'sonae');
  const sh = SHELTERS.map((s, i) => ({ s, i, d: distM(loc, s) })).sort((a, b) => a.d - b.d);
  const nFlood = sh.find(x => shelterOk(x.s, 'flood')), nQuake = sh.find(x => shelterOk(x.s, 'quake'));
  openSheet('📍 いまいる場所の危険度', `
    ${h.inCity ? '' : '<p class="tag yellow" style="display:inline-block">府中市の外です（地図のデータは府中市のまわりだけ）</p>'}
    <div class="row"><div class="risk-face">${rk.face}</div><div class="grow"><div class="b" style="font-size:20px">${rk.label}</div>
      <div class="meter">${[1, 2, 3, 4, 5].map(i => `<span class="${sc >= i ? 'on s' + i : ''}"></span>`).join('')}</div>
      <div class="muted">ハザードマップ（想定最大規模）による判定</div></div></div>
    ${hzRows(h)}
    <div class="hz-row"><div class="i">📸</div><div><div class="t">まわり200mで みんなが見つけたもの</div><div class="muted">危険 ${danger.length}件（★4以上 ${danger.filter(p => p.level >= 4).length}件）／そなえ ${sonae.length}件</div></div></div>
    <div class="card" style="margin-top:10px"><h3>🏫 近くの${R('避難所', 'ひなんじょ')}</h3>
      ${nFlood ? `<div>🌊 大雨・洪水のとき：<b>${esc(nFlood.s.n)}</b>（${dirName(bearing(loc, nFlood.s))}へ ${fmtDist(nFlood.d)}）</div>` : ''}
      ${nQuake ? `<div>🏚️ 地震のとき：<b>${esc(nQuake.s.n)}</b>（${dirName(bearing(loc, nQuake.s))}へ ${fmtDist(nQuake.d)}）</div>` : ''}
      <div class="muted" style="margin-top:6px">※ 災害のときは、府中市が開設した避難所の情報を確認してね</div></div>
    <button class="btn red block big" id="go-emer">🆘 災害モードで避難ルートを見る</button>`);
  $('#go-emer').onclick = () => { closeSheet(); openEmergency(); };
  P.stats.risk++; saveP(); await bump('risk'); await award(day().riskPts ? 0 : 5, 'いまいる場所チェック'); day().riskPts = 1; saveP();
}

/* ========= 避難所カード ========= */
function shelterFlags(s) {
  return ['1', '2', '4', '6'].map(f => `<span class="tag ${s.f.includes(f) ? 'green' : 'gray'}">${s.f.includes(f) ? '○' : '×'} ${SH_FLAGS[f]}</span>`).join(' ');
}
function shelterWhy(s, floodOk) {
  if (floodOk) return '大雨・洪水のときにも使える避難所です。';
  if (s.fl) return `ここは浸水（${FLOOD[s.fl].label}）が想定されるので、大雨・洪水のときの避難先にはなりません。地震などのときに使います。`;
  if (s.f.includes('1') && !s.f.includes('2')) return '土砂災害警戒区域にあるため、大雨のときは避難所として使いません（府中市水害ハザードマップより）。';
  return '大雨・洪水のときの避難場所には指定されていません。地震などのときに使う場所です。';
}
function openShelter(i) {
  const s = SHELTERS[i], got = P.cards[s.n];
  const floodOk = shelterOk(s, 'flood');
  const body = openSheet(`🏫 ${esc(s.n)}`, `
    <div class="muted">府中市${esc(s.a)}</div>
    <div style="margin:8px 0">${shelterFlags(s)}</div>
    <div class="muted">この場所の浸水想定：<b>${s.fl ? FLOOD[s.fl].label : 'なし'}</b>${s.co ? '／<b style="color:#a1121e">家屋倒壊等氾濫想定区域</b>' : ''}</div>
    <div class="card" style="margin-top:12px" id="card-q">
      ${got ? `<h3>✅ 避難所カード ゲット済み！</h3><p class="muted">${shelterWhy(s, floodOk)}</p>`
      : `<h3>🃏 避難所カードクイズ</h3><p><b>この避難所は「大雨・洪水」のときに使える？</b></p>
        <div class="row"><button class="btn green grow big" data-a="1">○ 使える</button><button class="btn red grow big" data-a="0">× 使えない</button></div>
        <p class="muted" style="margin-top:8px">ヒント：上の浸水想定や○×を見てみよう</p>`}
    </div>
    ${myLoc ? `<div class="muted">いまの場所から ${dirName(bearing(myLoc, s))}へ ${fmtDist(distM(myLoc, s))}</div>` : ''}
    <a class="btn block" style="margin-top:10px" href="https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}" target="_blank" rel="noopener">🗺️ Googleマップで見る</a>`);
  $$('[data-a]', body).forEach(b => b.onclick = async () => {
    const ans = b.dataset.a === '1', ok = ans === floodOk;
    const box = $('#card-q', body);
    if (ok) {
      P.cards[s.n] = Date.now(); saveP();
      box.innerHTML = `<h3>⭕ せいかい！ カードゲット！</h3><p>${shelterWhy(s, floodOk)}</p>`;
      confetti(14); await award(5, '避難所カード'); await bump('cards');
    } else {
      box.innerHTML = `<h3>😢 ざんねん…</h3><p>じつは… ${shelterWhy(s, floodOk)}</p><button class="btn yellow" id="retry">もう一回</button>`;
      $('#retry', box).onclick = () => openShelter(i);
    }
  });
}

/* ========= 災害モード ========= */
let emer = { dis: null, loc: null, sel: -1 };
function openEmergency() {
  document.body.classList.add('emer'); show('map', true);
  emer = { dis: null, loc: emer.loc || null, sel: -1 };
  emerStep1();
}
function exitEmergency() {
  document.body.classList.remove('emer');
  if (routeLine) { routeLine.remove(); routeLine = null; }
  drawShelters(); applyLayers(); updateHeader();
}
function emerCalls() {
  return `<div class="call-row" style="margin:10px 0">
    <a class="call" href="tel:119"><b>119</b><span>火事・救急</span></a>
    <a class="call" href="tel:110"><b>110</b><span>事件・事故</span></a>
    <a class="call" href="tel:171"><b>171</b><span>災害用伝言ダイヤル</span></a></div>`;
}
function emerStep1() {
  const b = openSheet('🆘 災害モード', `
    <p class="b" style="margin:4px 0 2px;font-size:18px">あわてないで。まず、自分の命を守ろう。</p>
    <div class="emer-step">STEP 1 ／ どんな災害？</div>
    <div class="dis-grid">${Object.entries(DISASTERS).map(([k, d]) => `<button class="dis-btn" data-d="${k}"><span class="e">${d.e}</span>${d.t}<small>${d.sub}</small></button>`).join('')}</div>
    ${emerCalls()}
    <details class="card" style="margin-top:6px"><summary class="b">📢 警戒レベルと、とるべき行動</summary>
      <table class="lvl-table" style="margin-top:8px">
        <tr><td style="background:#1d2433;color:#fff">5</td><td><b>緊急安全確保</b>：すでに災害が起きている。命を守る行動を！（避難できないときは2階以上・崖と反対側の部屋へ）</td></tr>
        <tr><td style="background:#7b1fa2;color:#fff">4</td><td><b>避難指示</b>：危険な場所から<b>全員避難</b></td></tr>
        <tr><td style="background:#e63946;color:#fff">3</td><td><b>高齢者等避難</b>：お年寄り・障がいのある人・小さな子どもがいる家は避難</td></tr></table></details>
    <p class="muted">※ このアプリの情報は「想定」です。本当の災害のときは、府中市・気象庁・テレビ・ラジオの情報にしたがってね。</p>
    <div class="row wrapr" style="gap:8px"><a class="btn" href="https://www.city.fuchu.tokyo.jp/bosaibohan/index.html" target="_blank" rel="noopener">府中市 防犯・防災</a><a class="btn" href="https://www.jma.go.jp/bosai/risk/" target="_blank" rel="noopener">気象庁キキクル</a><a class="btn" href="https://www.city.fuchu.tokyo.jp/bosaibohan/kishou-jyoukyou/index.html" target="_blank" rel="noopener">多摩川の状況</a></div>
    <button class="btn block" style="margin-top:14px" id="emer-exit">災害モードをおわる</button>`, { emer: true, noBg: true, onClose: exitEmergency });
  $$('[data-d]', b).forEach(x => x.onclick = () => { emer.dis = x.dataset.d; emerStep2(); });
  $('#emer-exit', b).onclick = closeSheet;
}
async function emerStep2() {
  const loc = await getLocation('いまいる場所に「＋」を合わせてね', 'わからないときは、家や学校など近くの場所でOK');
  if (!loc) { emerStep1(); return; }
  emer.loc = loc; setMe(loc, false);
  emerResult();
}
function floodAdvice(h) {
  if (h.river) return { lv: 'lv5', big: 'ここは川の中（河川敷）！すぐはなれて', p: ['堤防の内側は、大雨のとき水が流れてくる場所です。', 'すぐに堤防の外へ出て、川からはなれた北の方の避難所へ。'] };
  if (h.collapse) return { lv: 'lv5', big: '家にいると危険！早めに「立ち退き避難」', p: ['ここは、堤防がこわれると家がこわれたり流されたりするおそれがある区域です。', '明るいうちに、浸水しない北の方の避難所へ。間に合わないときは、じょうぶな建物の高い階へ。'] };
  if (h.flood >= 3) return { lv: 'lv5', big: '2階までつかるおそれ。早めに避難所へ', p: ['想定される浸水は' + FLOOD[h.flood].label + '。家の中にいても危険です。', '「高齢者等避難」「避難指示」が出たらすぐ、川からはなれた北の方の避難所へ。'] };
  if (h.flood === 2) return { lv: 'lv4', big: '1階は水につかるおそれ。早めに避難を', p: ['想定される浸水は0.5〜3m。1階にいるのは危険です。', '早めに避難所へ。外が危ないときは、2階以上（できれば3階以上）へ。'] };
  if (h.flood === 1) return { lv: 'lv3', big: '床下浸水くらいのおそれ', p: ['想定される浸水は0.5m未満。2階以上がある家なら、家にいる「在宅避難」も考えられます。', '道が水につかる前に行動を。水がたまった道は歩かない。'] };
  if (h.dosha) return { lv: 'lv4', big: '近くで土砂くずれのおそれ', p: ['大雨のときは崖からはなれ、早めに避難所へ。'] };
  return { lv: 'lv0', big: '洪水で浸水する想定はない場所', p: ['むりに外へ出ず、家の中の安全な場所にいる「在宅避難」も選べます。', 'ただし、府中市から避難の呼びかけがあれば、それにしたがってね。用水路・側溝には近づかない。'] };
}
const TIPS = {
  flood: ['川・用水路・側溝に近づかない', '避難は明るいうちに、早めに', '水がたまった道は歩かない（足元が見えない）', '長ぐつより、ひもで結べる運動ぐつ', '間に合わないときは2階以上へ（垂直避難）'],
  quake: ['まず頭を守る（だんごむしのポーズ）', 'ゆれがおさまったら火の元を確認', 'ブロック塀・自動販売機・ガラスからはなれる', '家を出るときはブレーカーを落とす', '家がこわれそうなら避難所へ'],
  dosha: ['崖・斜面からはなれる', '避難できないときは、崖と反対側の2階の部屋へ', '小石が落ちる・わき水がにごる・地鳴り＝前ぶれ。すぐ逃げる', '雨がやんでも、しばらく崖に近づかない'],
  fire: ['ハンカチで口と鼻をおさえ、姿勢を低く', '煙と反対の方向（風上）へ逃げる', '大きな火事は、広い公園などの避難場所へ', 'エレベーターは使わない'],
};
async function emerResult() {
  const loc = emer.loc, dis = emer.dis, D = DISASTERS[dis];
  const h = await hazardAt(loc.lat, loc.lng);
  const list = SHELTERS.map((s, i) => ({ s, i, d: distM(loc, s), br: bearing(loc, s) })).filter(x => shelterOk(x.s, dis)).sort((a, b) => a.d - b.d).slice(0, 4);
  let adv;
  if (dis === 'flood') adv = floodAdvice(h);
  else if (dis === 'dosha') adv = h.dosha ? { lv: 'lv5', big: 'ここは土砂災害の区域！すぐ崖からはなれて', p: ['避難所へ急いで。間に合わないときは、崖と反対側の2階へ。'] } : { lv: 'lv3', big: '近くに崖や斜面があれば、はなれよう', p: ['ハザードマップではこの場所は土砂災害警戒区域ではありません。'] };
  else if (dis === 'quake') adv = { lv: 'lv4', big: 'まず身の安全。ゆれがおさまってから行動', p: ['家がこわれそう・火事が近いときは避難所へ。家が無事なら在宅避難もできます。'] };
  else adv = { lv: 'lv4', big: '煙をすわないように、風上の広い場所へ', p: ['大規模な火事のときの避難場所（広い公園など）へ。'] };
  drawShelters(dis); shelterLayer.addTo(map);
  const b = openSheet(`${D.e} ${D.t}のとき`, `
    <div class="emer-step">STEP 2 ／ いまいる場所</div>
    <div class="alert-box ${adv.lv}"><span class="big">${adv.big}</span>${adv.p.map(x => `<p>${x}</p>`).join('')}</div>
    <div class="emer-step" style="margin-top:12px">STEP 3 ／ ${D.t}のときに使える近くの${R('避難所', 'ひなんじょ')}</div>
    <div id="shel-list">${list.map((x, k) => `
      <button class="shel" data-i="${x.i}">
        <span class="arrow"><svg width="28" height="28" viewBox="0 0 28 28" style="transform:rotate(${Math.round(x.br)}deg)"><path d="M14 2 L24 22 L14 17 L4 22 Z" fill="#fff" stroke="#1d2433" stroke-width="2" stroke-linejoin="round"/></svg></span>
        <span class="grow"><span class="nm">${k === 0 ? '⭐ ' : ''}${esc(x.s.n)}</span><br><span class="meta">${dirName(x.br)}の方向・府中市${esc(x.s.a)}</span></span>
        <span class="dist">${fmtDist(x.d)}<small>歩いて約${walkMin(x.d)}分</small></span></button>`).join('')}</div>
    <p class="muted">矢印は「地図の上が北」としたときの方向です。距離はまっすぐ測ったもの。</p>
    <div id="route-acts"></div>
    <div class="card" style="margin-top:10px"><h3>✅ ${D.t}のときに気をつけること</h3><ul class="tips">${TIPS[dis].map(t => `<li>${t}</li>`).join('')}</ul></div>
    ${emerCalls()}
    <div class="row" style="gap:8px"><button class="btn grow" id="re-dis">災害をえらびなおす</button><button class="btn grow" id="re-loc">場所をえらびなおす</button></div>
    <button class="btn block" style="margin-top:10px" id="emer-exit">災害モードをおわる</button>`, { emer: true, noBg: true, onClose: exitEmergency });
  $$('.shel', b).forEach(x => x.onclick = () => selectRoute(+x.dataset.i));
  $('#re-dis', b).onclick = () => emerStep1();
  $('#re-loc', b).onclick = () => emerStep2();
  $('#emer-exit', b).onclick = closeSheet;
  if (list.length) selectRoute(list[0].i, false);
}
async function selectRoute(i, user = true) {
  const s = SHELTERS[i], loc = emer.loc; emer.sel = i;
  drawShelters(emer.dis, i);
  if (routeLine) routeLine.remove();
  routeLine = L.polyline([[loc.lat, loc.lng], [s.lat, s.lng]], { color: '#e63946', weight: 6, dashArray: '2 12', lineCap: 'round' }).addTo(map);
  map.fitBounds(routeLine.getBounds(), { paddingTopLeft: [40, 60], paddingBottomRight: [40, Math.round(window.innerHeight * 0.55)], maxZoom: 17 });
  $$('.shel').forEach(x => x.classList.toggle('sel', +x.dataset.i === i));
  const ra = $('#route-acts');
  if (ra) ra.innerHTML = `<a class="btn green block big" href="https://www.google.com/maps/dir/?api=1&origin=${loc.lat},${loc.lng}&destination=${s.lat},${s.lng}&travelmode=walking" target="_blank" rel="noopener">🚶 「${esc(s.n)}」まで道案内（Googleマップ）</a>
    <button class="btn block" style="margin-top:8px" id="see-map">🗺️ 地図を大きく見る</button>`;
  const sm = $('#see-map'); if (sm) sm.onclick = () => { $('#sheet').classList.remove('on'); showEmerReopen(); };
  if (user) {
    if (!day().drillPts) { day().drillPts = 1; P.stats.drill++; saveP(); await bump('drill'); await award(10, '避難ルートの確認'); }
  }
}
function showEmerReopen() {
  let btn = $('#emer-reopen');
  if (!btn) { btn = document.createElement('button'); btn.id = 'emer-reopen'; btn.className = 'btn red big'; btn.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(16px + var(--safe-bottom));z-index:1400'; btn.textContent = '🆘 避難所リストにもどる'; document.body.appendChild(btn); }
  btn.classList.remove('hide');
  btn.onclick = () => { btn.classList.add('hide'); $('#sheet').classList.add('on'); };
}
$('#sos-btn').onclick = () => {
  if (document.body.classList.contains('emer')) { const r = $('#emer-reopen'); if (r) r.classList.add('hide'); closeSheet(); return; }
  if (pickResolve) endPick(null);
  openEmergency();
};

/* ========= 投稿（みつける） ========= */
let draft = null;
function renderPost() {
  const w = $('#post-wrap');
  if (!draft || draft.step === 'pick') {
    draft = { step: 'pick' };
    w.innerHTML = `
      <div class="steps"><span class="on"></span><span></span><span></span><span></span></div>
      <h2 style="margin:0 0 4px">📸 まちの「あぶない」「そなえ」をみつけよう</h2>
      <p class="muted" style="margin:0 0 12px">写真をとって投稿すると、AIが災害のときの危険度を判定して、ポイントがもらえるよ。</p>
      <label class="drop" for="file-in"><div class="e">📷</div><div class="b" style="font-size:19px">写真をとる・えらぶ</div><div class="muted">タップしてカメラかアルバムから</div></label>
      <div class="card" style="margin-top:16px"><h3>🔎 こんなものを さがしてみよう</h3>
        <div class="cat-grid">${['block', 'fall', 'topple', 'water', 'slope', 'narrow', 'extinguisher', 'aed', 'depth_sign', 'shelter_sign'].map(k => `<div class="cat"><span class="e">${CATS[k].e}</span>${CATS[k].t}</div>`).join('')}</div></div>
      <div class="card"><h3>⚠️ 撮るときのルール</h3>
        <div class="rule"><span class="e">🚸</span><div>車や自転車に気をつけて、安全な場所から撮る。崖・川・工事現場には近づかない。</div></div>
        <div class="rule"><span class="e">🙅</span><div>人の顔、家の表札、車のナンバーはうつさない。</div></div>
        <div class="rule"><span class="e">⛈️</span><div>大雨や地震のときは、撮らずに避難！</div></div></div>`;
    return;
  }
  if (draft.step === 'judging') {
    w.innerHTML = `<div class="steps"><span class="on"></span><span class="on"></span><span class="on"></span><span></span></div>
      <img class="preview" src="${draft.medium}" alt="投稿する写真">
      <div class="card" style="margin-top:14px"><div class="ai-thinking"><span class="spinner"></span><div>AIが写真を見て、危険度を しらべています…<div class="muted" style="font-weight:500">10〜20秒くらいかかるよ</div></div></div></div>`;
    return;
  }
  if (draft.step === 'self') { renderSelfCheck(w); return; }
  if (draft.step === 'confirm') { renderConfirm(w); return; }
  if (draft.step === 'done') { renderDone(w); return; }
}
$('#file-in').addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0]; e.target.value = '';
  if (!f) return;
  if (currentView !== 'post') show('post', true);
  const w = $('#post-wrap'); w.innerHTML = '<div class="card"><div class="ai-thinking"><span class="spinner"></span>写真を読みこみ中…</div></div>';
  try {
    const img = await readImage(f);
    let md = resize(img, 640, 0.7);
    for (const [sz, q] of [[560, 0.6], [480, 0.55], [400, 0.5]]) { if (md.url.length < 200000) break; md = resize(img, sz, q); }
    const ai = resize(img, 1024, 0.8);
    draft = { step: 'locate', medium: md.url, aiUrl: ai.url, aiBlob: await canvasBlob(ai.canvas, 0.8), thumb: squareThumb(img), comment: '' };
    const g = await exifGPS(f);
    let loc = null;
    if (g && distM(g, { lat: 35.672, lng: 139.48 }) < 15000) { loc = { ...g, src: 'exif' }; toast('📍 写真から場所がわかったよ'); }
    if (!loc) {
      const gps = await tryGPS(6000);
      if (gps) loc = gps;
    }
    if (!loc) loc = await pickLocation('写真をとった場所に「＋」を合わせてね', '地図をうごかして、まん中の＋を合わせます');
    if (!loc) { draft = null; if (currentView === 'post') renderPost(); return; }
    draft.loc = loc; draft.hz = await hazardAt(loc.lat, loc.lng);
    draft.step = 'confirm'; show('post', true); renderPost();
  } catch (err) {
    console.error(err); toast('写真を読みこめませんでした。別の写真でためしてね'); draft = null; renderPost();
  }
});
function hzBadges(h) {
  const t = [];
  if (h.flood) t.push(`<span class="tag blue">🌊 浸水${FLOOD[h.flood].label}</span>`);
  if (h.river) t.push('<span class="tag red">🏞️ 河川敷</span>');
  if (h.collapse) t.push('<span class="tag purple">🏚️ 家がこわれる区域</span>');
  if (h.dosha) t.push(`<span class="tag yellow">⛰️ 土砂${h.dosha === 2 ? '特別' : ''}警戒区域</span>`);
  if (!t.length) t.push('<span class="tag gray">ハザード区域外</span>');
  return t.join(' ');
}
function renderConfirm(w) {
  const aiOk = BE.aiMode !== 'none';
  w.innerHTML = `<div class="steps"><span class="on"></span><span class="on"></span><span></span><span></span></div>
    <img class="preview" src="${draft.medium}" alt="投稿する写真">
    <div class="card" style="margin-top:14px">
      <div class="row"><div class="grow"><div class="b">📍 場所 ${draft.loc.src === 'exif' ? '（写真の位置情報）' : draft.loc.src === 'gps' ? '（GPS）' : '（地図でえらんだ）'}</div><div style="margin-top:4px">${hzBadges(draft.hz)}</div></div>
      <button class="btn" id="re-pick">直す</button></div>
      <label class="b" for="cmt" style="display:block;margin-top:12px">ひとこと（なくてもOK）</label>
      <textarea class="inp" id="cmt" rows="2" maxlength="120" placeholder="例：通学路のブロック塀にひびがある">${esc(draft.comment)}</textarea>
    </div>
    ${aiOk ? `<button class="btn primary block big" id="go-ai">🤖 AIで危険度をしらべる</button>
      <button class="btn block" style="margin-top:10px" id="go-self">自分で判定する</button>`
      : `<p class="muted">この画面ではAI判定が使えないので、自分で判定しよう。</p><button class="btn primary block big" id="go-self">✏️ 自分で判定する</button>`}
    <button class="btn block" style="margin-top:10px" id="cancel-post">やめる</button>`;
  $('#cmt').oninput = e => draft.comment = e.target.value;
  $('#re-pick').onclick = async () => { const l = await pickLocation('写真をとった場所に「＋」を合わせてね', '', draft.loc); if (l) { draft.loc = l; draft.hz = await hazardAt(l.lat, l.lng); } show('post', true); renderPost(); };
  $('#cancel-post').onclick = () => { draft = null; renderPost(); };
  $('#go-self').onclick = () => { draft.step = 'self'; draft.self = { category: null, level: 0 }; renderPost(); };
  const ga = $('#go-ai'); if (ga) ga.onclick = runAI;
}
async function runAI() {
  draft.step = 'judging'; renderPost();
  try {
    const r = await aiJudge(draft.aiBlob, draft.aiUrl, { hz: draft.hz, comment: draft.comment, inCity: draft.hz.inCity });
    draft.result = r;
    if (r.privacy) {
      const k = await modal(`<div class="e">🙅</div><h3>個人がわかるものが うつっているかも</h3><p class="muted">${esc(r.privacy_note || '人の顔・表札・車のナンバーなど')}</p><p>うつっていないことを確かめてから投稿してね。</p>`, [{ t: 'とりなおす', cls: 'yellow' }, { t: 'うつっていない', cls: '' }]);
      if (k === 0) { draft = null; renderPost(); return; }
    }
    await finishPost();
  } catch (e) {
    console.warn(e);
    const msg = e && e.code === 'rate_limited' ? 'AIが混みあっています。' : e && e.code === 'not_granted' ? 'AIの利用が許可されていません。' : 'AI判定ができませんでした。';
    toast(msg + '自分で判定しよう', 3500);
    draft.step = 'self'; draft.self = { category: null, level: 0 }; renderPost();
  }
}
function renderSelfCheck(w) {
  const s = draft.self;
  const isDanger = s.category && CATS[s.category].k === 'danger';
  w.innerHTML = `<div class="steps"><span class="on"></span><span class="on"></span><span class="on"></span><span></span></div>
    <div class="card"><h3>✏️ なにが うつってる？</h3>
      <div class="b muted" style="margin:6px 0 4px">⚠️ あぶないもの</div>
      <div class="cat-grid">${Object.entries(CATS).filter(([, c]) => c.k === 'danger').map(([k, c]) => `<button class="cat ${s.category === k ? 'on' : ''}" data-c="${k}"><span class="e">${c.e}</span>${c.t}</button>`).join('')}</div>
      <div class="b muted" style="margin:12px 0 4px">🛟 そなえ（防災設備）</div>
      <div class="cat-grid">${Object.entries(CATS).filter(([, c]) => c.k === 'sonae').map(([k, c]) => `<button class="cat ${s.category === k ? 'on' : ''}" data-c="${k}"><span class="e">${c.e}</span>${c.t}</button>`).join('')}</div></div>
    ${isDanger ? `<div class="card"><h3>どれくらい あぶなそう？</h3><div class="faces">${[1, 2, 3, 4, 5].map(l => `<button class="${s.level === l ? 'on' : ''}" data-l="${l}">${['🙂', '😐', '😟', '😨', '😱'][l - 1]}<small>★${l}</small></button>`).join('')}</div>
      ${s.level ? `<p class="muted" style="margin:8px 0 0">★${s.level}：${LEVEL_WORD[s.level]}</p>` : ''}</div>` : ''}
    <button class="btn primary block big" id="self-ok" ${(s.category && (!isDanger || s.level)) ? '' : 'disabled'}>これで投稿する</button>
    <button class="btn block" style="margin-top:10px" id="self-back">もどる</button>`;
  $$('[data-c]', w).forEach(b => b.onclick = () => { s.category = b.dataset.c; if (CATS[s.category].k !== 'danger') s.level = 0; renderPost(); });
  $$('[data-l]', w).forEach(b => b.onclick = () => { s.level = +b.dataset.l; renderPost(); });
  $('#self-back').onclick = () => { draft.step = 'confirm'; renderPost(); };
  $('#self-ok').onclick = () => {
    const c = CATS[s.category];
    draft.result = { kind: c.k, category: s.category, level: c.k === 'danger' ? s.level : 0, title: c.t, reason: '', advice: '', disasters: [], privacy: false, ai: false };
    finishPost();
  };
}
function calcPoints(r, h) {
  const rows = [['投稿ありがとう', 10]];
  const self = r.ai ? '' : '（自分で判定）';
  if (r.kind === 'danger') rows.push([`危険度 ★${r.level}${self}`, r.ai ? LEVEL_PTS[r.level] : Math.round(LEVEL_PTS[r.level] / 2)]);
  if (r.kind === 'sonae') rows.push([`そなえ発見ボーナス${self}`, r.ai ? 25 : 15]);
  let hb = 0;
  if (h.flood >= 3) hb += 10; else if (h.flood >= 1) hb += 5;
  if (h.collapse || h.river) hb += 10; if (h.dosha) hb += 10;
  if (hb && r.kind !== 'none') rows.push(['ハザードマップ区域ボーナス', Math.min(20, hb)]);
  return rows.filter(x => x[1] !== 0);
}
async function finishPost() {
  const r = draft.result, h = draft.hz;
  const rows = calcPoints(r, h), total = rows.reduce((a, x) => a + x[1], 0);
  const meta = {
    id: rid(), uid: P.uid, name: P.name || 'ななし', avatar: P.avatar,
    lat: +draft.loc.lat.toFixed(6), lng: +draft.loc.lng.toFixed(6), src: draft.loc.src,
    kind: r.kind, category: r.category, level: r.level, title: r.title, reason: r.reason, advice: r.advice, disasters: r.disasters, ai: r.ai,
    comment: (draft.comment || '').slice(0, 120), hz: { flood: h.flood, collapse: h.collapse, dosha: h.dosha, river: h.river }, points: total, thumb: draft.thumb, createdAt: Date.now(),
  };
  draft.step = 'saving';
  $('#post-wrap').innerHTML = '<div class="card"><div class="ai-thinking"><span class="spinner"></span>保存しています…</div></div>';
  const where = await savePost(meta, draft.medium);
  draft = { step: 'done', meta, rows, total, where, medium: draft.medium };
  postsChanged(); renderPost();
  P.stats.posts++; if (r.kind === 'sonae') P.stats.sonae++;
  if (h.flood || h.collapse || h.river) P.stats.floodPosts++;
  if (h.dosha || r.category === 'slope') P.stats.cliffPosts++;
  saveP();
  confetti(18); await award(total);
  const d = day(); d.posts = (d.posts || 0) + 1; if (r.kind === 'sonae') d.sonae = (d.sonae || 0) + 1; d['cat_' + r.category] = (d['cat_' + r.category] || 0) + 1; saveP();
  await checkMissions(); await checkBadges();
}
function resultHTML(p) {
  const c = CATS[p.category] || CATS.other;
  return `<div class="result-hero">
    <div style="font-size:15px" class="b">${p.kind === 'danger' ? '⚠️ 危険度' : p.kind === 'sonae' ? '🛟 そなえ発見！' : '📷 ふつうの写真'}</div>
    ${p.kind === 'danger' ? `<div class="lvbig stars">${'★'.repeat(p.level)}<span class="off">${'★'.repeat(5 - p.level)}</span></div><div class="b">${LEVEL_WORD[p.level]}</div>` : `<div class="lvbig">${c.e}</div>`}
    <h2 style="margin:8px 0 4px">${esc(p.title)}</h2>
    <div><span class="chip">${c.e} ${c.t}</span> ${p.ai ? '<span class="chip">🤖 AI判定</span>' : '<span class="chip">✏️ 自分で判定</span>'}</div></div>
    ${p.reason ? `<div class="hz-row"><div class="i">💡</div><div><div class="t">${p.kind === 'sonae' ? 'どう役に立つ？' : 'なぜ危ない？'}</div><div>${esc(p.reason)}</div></div></div>` : ''}
    ${p.advice ? `<div class="hz-row"><div class="i">🛡️</div><div><div class="t">災害のときは</div><div>${esc(p.advice)}</div></div></div>` : ''}
    ${p.disasters && p.disasters.length ? `<div style="margin:6px 0">${p.disasters.map(d => `<span class="tag red">${esc(d)}</span>`).join(' ')}</div>` : ''}
    ${p.comment ? `<div class="hz-row"><div class="i">💬</div><div>${esc(p.comment)}</div></div>` : ''}
    <div class="hz-row"><div class="i">🗺️</div><div><div class="t">この場所のハザードマップ</div><div>${hzBadges(p.hz || { flood: 0, collapse: 0, dosha: 0 })}</div></div></div>`;
}
function renderDone(w) {
  const m = draft.meta;
  w.innerHTML = `<div class="steps"><span class="on"></span><span class="on"></span><span class="on"></span><span class="on"></span></div>
    <img class="preview" src="${draft.medium}" alt="">
    <div class="card" style="margin-top:14px">${resultHTML(m)}</div>
    <div class="card"><h3>⭐ もらったポイント</h3><table class="pts-break">${draft.rows.map(r => `<tr><td>${r[0]}</td><td>${r[1] > 0 ? '+' : ''}${r[1]}pt</td></tr>`).join('')}<tr class="total"><td>合計</td><td>+${draft.total}pt</td></tr></table>
      <p class="muted" style="margin:8px 0 0">${draft.where === 'shared' ? '☁️ みんなのマップに共有しました' : '📱 この端末のマップに保存しました'}</p></div>
    <div class="row"><button class="btn grow" id="see-on-map">🗺️ 地図で見る</button><button class="btn yellow grow" id="post-more">📸 もう1枚</button></div>`;
  $('#see-on-map').onclick = () => { show('map'); map.flyTo([m.lat, m.lng], 17, { duration: 0.6 }); };
  $('#post-more').onclick = () => { draft = null; renderPost(); $('#file-in').click(); };
}

/* ========= 投稿の詳細 ========= */
async function openPost(p) {
  const mine = p.uid === P.uid, canDel = mine || (p._shared && BE.isOwner);
  const body = openSheet(`${(CATS[p.category] || CATS.other).e} ${esc(p.title)}`, `
    <img class="detail-photo" id="dp" src="${esc(p.thumb || '')}" alt="投稿写真">
    <div class="row" style="margin:10px 0"><span class="avatar" style="width:38px;height:38px;font-size:22px">${esc(p.avatar || '🙂')}</span><div class="grow"><b>${esc(p.name || 'ななし')}</b><div class="muted">${timeAgo(p.createdAt)}${p._shared ? '' : '・この端末だけ'}</div></div>${p.points ? `<span class="chip">⭐${p.points}pt</span>` : ''}</div>
    <div class="card">${resultHTML(p)}</div>
    <div class="row" style="gap:8px"><button class="btn grow" id="p-map">🗺️ 地図で見る</button>${canDel ? '<button class="btn red" id="p-del">🗑️ 消す</button>' : ''}</div>`);
  getPhoto(p).then(src => { const im = $('#dp', body); if (im && src) im.src = src; });
  $('#p-map', body).onclick = () => { closeSheet(); show('map'); map.flyTo([p.lat, p.lng], 17, { duration: 0.6 }); };
  const del = $('#p-del', body);
  if (del) del.onclick = async () => { const k = await modal('<div class="e">🗑️</div><p>この投稿を消しますか？</p>', [{ t: 'やめる' }, { t: '消す', cls: 'red' }]); if (k === 1) { closeSheet(); deletePost(p); } };
}

/* ========= みんなの発見 ========= */
let feedFilter = 'all';
function renderFeed() {
  const w = $('#feed-wrap'); const all = allPosts();
  const list = all.filter(p => feedFilter === 'all' || (feedFilter === 'mine' ? p.uid === P.uid : feedFilter === 'high' ? p.kind === 'danger' && p.level >= 4 : p.kind === feedFilter));
  const nd = all.filter(p => p.kind === 'danger').length, ns = all.filter(p => p.kind === 'sonae').length;
  w.innerHTML = `<h2 style="margin:0 0 4px">🔎 みんなの発見</h2>
    <p class="muted" style="margin:0 0 10px">これまでに 危険 <b>${nd}</b>件・そなえ <b>${ns}</b>件 が見つかったよ</p>
    <div class="filters">${[['all', 'すべて'], ['danger', '⚠️ 危険'], ['high', '★4以上'], ['sonae', '🛟 そなえ'], ['mine', '🙋 わたし']].map(([k, t]) => `<button data-f="${k}" class="${feedFilter === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    ${list.length ? `<div class="feed">${list.slice(0, 200).map(p => `
      <button class="fc" data-id="${esc(p.id)}"><div class="ph" style="background-image:url('${esc(p.thumb || '')}')">${p.kind === 'danger' ? `<span class="tag red lvtag">★${p.level}</span>` : p.kind === 'sonae' ? '<span class="tag green lvtag">そなえ</span>' : ''}</div>
      <div class="tx"><div class="t">${(CATS[p.category] || CATS.other).e} ${esc(p.title)}</div><div class="m">${esc(p.avatar || '')} ${esc(p.name || 'ななし')}・${timeAgo(p.createdAt)}</div></div></button>`).join('')}</div>`
      : `<div class="empty"><div class="e">🌱</div><p>まだ投稿がありません。<br>最初の発見をしてみよう！</p><button class="btn yellow big" id="feed-go">📸 みつけに行く</button></div>`}`;
  $$('[data-f]', w).forEach(b => b.onclick = () => { feedFilter = b.dataset.f; renderFeed(); });
  $$('.fc', w).forEach(b => b.onclick = () => { const p = all.find(x => x.id === b.dataset.id); if (p) openPost(p); });
  const g = $('#feed-go', w); if (g) g.onclick = () => show('post');
}

/* ========= クエスト ========= */
function renderQuest() {
  const w = $('#quest-wrap'), r = rankOf(P.points), nx = nextRank(P.points), s = statsAll(), d = day();
  const pct = nx ? Math.round((P.points - r.min) / (nx.min - r.min) * 100) : 100;
  const ms = todaysMissions(), done = P.missionDone[todayKey()] || [];
  const players = BE.players.slice().sort((a, b) => b.points - a.points).slice(0, 20);
  w.innerHTML = `
    <div class="card"><div class="prof"><div class="avatar">${esc(P.avatar)}</div><div class="grow">
      <div class="b" style="font-size:19px">${esc(P.name || 'ななし')}</div><div>${r.e} <b>${r.t}</b></div>
      <div class="prog"><i style="width:${pct}%"></i></div><div class="muted">${nx ? `あと <b>${nx.min - P.points}pt</b> で「${nx.t}」` : '最高ランク！'}</div></div>
      <div style="text-align:right"><div class="b" style="font-size:28px;color:var(--blue);line-height:1">${P.points}</div><div class="muted">pt</div></div></div>
      <div class="row wrapr" style="gap:6px;margin-top:10px"><span class="chip">📸 投稿 ${s.posts}</span><span class="chip">🛟 そなえ ${s.sonae}</span><span class="chip">🏫 カード ${s.cards}/${SHELTERS.length}</span><span class="chip">🎓 クイズ ${s.quiz}/${QUIZ.length}</span></div></div>

    <div class="card"><h2>🎯 きょうのミッション</h2>
      ${ms.map(m => { const v = Math.min(m.n, d[m.key] || 0), ok = done.includes(m.id); return `<div class="mission ${ok ? 'done' : ''}"><span class="e">${ok ? '✅' : m.e}</span><div class="grow"><div class="t b">${m.t}</div><div class="mini-prog">${v}/${m.n}　クリアで +15pt</div></div></div>`; }).join('')}
      <p class="muted" style="margin:6px 0 0">ミッションは毎日かわるよ</p></div>

    <div class="qgrid"><button class="btn yellow" id="q-quiz"><span class="e">❓</span>防災クイズ</button><button class="btn" id="q-bag"><span class="e">🎒</span>持ち出し袋チェック</button>
      <button class="btn" id="q-cards"><span class="e">🃏</span>避難所カード</button><button class="btn red" id="q-drill"><span class="e">🆘</span>避難訓練</button></div>

    <div class="card"><h2>🏅 バッジ</h2><div class="badges">${BADGES.map(b => `<div class="badge ${P.badges[b.id] ? '' : 'lock'}"><span class="e">${b.e}</span>${b.t}<div class="muted" style="font-size:10.5px;font-weight:500">${b.d}</div></div>`).join('')}</div></div>

    <div class="card"><h2>🏆 ランキング</h2>
      ${players.length ? players.map((p, i) => `<div class="rank ${p.id === P.uid ? 'me' : ''}"><span class="n">${['🥇', '🥈', '🥉'][i] || i + 1}</span><span style="font-size:24px">${esc(p.avatar || '🙂')}</span><div class="grow"><b>${esc(p.name || 'ななし')}</b><div class="muted" style="font-size:12px">${esc(p.rank || '')}・投稿${p.posts || 0}</div></div><b>${p.points}pt</b></div>`).join('')
      : `<p class="muted">${BE.mode === 'local' ? 'いまは「この端末だけ」で保存しています。みんなと共有できる設定にすると、ランキングが表示されます。' : 'まだランキングがありません。投稿してポイントをためよう！'}</p>`}</div>

    <div class="card"><h2>⚙️ せってい</h2>
      <div class="row wrapr" style="gap:8px"><button class="btn" id="q-prof">✏️ 名前・アバター</button><button class="btn" id="q-furi">ふりがな ${P.furi ? 'ON' : 'OFF'}</button><button class="btn" id="q-about">ℹ️ このアプリについて</button></div></div>
    <p class="muted" style="text-align:center">制作：${esc(CONFIG.TEAM)}</p>`;
  $('#q-quiz').onclick = openQuiz; $('#q-bag').onclick = openBag; $('#q-cards').onclick = openCards; $('#q-drill').onclick = () => openEmergency();
  $('#q-prof').onclick = () => onboarding(true);
  $('#q-furi').onclick = () => { P.furi = !P.furi; saveP(); document.body.classList.toggle('no-furi', !P.furi); renderQuest(); };
  $('#q-about').onclick = openAbout;
}
function openQuiz() {
  const pool = QUIZ.map((q, i) => i).filter(i => !P.quizOk[i]);
  const src = pool.length ? pool : QUIZ.map((q, i) => i);
  const qi = src[Math.floor(Math.random() * src.length)], q = QUIZ[qi];
  const order = q.a.map((a, i) => i).sort(() => Math.random() - 0.5);
  const b = openSheet('❓ 防災クイズ', `<div class="muted">せいかい ${Object.keys(P.quizOk).length}/${QUIZ.length}${pool.length ? '' : '（全問クリア！ふくしゅうモード）'}</div>
    <p class="b" style="font-size:18px;margin:8px 0">${esc(q.q)}</p>
    ${order.map(i => `<button class="qopt" data-i="${i}">${esc(q.a[i])}</button>`).join('')}<div id="q-ex"></div>`);
  $$('.qopt', b).forEach(x => x.onclick = async () => {
    const i = +x.dataset.i, ok = i === q.ok;
    $$('.qopt', b).forEach(y => { y.disabled = true; if (+y.dataset.i === q.ok) y.classList.add('ok'); });
    if (!ok) x.classList.add('ng');
    $('#q-ex', b).innerHTML = `<div class="alert-box ${ok ? 'lv0' : 'lv1'}"><span class="big">${ok ? '⭕ せいかい！' : '❌ ざんねん'}</span><p>${esc(q.ex)}</p></div><button class="btn yellow block big" id="q-next">つぎの問題 ▶</button>`;
    $('#q-next', b).onclick = openQuiz;
    if (ok && !P.quizOk[qi]) { P.quizOk[qi] = 1; saveP(); await award(5, 'クイズ正解'); await bump('quiz'); }
  });
}
function openBag() {
  const b = openSheet('🎒 持ち出し袋チェック', `<p class="muted" style="margin-top:0">家の持ち出し袋に入っているものにチェック！（はじめてのチェックで +2pt）</p>
    <div class="bag">${BAG.map((it, i) => `<label class="${P.bag[i] ? 'on' : ''}"><input type="checkbox" data-i="${i}" ${P.bag[i] ? 'checked' : ''}>${it}</label>`).join('')}</div>
    <p class="muted">そろったのは <b id="bag-n">${Object.values(P.bag).filter(Boolean).length}</b> / ${BAG.length}</p>`);
  P.bagEver = P.bagEver || {};
  $$('input[data-i]', b).forEach(x => x.onchange = async () => {
    const i = x.dataset.i; P.bag[i] = x.checked; x.parentElement.classList.toggle('on', x.checked); saveP();
    $('#bag-n', b).textContent = Object.values(P.bag).filter(Boolean).length;
    if (x.checked && !P.bagEver[i]) { P.bagEver[i] = 1; saveP(); await award(2); await bump('bag'); }
    else await checkBadges();
  });
}
function openCards() {
  const got = Object.keys(P.cards).length;
  const b = openSheet(`🏫 避難所カード ${got}/${SHELTERS.length}`, `<p class="muted" style="margin-top:0">地図の「避」マークをタップするとクイズに挑戦できるよ。正解するとカードゲット！</p>
    <div class="badges">${SHELTERS.map((s, i) => `<button class="badge ${P.cards[s.n] ? '' : 'lock'}" data-i="${i}" style="font-size:11px"><span class="e" style="font-size:24px">${P.cards[s.n] ? (s.f.includes('1') && s.f.includes('2') ? '🏫' : '🏠') : '❔'}</span>${esc(s.n)}</button>`).join('')}</div>`);
  $$('[data-i]', b).forEach(x => x.onclick = () => { const s = SHELTERS[+x.dataset.i]; closeSheet(); show('map'); map.flyTo([s.lat, s.lng], 16, { duration: 0.5 }); setTimeout(() => openShelter(+x.dataset.i), 650); });
}
function openAbout() {
  openSheet('ℹ️ このアプリについて', `
    <p><b>ふちゅう防災クエスト</b>は、${esc(CONFIG.TEAM)}が企画した「楽しく災害にそなえる」アプリです。まちを歩いて危険やそなえを見つけ、地図にのこし、いざというときの避難に役立てます。</p>
    <h3>🗺️ 使っているデータ</h3>
    <ul>
      <li>洪水浸水想定区域（想定最大規模）・家屋倒壊等氾濫想定区域：国土交通省（多摩川）など。府中市水害ハザードマップの「多摩川の洪水ハザードマップ」のもとになっているデータです。</li>
      <li>土砂災害警戒区域・特別警戒区域：東京都</li>
      <li>指定緊急避難場所：府中市（国土地理院「指定緊急避難場所データ」）</li>
      <li>背景地図：地理院タイル（淡色地図）／ハザード：重ねるハザードマップ</li>
    </ul>
    <p class="muted">※ 下水があふれる「内水氾濫」の想定は、このアプリに入っていません。府中市の「内水氾濫マップ」も見てください。<br>※ 表示はすべて「想定」です。実際の災害では、府中市・気象庁などの最新情報にしたがってください。<br>※ 避難所は、災害の種類や状況によって開設されないことがあります。</p>
    <div class="row wrapr" style="gap:8px"><a class="btn" href="https://www.city.fuchu.tokyo.jp/bosaibohan/saigai/hazard-map.html" target="_blank" rel="noopener">府中市 ハザードマップ</a><a class="btn" href="https://www.city.fuchu.tokyo.jp/bosaibohan/saigai/hinan/index.html" target="_blank" rel="noopener">府中市 避難場所・避難所</a><a class="btn" href="https://disaportal.gsi.go.jp/" target="_blank" rel="noopener">重ねるハザードマップ</a></div>
    <h3 style="margin-top:14px">💾 データの保存</h3>
    <p class="muted">${BE.mode === 'local' ? '投稿とポイントは、この端末（ブラウザ）の中に保存されています。' : BE.canWrite ? '投稿は、このアプリを使うみんなと共有されます。ポイントはこの端末に保存されます。' : 'みんなの投稿を表示しています。あなたの投稿はこの端末に保存されます。'}</p>
    <button class="btn red" id="reset">この端末のデータをリセット</button>`);
  $('#reset').onclick = async () => {
    const k = await modal('<div class="e">⚠️</div><p>ポイント・バッジ・この端末の投稿を すべて消します。いいですか？</p>', [{ t: 'やめる' }, { t: '消す', cls: 'red' }]);
    if (k === 1) { try { localStorage.removeItem(PKEY); localStorage.removeItem('fbq_local_posts_v1'); } catch (e) { } location.reload(); }
  };
}

/* ========= はじめての人 ========= */
function onboarding(edit = false) {
  let av = P.avatar || '🦊';
  const b = openSheet(edit ? '✏️ 名前とアバター' : 'ようこそ！ふちゅう防災クエストへ', `
    ${edit ? '' : `<div class="card"><div class="rule"><span class="e">📸</span><div><b>みつける</b>：まちの「あぶない」や「そなえ」を写真で投稿</div></div>
      <div class="rule"><span class="e">🤖</span><div><b>AIが判定</b>：災害のときの危険度を★で判定。ポイントゲット！</div></div>
      <div class="rule"><span class="e">🗺️</span><div><b>地図でまもる</b>：府中市のハザードマップと、みんなの発見を地図で見る</div></div>
      <div class="rule"><span class="e">🆘</span><div><b>いざというとき</b>：右上の「災害時」ボタンで、近くの避難所へ案内</div></div></div>`}
    <label class="b" for="nm">ニックネーム（本名はNG）</label>
    <input class="inp" id="nm" maxlength="12" placeholder="例：けやきレンジャー" value="${esc(P.name)}">
    <div class="b" style="margin:12px 0 6px">アバター</div>
    <div class="avpick">${AVATARS.map(a => `<button data-a="${a}" class="${a === av ? 'on' : ''}">${a}</button>`).join('')}</div>
    <button class="btn primary block big" style="margin-top:16px" id="ob-ok">${edit ? 'ほぞん' : 'はじめる！'}</button>`, { onClose: () => { if (!P.onboarded) { P.onboarded = true; saveP(); } } });
  $$('[data-a]', b).forEach(x => x.onclick = () => { av = x.dataset.a; $$('[data-a]', b).forEach(y => y.classList.toggle('on', y === x)); });
  $('#ob-ok', b).onclick = () => {
    const nm = $('#nm', b).value.trim().slice(0, 12);
    P.name = nm || P.name || 'ななし'; P.avatar = av; P.onboarded = true; saveP(); updateHeader(); pushPlayer();
    closeSheet(); if (currentView === 'quest') renderQuest();
    if (!edit) toast('🗺️ まずは「いまいる場所は あぶない？」を押してみよう！', 3500);
  };
}

/* ========= はじまり ========= */
BE.listeners.push(drawPosts, () => { if (currentView === 'feed') renderFeed(); });
window.addEventListener('DOMContentLoaded', async () => {
  document.body.classList.toggle('no-furi', !P.furi);
  initMap(); updateHeader(); drawPosts();
  loadPack('hazard');
  setTimeout(() => $('#loading').remove(), 300);
  if (!P.onboarded) setTimeout(() => onboarding(false), 500);
  await initBackend();
  if (BE.uid && BE.mode === 'claude') { P.uid = BE.uid; saveP(); }
  postsChanged();
});
