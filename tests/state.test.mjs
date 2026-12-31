// 保存・判定の条件・判定に渡す値
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currentMachine, initialState, judgeNow, reset, restore, setCondition, setGames, setOption } from '../www/js/counter.js';

// BIG・REG を内訳に分けない状態
const merged = () => setOption(setOption(initialState(), 'splitBb', false), 'splitRb', false);

const played = (extra = {}) => {
  const s = setGames(merged(), 3000);
  return { ...s, counts: { ...s.counts, bb: 16, rb: 18, ...extra } };
};

test('G数が入るまでは判定しない。入ると設定推測と続行・ヤメが出る', () => {
  assert.equal(judgeNow(merged(), '15:00'), null);
  const r = judgeNow(played(), '15:00');
  assert.equal(r.verdict, 'go');
  assert.equal(r.posterior.length, 6);
  assert.equal(judgeNow({ ...played(), machineId: '' }, '15:00').posterior, undefined);
});

test('条件：負けの上限・貯メダル・再プレイ・交換枚数が判定に反映される', () => {
  let s = setCondition(setCondition(played(), 'lossLimit', '1500'), 'today', '-1000');
  assert.equal(judgeNow(s, '15:00').maxAdd, 500);
  s = setCondition(s, 'stock', '300');
  assert.equal(judgeNow(s, '15:00').maxAdd, 300);
  assert.equal(judgeNow(setCondition(s, 'stock', '0'), '15:00').maxAdd, 0);
  assert.equal(judgeNow(setCondition(s, 'today', '-1500'), '15:00').verdict, 'stop');
  const at = (rate) => judgeNow(setCondition(played(), 'exchangeRate', rate), '15:00').evPerGame;
  assert.ok(Math.abs(at('50') / at('56') - 56 / 50) < 1e-9);
});

test('おかしな条件は受け付けない', () => {
  const s = merged();
  assert.equal(setCondition(s, 'exchangeRate', '0').cond.exchangeRate, 50);
  assert.equal(setCondition(s, 'closingTime', '').cond.closingTime, '22:45');
  assert.equal(setCondition(s, 'prior', 'toString').cond.prior, 'normal');
  assert.equal(setCondition(s, 'lossLimit', '-5').cond.lossLimit, 0);
  assert.equal(setCondition(s, 'today', 'abc').cond.today, '');
});

test('数えない設定にしたブドウは推測に使わない', () => {
  const s = played({ grape: 520 });
  assert.notEqual(judgeNow(s, '15:00').high, judgeNow(played(), '15:00').high);
  assert.equal(judgeNow(setOption(s, 'grape', false), '15:00').high, judgeNow(played(), '15:00').high);
});

test('機種・条件・追加した機種は保存されて残り、リセットでも消えない。壊れた機種は捨てる', () => {
  const six = [280, 275, 270, 260, 250, 240];
  const custom = { id: 'c-1', name: 'テスト', bb: six, rb: six, rate: [97, 98, 99, 101, 104, 107] };
  let s = { ...setCondition(setCondition(played(), 'lossLimit', '1500'), 'today', '-300'), customMachines: [custom], machineId: 'c-1' };
  s = restore(JSON.parse(JSON.stringify(s)));
  assert.equal(currentMachine(s).name, 'テスト');
  const r = reset(s);
  assert.deepEqual([r.machineId, r.cond.lossLimit, r.cond.today, r.games], ['c-1', 1500, '', 0]);
  const broken = restore({ machineId: 'c-2', customMachines: [{ id: 'c-2', name: 'x' }] });
  assert.deepEqual([broken.machineId, broken.customMachines], ['im-ex', []]);
});
