// 数える処理と、判定に渡す値の用意（純粋関数）。画面には触らない。

import { PRIORS, judge } from './judge.js';
import { allMachines, normalizeSpec } from './machines.js';

export const KEYS = ['bb', 'bbSolo', 'bbCherry', 'rb', 'rbSolo', 'rbCherry', 'grape', 'cherry'];
const HISTORY_MAX = 200;
/** 判定の条件のうち、0 以上の数のもの */
const AMOUNTS = ['lossLimit', 'stock', 'exchangeRate', 'replayLimit', 'replayFee'];

export const zeroCounts = () => Object.fromEntries(KEYS.map((k) => [k, 0]));

export const initialState = () => ({
  v: 2, // 保存の形。2 から BIG・REG の内訳を最初から分けて表示する
  games: 0,
  number: '', // 台番
  recordId: null, // この台をすでに保存したときの記録の id
  counts: zeroCounts(),
  history: [], // 「1つ戻す」用：[項目, +1 か -1]
  options: { grape: true, cherry: true, splitBb: true, splitRb: true, vibrate: true },
  machineId: 'im-ex', // '' は「その他の機種」（設定推測なし）
  customMachines: [], // 編集・追加した機種スペック
  // 判定の条件。空文字は「決めていない・入れていない」
  cond: { today: '', lossLimit: '', closingTime: '22:45', prior: 'normal', stock: '', exchangeRate: 50, replayLimit: '', replayFee: '' },
});

const natural = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0);

/** 保存してあった内容を読み込む。壊れた値は初期値にする */
export function restore(saved) {
  let s = initialState();
  if (!saved || typeof saved !== 'object') return s;
  s.games = natural(saved.games);
  s.number = cleanNumber(saved.number);
  if (typeof saved.recordId === 'string') s.recordId = saved.recordId;
  for (const k of KEYS) s.counts[k] = natural(saved.counts?.[k]);
  for (const k of Object.keys(s.options)) if (typeof saved.options?.[k] === 'boolean') s.options[k] = saved.options[k];
  if (Array.isArray(saved.history)) s.history = saved.history.filter((h) => Array.isArray(h) && KEYS.includes(h[0]) && Math.abs(h[1]) === 1);
  // 以前の版の保存内容は、一度だけ内訳ありに切り替える（それまでの回数は「単独」に入る）
  if (!(saved.v >= 2)) s = setOption(setOption(s, 'splitBb', true), 'splitRb', true);
  if (Array.isArray(saved.customMachines)) {
    for (const m of saved.customMachines) {
      try {
        s.customMachines.push(normalizeSpec(m));
      } catch { /* 壊れたスペックは捨てる */ }
    }
  }
  if (saved.machineId === '' || machines(s).some((m) => m.id === saved.machineId)) s.machineId = saved.machineId;
  for (const [k, v] of Object.entries(saved.cond ?? {})) s.cond = setCondition(s, k, v).cond;
  return s;
}

export const machines = (state) => allMachines(state.customMachines);
export const currentMachine = (state) => machines(state).find((m) => m.id === state.machineId) ?? null;

/** 判定の条件を変える。おかしな値は空（時刻・店の状況・交換枚数は変えない） */
export function setCondition(state, name, value) {
  const { cond } = state;
  if (!(name in cond)) return state;
  let v = value;
  if (name === 'closingTime') v = /^\d{2}:\d{2}$/.test(value) ? value : cond.closingTime;
  else if (name === 'prior') v = Object.hasOwn(PRIORS, value) ? value : cond.prior;
  else if (value === '' || value == null || !Number.isFinite(Number(value))) v = '';
  else if (AMOUNTS.includes(name)) v = Math.max(0, Number(value));
  else v = Number(value);
  if (name === 'exchangeRate' && !(v > 0)) v = cond.exchangeRate;
  if (name === 'replayFee' && v !== '') v = Math.min(100, v);
  return { ...state, cond: { ...cond, [name]: v } };
}

