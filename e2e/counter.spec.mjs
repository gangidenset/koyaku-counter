import { test, expect } from '@playwright/test';

const btn = (page, name) => page.getByRole('button', { name, exact: true });
const openNew = async (page) => {
  await page.clock.setFixedTime(new Date('2026-10-20T15:00:00+09:00'));
  await page.goto('/');
};
// BIG・REG をまとめて数える設定にして開く
const open = async (page, saved = {}) => {
  await openNew(page);
  await page.evaluate((s) => localStorage.setItem('koyaku-counter', JSON.stringify({ v: 2, options: { splitBb: false, splitRb: false }, ...s })), saved);
  await page.reload();
};
const tap = async (page, name, n) => { for (let i = 0; i < n; i++) await btn(page, `${name}を数える`).click(); };

for (const [w, h] of [[568, 320], [667, 375], [812, 375], [932, 430], [320, 568], [390, 844]]) {
  test(`${w}×${h}：開いたらすぐ全部見える（ボタンが 4個・6個のとき）`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page, { games: 8000, counts: { bb: 128, rb: 128, grape: 888, cherry: 288 } }); // 3桁でも入るか
    for (const n of [4, 6]) {
      if (n === 6) {
        await btn(page, '設定').click();
        await page.getByLabel('BIG を単独').check();
        await page.getByLabel('REG を単独').check();
        await btn(page, '閉じる').click();
      }
      await expect(page.locator('.count')).toHaveCount(n);
      const over = await page.evaluate(() => [...document.querySelectorAll('.box, .count, .count *, .tools button, .stats div, .stats strong')]
        .filter((e) => {
          const r = e.getBoundingClientRect();
          const p = e.parentElement.getBoundingClientRect();
          return r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.right > p.right + 1 || r.bottom > p.bottom + 1
            || (e.tagName !== 'SELECT' && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline');
        }).map((e) => e.className || e.textContent));
      expect(over).toEqual([]);
      const boxes = await page.locator('.count').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
      for (const b of boxes) expect(b.height).toBeGreaterThanOrEqual(80);
      if (w > h) expect(new Set(boxes.map((b) => Math.round(b.top))).size).toBe(1); // 横では1列
    }
    await btn(page, '保存').click();
    await btn(page, '記録を見る').click();
    expect(await page.locator('#records').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    await btn(page, '数える画面に戻る').click();
    // 判定・スペックの画面も横にはみ出さない
    await page.locator('#open-judge').click();
    for (const id of ['#judge', '#spec']) {
      if (id === '#spec') await page.locator('#open-spec').click();
      expect(await page.locator(id).evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    }
  });
}

test('数える → その場で設定4以上と続行・ヤメが出て、判定画面で詳しく見られる。閉じても残る', async ({ page }) => {
  await open(page);
  await page.getByLabel('G数').fill('3000');
  await tap(page, 'BIG', 16);
  await tap(page, 'REG', 19);
  await btn(page, '1つ戻す').click();
  await expect(page.getByTestId('count-rb')).toHaveText('18');
  await expect(page.getByTestId('combined')).toHaveText('1/88.2');
  await expect(page.getByTestId('high')).toHaveText(/\d+%/);
  await expect(page.locator('#open-judge')).toContainText('続行推奨');

  await page.locator('#open-judge').click();
  await expect(page.getByTestId('verdict')).toContainText('続行推奨');
  await expect(page.getByTestId('posterior').locator('.bar-row')).toHaveCount(6);
  await expect(page.getByTestId('ev-rest')).toContainText('円');
  await page.getByLabel('1日の負けの上限（枚）').fill('1500');
  await page.getByLabel('今日の収支').fill('-1500');
  await expect(page.getByTestId('verdict')).toContainText('ヤメ推奨');
  await expect(page.getByTestId('quit-line')).toHaveText('今すぐヤメ');
  await btn(page, '数える画面に戻る').click();
  await expect(page.locator('#open-judge')).toContainText('ヤメ推奨');

  await page.reload();
  await expect(page.getByTestId('count-bb')).toHaveText('16');
  await expect(page.getByLabel('G数')).toHaveValue('3000');
  await expect(page.locator('#open-judge')).toContainText('ヤメ推奨');
});

test('保存：台番と回数が日付つきで残り、保存し直すと更新、次の台は別の記録になる', async ({ page }) => {
  await open(page);
  await expect(btn(page, '保存')).toBeDisabled();
  await page.getByLabel('台番').fill('290');
  await page.getByLabel('G数').fill('3000');
  await tap(page, 'BIG', 3);
  await btn(page, '保存').click();
  await expect(page.locator('#saved')).toContainText('2026/10/20（火） 15:00');
  await expect(page.locator('#saved')).toContainText('290番台');
  await btn(page, '続けて数える').click();
  await tap(page, 'BIG', 1);
  await page.reload(); // 途中で閉じても、同じ台として続く
  await expect(page.getByLabel('台番')).toHaveValue('290');
  await page.clock.setFixedTime(new Date('2026-10-20T16:00:00+09:00'));
  await btn(page, '保存').click();
  await expect(page.locator('#saved')).toContainText('この台の記録を更新しました');
  await btn(page, '次の台へ（リセット）').click();
  await expect(page.getByLabel('台番')).toHaveValue('');
  await expect(page.getByTestId('count-bb')).toHaveText('0');

  await page.clock.setFixedTime(new Date('2026-10-21T10:05:00+09:00'));
  await page.getByLabel('台番').fill('<b>7');
  await tap(page, 'REG', 2);
  await btn(page, '保存').click();
  await btn(page, '記録を見る').click();
  const rec = page.getByTestId('record');
  await expect(rec).toHaveCount(2);
  await expect(rec.nth(0)).toContainText('2026/10/21（水） 10:05');
  await expect(rec.nth(0)).toContainText('<b>7番台');
  await expect(rec.nth(1)).toContainText('2026/10/20（火） 15:00');
  await expect(rec.nth(1).locator('.rec-counts div').first()).toContainText('4');

  // 設定からも開ける。削除は確認してから
  await btn(page, '数える画面に戻る').click();
  await page.reload();
  await btn(page, '設定').click();
  await page.locator('#open-records').click();
  await rec.nth(0).getByRole('button', { name: '削除' }).click();
  await btn(page, 'キャンセル').click();
  await expect(rec).toHaveCount(2);
  await rec.nth(0).getByRole('button', { name: '削除' }).click();
  await btn(page, '削除する').click();
  await expect(rec).toHaveCount(1);
  await expect(rec).toContainText('290番台');
});

test('保存：端末に書けないときは「保存できませんでした」と出し、回数は消さない', async ({ page }) => {
  await open(page);
  await tap(page, 'BIG', 2);
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await btn(page, '保存').click();
  await expect(page.locator('#saved')).toContainText('保存できませんでした');
  await expect(btn(page, '次の台へ（リセット）')).toBeHidden();
  await btn(page, '続けて数える').click();
  await expect(page.getByTestId('count-bb')).toHaveText('2');
});

test('はじめて開いたときから、チェリーBIG・チェリーREG が出ている', async ({ page }) => {
  await openNew(page);
  await expect(page.locator('.count .label')).toHaveText(['単独BIG', 'チェリーBIG', '単独REG', 'チェリーREG', 'ブドウ', 'チェリー']);
  await page.getByLabel('G数').fill('1000');
  await tap(page, '単独BIG', 2);
  await tap(page, 'チェリーBIG', 1);
  await tap(page, 'チェリーREG', 1);
  await expect(page.getByTestId('combined')).toHaveText('1/250.0');
  await expect(page.getByTestId('high')).toHaveText(/\d+%/);
  await btn(page, '保存').click();
  await expect(page.locator('#saved')).toContainText('BIG 単独2／チェリー1・REG 単独0／チェリー1');
});

test('−モードで減らす', async ({ page }) => {
  await open(page);
  await tap(page, 'BIG', 2);
  await btn(page, '−モード').click();
  await btn(page, 'BIGを1回減らす').click();
  await btn(page, '−モード').click();
  await expect(page.getByTestId('count-bb')).toHaveText('1');
});

test('リセット：キャンセル・Esc では消えず、「リセットする」で 0 に戻る', async ({ page }) => {
  await open(page);
  await tap(page, 'BIG', 1);
  await btn(page, 'リセット').click();
  await btn(page, 'キャンセル').click();
  await expect(page.getByTestId('count-bb')).toHaveText('1');
  await btn(page, 'リセット').click();
  await btn(page, 'リセットする').click();
  await expect(page.getByTestId('count-bb')).toHaveText('0');
  // 一度リセットしたあとに Esc で閉じても消えない
  await tap(page, 'BIG', 1);
  await btn(page, 'リセット').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#confirm')).toBeHidden();
  await expect(page.getByTestId('count-bb')).toHaveText('1');
});

test('機種を追加・編集・削除できる', async ({ page }) => {
  await open(page);
  await page.getByLabel('G数').fill('1000');
  await page.getByLabel('機種', { exact: true }).selectOption('new');
  await page.getByLabel('機種名').fill('テストジャグラー');
  await page.locator('#spec').getByRole('button', { name: '保存' }).click();
  await expect(page.getByRole('alert')).toContainText('BIGの数値を入力してください');
  await page.getByLabel('BIG', { exact: true }).fill('280, 275, 270, 260, 250, 240');
  await page.getByLabel('REG', { exact: true }).fill('420, 400, 350, 320, 280, 250');
  await page.getByLabel('機械割（%）').fill('97, 98, 99.5, 101.5, 104, 107');
  await page.locator('#spec').getByRole('button', { name: '保存' }).click();
  await expect(page.locator('#machine option:checked')).toHaveText('テストジャグラー');
  await expect(page.getByTestId('high')).toHaveText(/\d+%/);
  await page.reload();
  await expect(page.locator('#machine option:checked')).toHaveText('テストジャグラー');
  await page.locator('#open-judge').click();
  await page.locator('#open-spec').click();
  await btn(page, 'この機種を削除').click();
  await btn(page, '削除する').click();
  await expect(page.locator('#spec')).toBeHidden();
  await expect(page.locator('#machine')).toHaveValue('im-ex');
});

test('設定：数えない項目を隠せて、次に開いても同じ', async ({ page }) => {
  await open(page);
  await btn(page, '設定').click();
  await page.getByRole('checkbox', { name: 'チェリーを数える' }).uncheck();
  await btn(page, '閉じる').click();
  await page.reload();
  await expect(page.locator('.count')).toHaveCount(3);
});

test('PWA：横向き・独立した id・アイコン', async ({ request }) => {
  const m = await (await request.get('/manifest.json')).json();
  // id をこのアプリのフォルダにしないと、同じ github.io の他のアプリと同じものだと Chrome に判断される
  expect(m).toMatchObject({ id: '/koyaku-counter/', orientation: 'landscape', display: 'standalone' });
  for (const i of m.icons) expect((await request.get(`/${i.src}`)).ok()).toBe(true);
});
