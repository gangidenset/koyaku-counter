// 画面の表示とボタン操作。数える処理は counter.js、判定は judge.js。
import {
  count, currentMachine, items, judgeNow, machines, prob, reset, restore, setCondition, setGames, setNumber, setOption, totals, undo,
} from './counter.js';
import { PRIORS } from './judge.js';
import { SPEC_FIELDS, normalizeSpec } from './machines.js';
import { canSave, restoreRecords, saveRecord, sorted, timeOf } from './records.js';

const KEY = 'koyaku-counter';
const RECORDS_KEY = 'koyaku-counter:records';
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n) => Math.round(n).toLocaleString('ja-JP');
const signed = (n) => `${n > 0 ? '+' : ''}${n.toLocaleString('ja-JP')}`;

const VERDICTS = {
  go: { icon: '🟢', label: '続行推奨' },
  wait: { icon: '🟡', label: '様子見' },
  stop: { icon: '🔴', label: 'ヤメ推奨' },
};
const QUIT_NOTES = {
  ev: 'ボーナスを引けないままここまで来たら、期待値がマイナスになります。',
  limit: '貯メダル・負けの上限・再プレイの上限のどれかに先に届きます。',
  closing: '閉店まで打てます。',
  now: '',
};

let state = load();
let minus = false;

function load() {
  try {
    return restore(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return restore(null);
  }
}

/** 打っている途中で閉じても消えないよう、変わるたびに端末内に残す */
function update(next) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch { /* 保存できない環境ではメモリだけで動かす */ }
  refresh();
}

/** ボタンと機種の一覧を作り直す（数える項目・−モード・機種が変わったとき） */
function build() {
  const list = items(state);
  const grid = $('#grid');
  grid.style.setProperty('--cols', list.length);
  grid.classList.toggle('odd', list.length % 2 === 1);
  grid.innerHTML = list.map((it) => `
    <button type="button" class="count k-${it.color}" data-key="${it.key}" aria-label="${it.label}を${minus ? '1回減らす' : '数える'}">
      <span class="label">${it.label}</span>
      <strong data-testid="count-${it.key}"></strong>
      <span class="prob"></span>
    </button>`).join('');
  $('#screen').classList.toggle('minus', minus);
  $('#minus').setAttribute('aria-pressed', String(minus));
  $('#machine').innerHTML = `
    ${machines(state).map((m) => `<option value="${esc(m.id)}">${esc(m.name)}${m.edited ? '（編集済み）' : ''}</option>`).join('')}
    <option value="">その他の機種（推測なし）</option>
    <option value="new">＋ 機種を追加</option>`;
  $('#machine').value = state.machineId;
  $('#open-spec').textContent = state.machineId ? `「${currentMachine(state).name}」のスペック` : '機種のスペックを追加';
  refresh();
}

/** 数字だけを書き換える */
function refresh() {
  for (const b of document.querySelectorAll('.count')) {
    const n = state.counts[b.dataset.key];
    b.querySelector('strong').textContent = n;
    b.querySelector('.prob').textContent = prob(state.games, n);
  }
  const t = totals(state);
  for (const k of ['combined', 'big', 'reg']) $(`[data-testid="${k}"]`).textContent = prob(state.games, t[k]);
  $('#undo').disabled = !state.history.length;

  $('#save').disabled = !canSave(state);
  const r = judgeNow(state, timeOf(new Date()));
  $('[data-testid="high"]').textContent = r?.posterior ? `${Math.round(r.high * 100)}%` : '−';
  const v = r && VERDICTS[r.verdict];
  $('#open-judge').textContent = v ? `${v.icon} ${v.label}` : '判定';
  $('#open-judge').setAttribute('aria-label', v ? `判定：${v.label}` : '判定');
  if ($('#judge').open) $('#result').innerHTML = resultHtml(r);
}

