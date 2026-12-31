import { test } from 'node:test';
import assert from 'node:assert/strict';
import { count, initialState, reset, restore, setGames, setNumber, setOption } from '../www/js/counter.js';
import { canSave, restoreRecords, saveRecord, sorted } from '../www/js/records.js';

// BIG・REG を内訳に分けない状態
const merged = () => setOption(setOption(initialState(), 'splitBb', false), 'splitRb', false);

test('保存：日付・時刻は自動。同じ台は更新し、リセット後は新しい記録になる', () => {
  let s = setNumber(setGames(count(merged(), 'bb'), 1000), ' 290 ');
  const a = saveRecord([], s, new Date(2026, 0, 5, 9, 7), 0.456);
  assert.deepEqual([a.record.date, a.record.time, a.record.number, a.record.high, a.updated], ['2026-01-05', '09:07', '290', 46, false]);
  s = count(restore(JSON.parse(JSON.stringify({ ...s, recordId: a.record.id }))), 'bb');
  const b = saveRecord(a.records, s, new Date(2026, 0, 5, 12, 0));
  assert.deepEqual([b.records.length, b.updated, b.record.time, b.record.counts.bb], [1, true, '09:07', 2]);
  const c = saveRecord(b.records, count(reset(s), 'rb'), new Date(2026, 0, 6, 10, 0));
  assert.deepEqual([c.updated, c.record.number], [false, '']);
  assert.deepEqual(sorted(c.records).map((r) => r.date), ['2026-01-06', '2026-01-05']);
  assert.deepEqual(restoreRecords(JSON.parse(JSON.stringify(c.records))), c.records);
});

test('何も数えていなければ保存できない。壊れた記録は捨てる', () => {
  assert.equal(canSave(merged()), false);
  assert.equal(canSave(count(merged(), 'grape')), true);
  assert.deepEqual(restoreRecords([null, { id: 'x' }, 3]), []);
  assert.deepEqual(restoreRecords(null), []);
});
