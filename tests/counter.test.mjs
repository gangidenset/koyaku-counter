// 小役カウンター（counter/）の数える処理
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { count, initialState, items, prob, reset, restore, setGames, setOption, totals, undo } from '../www/js/counter.js';

// BIG・REG を内訳に分けない状態
const merged = () => setOption(setOption(initialState(), 'splitBb', false), 'splitRb', false);

const tap = (s, key, n) => { for (let i = 0; i < n; i++) s = count(s, key); return s; };

test('足す・減らす・1つ戻す。0 より小さくならない', () => {
  let s = tap(merged(), 'bb', 2);
  s = count(s, 'bb', -1);
  assert.equal(s.counts.bb, 1);
  s = undo(s);
  assert.equal(s.counts.bb, 2);
  s = undo(undo(undo(s)));
  assert.equal(s.counts.bb, 0);
  assert.equal(count(s, 'bb', -1), s);
});

test('内訳に分けても・まとめても合計は変わらず、ほかの項目の「1つ戻す」は残る', () => {
  let s = tap(tap(merged(), 'grape', 2), 'rb', 3);
  s = setOption(s, 'splitRb', true);
  assert.deepEqual([s.counts.rb, s.counts.rbSolo, s.counts.rbCherry], [0, 3, 0]);
  s = count(s, 'rbCherry');
  assert.equal(totals(s).reg, 4);
  s = setOption(s, 'splitRb', false);
  assert.deepEqual([s.counts.rb, s.counts.rbSolo, s.counts.rbCherry], [4, 0, 0]);
  s = undo(s);
  assert.deepEqual([s.counts.rb, s.counts.grape], [4, 1]);
});

test('ボタン：設定に合わせて増減する', () => {
  const s = merged();
  assert.deepEqual(items(s).map((i) => i.key), ['bb', 'rb', 'grape', 'cherry']);
  assert.deepEqual(items(setOption(setOption(s, 'cherry', false), 'splitBb', true)).map((i) => i.key), ['bbSolo', 'bbCherry', 'rb', 'grape']);
});

test('確率・リセット（設定は残る）', () => {
  assert.equal(prob(3000, 34), '1/88.2');
  assert.equal(prob(3000, 498), '1/6.02');
  assert.equal(prob(0, 5), '−');
  const s = reset(setOption(setGames(tap(merged(), 'bb', 3), '3000'), 'grape', false));
  assert.deepEqual([s.games, s.counts.bb, s.history.length, s.options.grape], [0, 0, 0, false]);
});

test('保存した内容を読み込む。壊れた値は初期値', () => {
  const s = setGames(tap(merged(), 'bb', 3), 1200);
  assert.deepEqual(restore(JSON.parse(JSON.stringify(s))), s);
  assert.deepEqual(restore({ games: 'x', counts: { bb: -3 }, history: [['nope', 1]], options: { grape: 'a' } }), initialState());
  assert.deepEqual(restore(null), initialState());
});

test('最初から単独・チェリー重複に分かれている。以前の版の保存内容は一度だけ切り替え、回数は残す', () => {
  const six = ['bbSolo', 'bbCherry', 'rbSolo', 'rbCherry', 'grape', 'cherry'];
  assert.deepEqual(items(initialState()).map((i) => i.key), six);
  const old = { ...merged(), counts: { ...merged().counts, bb: 5, rb: 3 } };
  delete old.v;
  const s = restore(JSON.parse(JSON.stringify(old)));
  assert.deepEqual(items(s).map((i) => i.key), six);
  assert.deepEqual([s.counts.bbSolo, s.counts.rbSolo, totals(s).combined], [5, 3, 8]);
  // 自分でまとめる設定に戻したら、そのまま残る
  const back = setOption(s, 'splitBb', false);
  assert.equal(restore(JSON.parse(JSON.stringify(back))).options.splitBb, false);
});