function resultHtml(r) {
  if (!r) return '<p class="card">数える画面で G数を入れると、設定の可能性と続行・ヤメの判定が出ます。</p>';
  const v = VERDICTS[r.verdict];
  const quit = r.quitBy === 'now' ? '今すぐヤメ'
    : `${num(r.quitLine)}G<small>あと${num(r.quitLine - r.games)}G・約${num(r.medalsToQuit)}枚</small>`;
  const row = (label, value, id) => `<div><dt>${label}</dt><dd data-testid="${id}">${value}</dd></div>`;
  return `
    <section class="card verdict ${r.verdict}">
      <strong class="big" data-testid="verdict">${v.icon} ${v.label}</strong>
      ${r.reasons.map((x) => `<p>${esc(x)}</p>`).join('')}
      <dl>
        ${row('推奨ヤメライン', quit, 'quit-line')}
        ${QUIT_NOTES[r.quitBy] ? `<p class="hint">${QUIT_NOTES[r.quitBy]}</p>` : ''}
        ${row('最大追加投資', r.maxAdd == null ? '上限未設定' : `${num(r.maxAdd)}枚`, 'max-add')}
        ${r.replayLeft == null ? '' : row('再プレイ', `今日あと ${num(r.replayLeft)}枚まで`, 'replay-left')}
        ${r.evRest == null ? '' : row('現在期待値', `${signed(Math.trunc(r.evRest))}円<small>閉店まで約${num(r.remainingGames)}G</small>`, 'ev-rest')}
        ${r.rate == null ? '' : row('推定機械割', `${r.rate.toFixed(1)}%<small>1G ${signed(Math.round(r.evPerGame * 10) / 10)}円</small>`, 'rate')}
      </dl>
    </section>
    ${r.posterior ? `
      <section class="card" data-testid="posterior">
        <h3>設定4以上の可能性 <strong>${Math.round(r.high * 100)}%</strong></h3>
        ${r.posterior.map((p, i) => `<div class="bar-row${i >= 3 ? ' high' : ''}"><span>設定${i + 1}</span><div><i style="width:${(p * 100).toFixed(1)}%"></i></div><strong>${Math.round(p * 100)}%</strong></div>`).join('')}
        ${missingNote()}
      </section>` : ''}
    <p class="hint">※ スペックと数えた回数からの推定で、結果を保証するものではありません。1時間に約750G・ボーナスなしで1Gあたり約1.5枚として計算しています。</p>`;
}

/** 数えているのに、スペックに確率がなくて推測に使えない項目 */
function missingNote() {
  const m = currentMachine(state);
  const o = state.options;
  const missing = [
    ...(o.splitBb && !m.bbSolo ? ['BIG の内訳'] : []), ...(o.splitRb && !m.rbSolo ? ['REG の内訳'] : []),
    ...(o.grape && !m.grape ? ['ブドウ'] : []), ...(o.cherry && !m.cherry ? ['チェリー'] : []),
  ];
  return missing.length ? `<p class="hint">この機種は ${missing.join('・')} の確率がないため、推測に使っていません。スペックから入力できます。</p>` : '';
}

/** 確認ダイアログ。はい = true、キャンセル・Esc = false */
function ask(title, text, ok) {
  const d = $('#confirm');
  $('#confirm-title').textContent = title;
  $('#confirm-text').textContent = text;
  $('#confirm-ok').textContent = ok;
  d.returnValue = ''; // 前回の「ok」が残っていると、Esc で閉じても「はい」になってしまう
  d.showModal();
  return new Promise((resolve) => {
    d.addEventListener('close', () => resolve(d.returnValue === 'ok'), { once: true });
  });
}

const vibrate = (pattern) => { if (state.options.vibrate) navigator.vibrate?.(pattern); };

// ---- 数える ----

$('#grid').addEventListener('click', (e) => {
  const b = e.target.closest('.count');
  if (!b) return;
  const next = count(state, b.dataset.key, minus ? -1 : 1);
  if (next === state) return;
  vibrate(minus ? [8, 40, 8] : 10);
  b.classList.remove('bump');
  void b.offsetWidth; // 続けて押しても毎回弾むように
  b.classList.add('bump');
  update(next);
});

$('#games').value = state.games || '';
$('#games').addEventListener('input', (e) => update(setGames(state, e.target.value)));
$('#games').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });

$('#number').value = state.number;
$('#number').addEventListener('input', (e) => update(setNumber(state, e.target.value)));
$('#number').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });

$('#minus').addEventListener('click', () => { minus = !minus; build(); });
$('#undo').addEventListener('click', () => { vibrate(8); update(undo(state)); });
$('#reset').addEventListener('click', async () => {
  if (!await ask('リセットしますか？', 'G数・台番・すべての回数・今日の収支を消します。保存した記録は残ります。', 'リセットする')) return;
  nextMachine();
});

