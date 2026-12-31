// 保存した記録（純粋関数）。日付・時刻は保存したときのものを自動で入れる。
import { KEYS, currentMachine, totals } from './counter.js';

const pad = (n) => String(n).padStart(2, '0');
export const dateOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const timeOf = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** 何か入っているか（G数も回数も 0 なら保存しない） */
export const canSave = (state) => state.games > 0 || totals(state).combined + state.counts.grape + state.counts.cherry > 0;

/**
 * 今の回数を記録に入れる。同じ台を続けて数えて保存し直したときは、増やさずに同じ記録を更新する
 * （日付・時刻は最初に保存したときのまま）。リセットすると次からは新しい記録になる。
 */
export function saveRecord(records, state, now, high = null, id = `r-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 6)}`) {
  const old = records.find((r) => r.id === state.recordId);
  const record = {
    id: old?.id ?? id,
    date: old?.date ?? dateOf(now),
    time: old?.time ?? timeOf(now),
    number: state.number,
    machine: currentMachine(state)?.name ?? '',
    games: state.games,
    counts: { ...state.counts },
    grape: state.options.grape,
    cherry: state.options.cherry,
    high: high == null ? null : Math.round(high * 100),
  };
  return { record, updated: Boolean(old), records: [record, ...records.filter((r) => r.id !== record.id)] };
}

/** 新しい順 */
export const sorted = (records) => [...records].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));

/** 保存してあった記録を読み込む。形の壊れたものだけ捨てる */
export function restoreRecords(saved) {
  if (!Array.isArray(saved)) return [];
  return saved.filter((r) => r && typeof r.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && /^\d{2}:\d{2}$/.test(r.time)
    && typeof r.number === 'string' && typeof r.machine === 'string' && Number.isFinite(r.games)
    && KEYS.every((k) => Number.isFinite(r.counts?.[k])));
}
