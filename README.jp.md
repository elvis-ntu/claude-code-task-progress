<div align="center">

# Task Progress for Claude Code

### Claude がいま何をしていて、どこまで進んだかがわかります。

タスクごとのリアルタイムな進捗バー、実際のパーセンテージ、所要時間を、<br>
入力欄のすぐ上に表示します。無料のオープンソースです。

[![バージョン](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Felvis-ntu%2Fclaude-code-task-progress%2Fmain%2F.claude-plugin%2Fplugin.json&query=%24.version&label=%E3%83%90%E3%83%BC%E3%82%B8%E3%83%A7%E3%83%B3&color=5b6cff)](docs/release-notes.md)
[![ライセンス：MIT](https://img.shields.io/badge/%E3%83%A9%E3%82%A4%E3%82%BB%E3%83%B3%E3%82%B9-MIT-22c55e)](LICENSE)
[![価格：無料](https://img.shields.io/badge/%E4%BE%A1%E6%A0%BC-%E7%84%A1%E6%96%99-22c55e)](#インストール)
[![Claude Code 2.1.275+](https://img.shields.io/badge/Claude%20Code-2.1.275%2B-d97757)](#インストール)
[![8 言語対応](https://img.shields.io/badge/%E5%AF%BE%E5%BF%9C%E8%A8%80%E8%AA%9E-8-8a5cf6)](#あなたの言語で表示)

**最新バージョン：<!-- version -->0.2.40<!-- /version -->** · [リリースノート：各バージョンの変更点（英語）](docs/release-notes.md)

[English](README.md) · [繁體中文](README.zh-TW.md) · [简体中文](README.zh-CN.md) · **日本語** · [한국어](README.kr.md)

<img src="docs/jp/hero.gif" width="836" alt="Claude Code のセッション。入力欄の上に Task Progress のパネルがあり、5 つのタスクそれぞれの進捗バーが伸びていき、最後に緑色の「すべて完了」バッジが表示される">

</div>

## 1 行でインストール

```
/plugin install task-progress --marketplace elvis-ntu/claude-code-task-progress
```

続けて `/reload-plugins` を実行すれば完了です。アカウントも API キーも設定も必要ありません。[手順を詳しく見る ↓](#インストール)

## Task Progress を選ぶ理由

Claude Code に時間のかかる作業を任せると、様子がわからず気になるものです。止まっていないか。どこまで進んだか。コーヒーを淹れに行く時間はあるか。Task Progress なら、この 3 つがひと目でわかります。

| | |
|---|---|
| 📊 **タスクごとに 1 本のバー** | Claude が計画した各ステップに専用の進捗バーが付き、ヘッダーには全体の進捗とパーセンテージが表示されます。 |
| 🎯 **推測ではなく実際の数値** | パーセンテージは Claude が実際に報告した値です。12 ファイル中 7 ファイルが終われば 58% です。件数のないステップは `—` と表示し、架空の数値は出しません。 |
| ⏱️ **時間がひと目でわかる** | 各タスクの所要時間を秒単位で表示します。残り時間は完了したタスクから推定した目安で、あくまで参考値です。 |
| 🚦 **どちらの番かが常にわかる** | 待てばよいのか返答すべきかがバッジでわかります。完了、裏で作業継続中、返答待ち、未完了のまま停止を見分けられます。 |
| 🎨 **見た目は好みに合わせて** | バーのスタイル 10 種類、カラーテーマ 5 種類、アイコンセット 5 種類、レイアウト 3 種類から選べます。 |
| 🌏 **あなたの言語で表示** | 日本語、English、繁體中文、简体中文、한국어、Español、Deutsch、Français に対応し、自動で選ばれます。 |
| 🖥️ **Claude Code を使う場所ならどこでも** | ターミナル、VS Code、デスクトップアプリの Code タブで使えます。 |
| 🔒 **プライバシーを守る設計** | 読み取るのはタスクのタイトルと状態、バックグラウンドコマンドの進み具合だけです。テレメトリはなく、何もアップロードしません。 |
| 🪶 **トークンの消費はわずか** | パネルの描画に使うトークンはゼロです。バーもタイマーもアニメーションも、すべてお使いのコンピューター上で動きます。 |

## いまの状況がひと目でわかる

パネルは作業の状態に合わせて変わるので、ひと目で次にすべきことがわかります。そのまま待つか、質問に答えるか、残った作業を引き継ぐかです。

<div align="center">
<img src="docs/jp/states.webp" width="820" alt="パネルの 6 つの状態：Claude が作業中、裏で作業継続中、Claude があなたの返答を待っている、すべて完了、未完了のまま停止、ブロックされて判断待ち">
</div>

Claude の作業中は、動くハイライトと進み続ける時計で動作中であることがわかります。返答が終わったあとは、待てばよいのか返答すべきかがバッジでわかります。

| バッジ | Claude はまだ作業中？ | あなたがすること |
|---|---|---|
| 🟢 **✔ 完了** | いいえ、終わりました | 何もありません |
| 🔵 **◐ 作業中：…（裏で実行）** | はい、このまま自動で続きます | 何もありません（待つだけ） |
| 🟡 **⏸ あなたの返答待ち** | いいえ、質問しています | 質問に答える |
| 🟡 **⏸ あなたの返答待ち** 🔵 **◐ バックグラウンドで 2 件実行中** | 裏の作業は続いていますが、質問しています | 質問に答える（裏の作業は何もしなくてよい） |
| 🟠 **⚠ 未完了、あなたの返答待ち** | いいえ、止まっています | 「続けて」と返す、またはブロックされた作業について判断する |
| 🔴 **✖ 中断** | いいえ、中断またはエラーです | 続けるには返答する |

ターミナルでは、各返答を締めくくる行にこのバッジが付くので、ただの会話の返答でも、どう終わったかがわかります。裏で作業が続いている間は、その内容、進み具合（12/45）、経過時間もパネルに表示されます。

## 好みに合わせてカスタマイズ

ターミナルで使えるバーのスタイルは 6 種類です。

<div align="center">
<img src="docs/jp/bars.webp" width="820" alt="ターミナルの 6 種類のバースタイル：solid、blocks、dots、line、segments、ascii">
</div>

デスクトップアプリと VS Code 拡張機能では、グラフィックで描画するスタイルがさらに 4 種類あります。

<div align="center">
<img src="docs/jp/bars-desktop.webp" width="820" alt="グラフィックで描画する 4 種類のバースタイル：candy、stripes、glossy、neon">
</div>

カラーテーマは 5 種類あります。すっきりした見た目が好みなら、バーの未完了部分（トラック）を破線にすることもできます。

<div align="center">
<img src="docs/jp/themes.webp" width="820" alt="5 種類のカラーテーマ（default、ocean、sunset、neon、mono）と破線のトラックスタイル">
</div>

スペースが足りないときは、1 行に収まるレイアウトが 2 種類あります。

<div align="center">
<img src="docs/jp/layouts.webp" width="728" alt="compact と header のレイアウト。どちらも 1 行に収まる">
</div>

いずれも `~/.claude/settings.json` で設定し、そのあと `/reload-plugins` を実行します。

```json
{
  "pluginConfigs": {
    "task-progress@claude-code-task-progress": {
      "options": {
        "barStyle": "blocks",
        "theme": "ocean",
        "layout": "detailed"
      }
    }
  }
}
```

どのオプションも省略できます。[すべてのオプションを見る（英語）→](docs/guide.md#configuring-styles)

## あなたの言語で表示

パネルの言語は、まず Claude Code の言語設定、次にシステムのロケールに従います。対応言語は **日本語、English、繁體中文、简体中文、한국어、Español、Deutsch、Français** です。自分で指定する場合は、`"language"` を `jp`、`en`、`zh-TW`、`zh-CN`、`kr`、`es`、`de`、`fr` のいずれかに設定します。タスクのタイトルは、Claude が返答に使う言語で書きます。

## デスクトップアプリでの表示

Claude デスクトップアプリの Code タブでは、追加の設定なしで、バーがグラフィックで描画されます。

<div align="center">
<img src="docs/jp/desktop.webp" width="758" alt="デスクトップアプリのパネル。光沢のあるグラフィックのバーが表示されている">
</div>

## インストール

**動作要件：** Claude Code 2.1.275 以降が必要です。

**1. インストールする。** Claude Code で次のコマンドを実行します。

```
/plugin install task-progress --marketplace elvis-ntu/claude-code-task-progress
```

シェルから実行する場合はこちらです。

```bash
claude plugin install task-progress --marketplace elvis-ntu/claude-code-task-progress
```

スコープを聞かれたら**ユーザースコープ**（user scope）を選びます。すべてのプロジェクトで、ターミナルでもデスクトップアプリでも使えるようになります。

**2. 再読み込みする。** `/reload-plugins` を実行するか、新しいセッションを開始します。

**3. 動作を確認する。** サンプルのタスクを 4 件読み込みます。

```
/task-progress demo
```

入力欄の上にパネルが表示されます。`/task-progress clear` で消去できます。以降は、Claude が複数のステップからなる作業を進めるたびに、パネルが自動で表示されます。

## アップデート

**新しいバージョンが出ると、Task Progress がお知らせします。** セッションの開始時に確認し、入力するコマンドをそのまま示す 1 行を表示します。

```
task-progress：GitHub は 0.2.35、このコンピューターは 0.2.34 です。/task-progress update を実行してください
```

あとはコマンドを 2 つ実行するだけです。

```
/task-progress update
/reload-plugins
```

| コマンド | 内容 |
|---|---|
| `/task-progress version` | 実行中のバージョン、インストール済みのバージョン、最新バージョンと、必要な操作があればその内容を表示します |
| `/task-progress update` | 最新バージョンをインストールし、実際にインストールされたことを確認します |
| `/task-progress clean` | このコンピューターから古いバージョンをすぐに削除します |

**更新を気にしたくない場合は？** 自動アップデートを有効にします。`/plugin` を実行して **Marketplaces** を開き、`claude-code-task-progress` を選んで、auto-update を有効にしてください。以降は Claude Code がバックグラウンドで新しいバージョンを取得し、`/reload-plugins` を実行するタイミングを知らせます。

**後片付けも標準で行います。** アップデートのたびに古いバージョンがコンピューターから削除されるので、たまっていくことはありません。

<details>
<summary>シェルから手動でアップデートする</summary>

```bash
claude plugin marketplace update claude-code-task-progress
claude plugin update task-progress
```

そのあと `/reload-plugins` を実行するか、新しいセッションを開始します。詳しくは[ガイド（英語）](docs/guide.md#update)を、各バージョンの変更点は[リリースノート（英語）](docs/release-notes.md)をご覧ください。

</details>

## コマンド

| コマンド | 内容 |
|---|---|
| `/task-progress demo` | サンプルのタスクを 4 件読み込み、パネルの表示を確認できます |
| `/task-progress clear` | パネルを空にします |
| `/task-progress list` | 会話内のすべてのタスクを、件数にかかわらず出力します |
| `/task-progress saver` | トークン節約モードのオンとオフを切り替えます |
| `/task-progress version` · `update` · `clean` | [アップデート](#アップデート)を参照 |

## よくある質問

<details>
<summary><b>トークンを消費しますか？</b></summary>

描画にはトークンを使いません。バー、タイマー、アニメーション、スタイルはすべてお使いのコンピューター上で動きます。Claude に渡る情報もわずかです。実際のセッションでの計測値は、リクエストごとのツール定義が約 580 トークン（通常はキャッシュ料金で課金されます）、プロンプトごとに付く短いリマインダーが約 130 トークン、Claude が進捗を報告するたびに 150〜300 トークンです（最後の数値は推定です）。トークン節約モード（`/task-progress saver`）を使うと、固定分を減らせます。[計測結果を見る（英語）→](docs/guide.md#token-usage)

</details>

<details>
<summary><b>何を読み取りますか？ どこかに送信されるものはありますか？</b></summary>

読み取るのは Claude が作成したタスク、つまり各タスクのタイトルと状態です。Claude がバックグラウンドで始めたコマンドの実行中は、進み具合を表示するためにその出力の末尾も読み取ります（`"backgroundOutput": "off"` で無効にできます）。プロンプト、ファイル、コード、その他のコマンドの出力は読み取らず、プラグイン自身がモデルを呼び出すこともありません。ネットワークへのリクエストはバージョンの確認だけで、GitHub からこのプラグイン自身の `plugin.json` を読み取ります。`"updateCheck": "off"` で無効にできます。コードは 1 つのファイル [`hooks/register.tsx`](hooks/register.tsx) がすべてで、そのまま読めます。[プライバシーの詳細（英語）→](docs/guide.md#privacy-and-security)

</details>

<details>
<summary><b>パーセンテージは何に基づいていますか？</b></summary>

Claude の報告です。Claude は作業を始める前に作業量（ファイル、ステップ、項目）を数え、進めながら完了した数を報告します。10 件中 3 件が終われば 30% と表示されます。経過時間から推定した数値は一切ありません。1 つのステップに時間がかかる場合、そのステップが終わるまで数値は変わりません。その間も「処理中」の行は秒数を数え続けるので、動作中であることがわかります。[進捗の計算方法（英語）→](docs/guide.md#how-progress-is-calculated)

</details>

<details>
<summary><b>パネルが表示されません</b></summary>

`/task-progress demo` を実行してください。パネルが表示されれば、プラグインは正常に動いていて、まだタスクがないだけです。パネルは、Claude が複数のステップからなる作業に取り組むときに表示されます。表示されない場合は、`/reload-plugins` を実行し、`claude plugin list` に `task-progress` が含まれていることを確認してください。なお、プラグインが読み込まれるのは Claude Code のセッションだけで、Chat タブでは読み込まれません。[その他のトラブルシューティング（英語）→](docs/guide.md#troubleshooting)

</details>

<details>
<summary><b>どのプラットフォームでテストしていますか？</b></summary>

Windows 11 で、Claude Code のターミナル、VS Code のターミナル、デスクトップアプリの Code タブをテストしています。macOS と Linux はまだテストしていません。お使いの環境で表示がおかしい場合は、スクリーンショットを添えて [issue を作成](https://github.com/elvis-ntu/claude-code-task-progress/issues)してください。[テスト済みの環境（英語）→](docs/guide.md#tested-environment)

</details>

## さらに詳しく

- **[完全ガイド（英語）](docs/guide.md)**：すべてのオプション、進捗の数え方、トークンのコスト、プライバシー、トラブルシューティング、メンテナー向けの注記を掲載しています。
- **[Issues](https://github.com/elvis-ntu/claude-code-task-progress/issues)**：バグ報告やアイデアを歓迎します。

Task Progress のおかげで気をもむことが減ったら、GitHub で ⭐ を付けていただけると、ほかの人にも見つけてもらいやすくなります。

## ライセンス

[MIT](LICENSE)。自由に使用、改変、共有できます。

<sub>Task Progress はコミュニティ製のプラグインで、Anthropic とは提携していません。このページの画像は、サンプルの作業に対するプラグイン自身の出力をもとに描いたものです。</sub>