function nextMachine() {
  minus = false;
  $('#games').value = '';
  $('#number').value = '';
  update(reset(state));
  build();
}

// ---- 保存・記録 ----

let records = loadRecords();

function loadRecords() {
  try {
    return restoreRecords(JSON.parse(localStorage.getItem(RECORDS_KEY)));
  } catch {
    return [];
  }
}

/** 端末に書けたときだけ true（容量不足やプライベートブラウズでは書けないことがある） */
function storeRecords(next) {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  records = next;
  return true;
}

function recordHtml(r) {
  const t = totals(r);
  const [y, m, d] = r.date.split('-').map(Number);
  const day = '日月火水木金土'[new Date(y, m - 1, d).getDay()];
  // 単独・チェリー重複に分けて数えていたら、その内訳も出す
  const split = [['BIG', 'bb'], ['REG', 'rb']].filter(([, k]) => r.counts[`${k}Solo`] + r.counts[`${k}Cherry`] > 0)
    .map(([label, k]) => `${label} 単独${r.counts[`${k}Solo`]}／チェリー${r.counts[`${k}Cherry`]}`);
  const cell = (label, n) => `<div><span>${label}</span><strong>${n}</strong><small>${prob(r.games, n)}</small></div>`;
  return `
    <div class="rec-head"><strong>${y}/${m}/${d}（${day}） ${r.time}</strong><strong>${r.number ? `${esc(r.number)}番台` : '台番なし'}</strong></div>
    <p>${esc(r.machine || 'その他の機種')}・${num(r.games)}G${r.high == null ? '' : `・設定4以上 ${Number(r.high)}%`}</p>
    <div class="rec-counts">
      ${cell('BIG', t.big)}${cell('REG', t.reg)}${cell('合算', t.combined)}
      ${r.grape ? cell('ブドウ', r.counts.grape) : ''}${r.cherry ? cell('チェリー', r.counts.cherry) : ''}
    </div>
    ${split.length ? `<p class="hint">${split.join('・')}</p>` : ''}`;
}

$('#save').addEventListener('click', () => {
  const now = new Date();
  const res = saveRecord(records, state, now, judgeNow(state, timeOf(now))?.high);
  const ok = storeRecords(res.records);
  if (ok) update({ ...state, recordId: res.record.id });
  const d = $('#saved');
  $('#saved-title').textContent = !ok ? '⚠️ 保存できませんでした' : res.updated ? '✅ この台の記録を更新しました' : '✅ 保存しました';
  $('#saved-record').innerHTML = ok ? recordHtml(res.record)
    : '<p>端末に書き込めませんでした。空き容量を確認するか、プライベートブラウズを解除してください。</p>';
  d.querySelector('[value="next"]').hidden = !ok;
  d.returnValue = '';
  d.showModal();
});
$('#saved').addEventListener('close', (e) => {
  if (e.target.returnValue === 'next') nextMachine();
  if (e.target.returnValue === 'records') openRecords();
});

function openRecords() {
  renderRecords();
  $('#records').showModal();
  $('#records').scrollTop = 0;
}
function renderRecords() {
  $('#record-list').innerHTML = sorted(records).map((r) => `
    <section class="card" data-testid="record">${recordHtml(r)}
      <button type="button" class="delete" data-id="${esc(r.id)}">削除</button></section>`).join('')
    || '<p class="card">まだ記録がありません。数える画面の「保存」を押すと、日付と一緒にここに残ります。</p>';
}
$('#open-records').addEventListener('click', () => { $('#settings').close(); openRecords(); });
$('#record-list').addEventListener('click', async (e) => {
  const id = e.target.closest('.delete')?.dataset.id;
  if (!id) return;
  const r = records.find((x) => x.id === id);
  if (!await ask('この記録を削除しますか？', `${r.date.replaceAll('-', '/')} ${r.time}${r.number ? ` ${r.number}番台` : ''}。元に戻せません。`, '削除する')) return;
  storeRecords(records.filter((x) => x.id !== id));
  renderRecords();
});

// ---- 設定 ----

