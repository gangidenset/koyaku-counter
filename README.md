# 小役カウンター

開いたらすぐ横画面で数えられる、シンプルな小役カウンター（Android アプリ ／ PWA）。

- 単独BIG・チェリーBIG・単独REG・チェリーREG・ブドウ・チェリーを大きなボタンで数える（1つ戻す・−モード・リセット）
- 上の「G数」にデータカウンターの総G数を入れると、確率・設定4以上の可能性・続行/ヤメの目安がその場で出る
- **判定**：設定1〜6の可能性、🟢続行推奨 / 🟡様子見 / 🔴ヤメ推奨、推奨ヤメライン、最大追加投資、現在期待値。負けの上限・閉店時刻・店の状況・貯メダル・交換枚数・再プレイの上限と手数料を条件に入れられる
- **保存**：「台番」を入れて「保存」を押すと、日付・時刻・機種・G数・回数・設定4以上の可能性が記録に残る。同じ台を続けて保存すると記録を更新し、リセットすると次の台になる。記録は「設定」→「保存した記録を見る」から見返せる
- **機種**：ジャグラー 8機種のスペックを内蔵。編集・追加もできる
- **設定**：ブドウ・チェリーの有無、BIG・REG を単独/チェリー重複に分けるか、振動
- 閉じても回数は残る。データは端末の中だけに保存。オフライン対応
- 開いている間は画面が消えない（Screen Wake Lock 対応端末）

## 横画面

- Android アプリ（APK）は横に固定。ホーム画面に追加したウェブ版も、対応している Android では横で開く
- iPhone は iOS 15.4 以降で動く（iPhone 6s は iOS 15 の最新版に更新して使う）。iOS 16.4 より前は画面を消さない機能がないので、打つ間は設定 → 画面表示と明るさ → 自動ロックを「なし」にする
- iPhone のウェブ版は向きを固定できないので、画面の向きのロックを解除してスマホを横にする

## 入れ方

- **Android**：[Releases](https://github.com/gangidenset/koyaku-counter/releases/latest) の `koyaku-counter.apk` をダウンロードして開く
- **ウェブ版**：https://gangidenset.github.io/koyaku-counter/ （main に push すると更新される）

## 開発

```bash
npm install
npm start          # http://localhost:8090
npm run test:all   # lint・単体テスト・画面操作テスト
```

ビルド不要（HTML / CSS / JavaScript の ES Modules）。

```
www/js/app.js        画面の表示とボタン操作
www/js/counter.js    数える処理・保存した内容の読み込み・判定に渡す値（純粋関数）
www/js/records.js    保存した記録（純粋関数）
www/js/judge.js      設定推測（ベイズ推定）・続行/ヤメ判断（メダルバンクと同じ計算）
www/js/machines.js   機種スペック
```

アプリのファイルを変えたら `www/service-worker.js` の `CACHE` の番号を上げる（追加・削除したら `SHELL` も更新）。アイコンは `npm run icons`（Pillow が必要）。

### APK の署名

main に push すると GitHub Actions が APK を作り、Releases に置く。Secrets の `ANDROID_KEYSTORE_BASE64`（PKCS12 の鍵ファイルを base64 にしたもの）と `ANDROID_KEYSTORE_PASSWORD` で署名する。未設定ならビルドごとに使い捨ての鍵になり、次の版を上書きインストールできない（アンインストールが必要で、回数と設定も消える）。メダルバンクと同じ鍵を登録してもよい。