/** 設定推測と続行・ヤメの判定。G数が入るまでは null */
export function judgeNow(state, now) {
  if (!(state.games > 0)) return null;
  const { cond: c, options: o } = state;
  return judge({
    machine: currentMachine(state),
    counts: {
      ...state.counts, games: state.games, splitBb: o.splitBb, splitRb: o.splitRb, countSmall: true,
      // 数えない設定にした小役は推測に使わない
      grape: o.grape ? state.counts.grape : 0, cherry: o.cherry ? state.counts.cherry : 0,
    },
    priorId: c.prior, todayMedals: c.today || 0, lossLimit: c.lossLimit || 0,
    stock: c.stock === '' ? null : c.stock, now, closingTime: c.closingTime,
    yenPerMedal: 1000 / c.exchangeRate, replayLimit: c.replayLimit || 0, replayFee: c.replayFee || 0,
  });
}

/** 画面に出すボタン */
export function items({ options: o }) {
  return [
    ...(o.splitBb
      ? [{ key: 'bbSolo', label: '単独BIG', color: 'big' }, { key: 'bbCherry', label: 'チェリーBIG', color: 'cbig' }]
      : [{ key: 'bb', label: 'BIG', color: 'big' }]),
    ...(o.splitRb
      ? [{ key: 'rbSolo', label: '単独REG', color: 'reg' }, { key: 'rbCherry', label: 'チェリーREG', color: 'creg' }]
      : [{ key: 'rb', label: 'REG', color: 'reg' }]),
    ...(o.grape ? [{ key: 'grape', label: 'ブドウ', color: 'grape' }] : []),
    ...(o.cherry ? [{ key: 'cherry', label: 'チェリー', color: 'cherry' }] : []),
  ];
}

/** 1回足す（d = 1）・減らす（d = -1）。0 より小さくはしない。変わらなければ同じ state を返す */
export function count(state, key, d = 1) {
  if (state.counts[key] + d < 0) return state;
  return {
    ...state,
    counts: { ...state.counts, [key]: state.counts[key] + d },
    history: [...state.history, [key, d]].slice(-HISTORY_MAX),
  };
}

export function undo(state) {
  const last = state.history.at(-1);
  if (!last) return state;
  const [key, d] = last;
  return {
    ...state,
    counts: { ...state.counts, [key]: Math.max(0, state.counts[key] - d) },
    history: state.history.slice(0, -1),
  };
}

/** 次の台へ：G数・台番・回数・今日の収支を消す。機種・条件・設定は残す */
export const reset = (state) => ({ ...state, games: 0, number: '', recordId: null, counts: zeroCounts(), history: [], cond: { ...state.cond, today: '' } });

const cleanNumber = (v) => String(v ?? '').trim().slice(0, 8);
export const setNumber = (state, v) => ({ ...state, number: cleanNumber(v) });

export const setGames = (state, v) => ({ ...state, games: natural(v) });

/** 設定を変える。BIG・REG の内訳を切り替えても、数えた回数は消えない */
export function setOption(state, name, on) {
  const next = { ...state, options: { ...state.options, [name]: on } };
  const b = { splitBb: 'bb', splitRb: 'rb' }[name];
  if (!b || state.options[name] === on) return next;
  const c = { ...state.counts };
  const total = c[b] + c[`${b}Solo`] + c[`${b}Cherry`];
  c[b] = on ? 0 : total;
  c[`${b}Solo`] = on ? total : 0;
  c[`${b}Cherry`] = 0;
  // 項目が変わるので、この BIG（REG）のタップだけ取り消しの対象から外す
  return { ...next, counts: c, history: state.history.filter(([k]) => !k.startsWith(b)) };
}

export function totals({ counts: c }) {
  const big = c.bb + c.bbSolo + c.bbCherry;
  const reg = c.rb + c.rbSolo + c.rbCherry;
  return { big, reg, combined: big + reg };
}

/** 出現率（1/88.2。ブドウなど 1/10 未満は 1/6.02） */
export const prob = (games, n) => (n > 0 && games > 0 ? `1/${(games / n).toFixed(games / n >= 10 ? 1 : 2)}` : '−');