$('#open-settings').addEventListener('click', () => {
  for (const c of document.querySelectorAll('#settings input')) c.checked = state.options[c.name];
  $('#settings').showModal();
});
$('#settings').addEventListener('change', (e) => {
  update(setOption(state, e.target.name, e.target.checked));
  build();
});

// ---- 判定 ----

const conditions = $('#conditions');
conditions.elements.prior.innerHTML = Object.entries(PRIORS).map(([id, p]) => `<option value="${id}">${p.label}</option>`).join('');

$('#open-judge').addEventListener('click', () => {
  for (const [k, v] of Object.entries(state.cond)) conditions.elements[k].value = v;
  $('#judge').showModal();
  $('#judge').scrollTop = 0;
  refresh();
});
conditions.addEventListener('input', (e) => update(setCondition(state, e.target.name, e.target.value)));
// 使えない値（交換枚数 0 など）を入れたまま離れたら、実際に使っている値に戻す
conditions.addEventListener('change', (e) => { e.target.value = state.cond[e.target.name]; });
conditions.addEventListener('submit', (e) => e.preventDefault());

// ---- 機種・スペック ----

let specId = null; // null は新しい機種

$('#spec-fields').innerHTML = SPEC_FIELDS.map((f) => `
  <label class="field"><span>${f.label}${f.required ? '' : '（任意）'}</span><input name="${f.key}" type="text" placeholder="${f.key === 'rate' ? '97.0, 98.0, 99.5, …' : '例：273.1, 269.7, …'}"></label>`).join('');

$('#machine').addEventListener('change', (e) => {
  if (e.target.value === 'new') {
    e.target.value = state.machineId;
    openSpec(null);
    return;
  }
  update({ ...state, machineId: e.target.value });
  build();
});
$('#open-spec').addEventListener('click', () => openSpec(currentMachine(state)));

function openSpec(m) {
  specId = m?.id ?? null;
  const f = $('#spec-form').elements;
  $('#spec-title').textContent = m ? 'スペックを編集' : '機種を追加';
  $('#spec-error').textContent = '';
  f.name.value = m?.name ?? '';
  f.name.readOnly = Boolean(m?.builtin);
  for (const { key } of SPEC_FIELDS) f[key].value = m?.[key]?.join(', ') ?? '';
  $('#spec-delete').hidden = !m || (m.builtin && !m.edited);
  $('#spec-delete').textContent = m?.builtin ? '組み込みの値に戻す' : 'この機種を削除';
  $('#spec').showModal();
}

$('#spec-cancel').addEventListener('click', () => $('#spec').close());
$('#spec-form').addEventListener('submit', (e) => {
  e.preventDefault();
  let spec;
  try {
    spec = normalizeSpec({ ...Object.fromEntries(new FormData(e.target)), id: specId ?? `c-${Date.now().toString(36)}` });
  } catch (err) {
    $('#spec-error').textContent = err.message;
    $('#spec').scrollTop = 0;
    return;
  }
  update({ ...state, machineId: spec.id, customMachines: [...state.customMachines.filter((m) => m.id !== spec.id), spec] });
  build();
  $('#spec').close();
});
$('#spec-delete').addEventListener('click', async () => {
  const m = currentMachine(state);
  if (!await ask(m.builtin ? '組み込みの値に戻しますか？' : 'この機種を削除しますか？', `「${m.name}」の入力したスペックを消します。`, m.builtin ? '戻す' : '削除する')) return;
  update({ ...state, machineId: m.builtin ? m.id : 'im-ex', customMachines: state.customMachines.filter((x) => x.id !== m.id) });
  build();
  $('#spec').close();
});

// ---- 画面を消さない ----

// 開いている間は画面を消さない（対応端末のみ。アプリを切り替えると解除されるので、戻ったら取り直す）
async function onVisible() {
  if (document.visibilityState !== 'visible') return;
  refresh(); // 時刻が進むと、閉店までの判定が変わる
  try {
    await navigator.wakeLock?.request('screen');
  } catch { /* 省電力モードなどで断られたら、そのまま使う */ }
}
document.addEventListener('visibilitychange', onVisible);

build();
onVisible();

// オフライン対応（Android アプリ版では不要なので登録しない）
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !window.Capacitor) {
  navigator.serviceWorker.register('./service-worker.js').catch(() => {});
}
