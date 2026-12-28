# 婆走 -BASOU-　Unreal Engine 5.9 版

八十二歳の鬼塚ウメが、架空の「八重咲村」で好きに暴れるオープンワールドゲームの Unreal Engine 版です。

> **必ず先に読んでください**
> この UE5 版は、**Unreal Engine 5.9 の実機では一度も組み立ても起動もしていません**。作った環境に Unreal Engine も GPU も無かったためです。
> 命令の名前と使い方は公式ドキュメントと照らし合わせてあります（`API_CHECK.md`）が、最初の1回は組み立てエラーが出るものと思ってください。
> 出たときは、`PROMPTS_JA.md` の文章を Claude Code に貼れば直してもらえます。プログラミングの知識は要りません。
> すぐに遊びたいときは、ブラウザー版（`basou/index.html`）があります。

## 1. 必要なもの

| もの | 内容 |
|---|---|
| パソコン | Windows 11、4コア 2.5GHz 以上の CPU、メモリ 32GB、ビデオメモリ 8GB 以上、DirectX 12（Epic の推奨） |
| グラフィックボード | NVIDIA RTX 2000 番台以降／AMD RX 6000 番台以降／Intel Arc（反射と間接光の Lumen に必要） |
| Unreal Engine 5.9 | 無料で入手できます（利用条件は Epic の規約に従います） |
| Visual Studio 2026 Community | 無料。C++ を組み立てる道具です |
| 空き容量と時間 | Unreal Engine と Visual Studio はどちらも大きなソフトです。公式ページに合計の目安が見つからなかったため、数字は書いていません。インストール画面に出る必要容量を確かめてください。最初の準備も長くかかります |

出典: [必要な性能（公式・英語）](https://dev.epicgames.com/documentation/en-us/unreal-engine/hardware-and-software-specifications-for-unreal-engine)

## 2. 入れる（最初の1回だけ）

1. **Unreal Engine 5.9**
   1. [Epic Games Launcher](https://store.epicgames.com/ja/download) を入れて開く
   2. 左の「Unreal Engine」→ 上の「ライブラリ」
   3. 「Engine バージョン」の横の「＋」→ **5.9** を選んで「インストール」
2. **Visual Studio 2026 Community**
   1. [ダウンロードページ](https://visualstudio.microsoft.com/ja/downloads/) から Community を入れる
   2. 途中の画面で「**C++ によるゲーム開発**」に印を付ける
   3. 終わったら PC を再起動する
3. **このゲーム**
   - Claude Code に、次の文をそのまま貼る（このゲームは、まだリポジトリの本線 `main` に入っていません。ふつうに取ると `basou` フォルダが見当たりません）
     > C:\Kuchiwan に Kuchiwan リポジトリを取ってきて。ブランチは claude/gracious-johnson-9zhktm。もうあるなら、そのブランチの最新版にして。終わったら basou\ue5\SETUP_WINDOWS.bat があるか確かめて。
   - 置き場所は `C:\Kuchiwan` のような、**短くて日本語の入らない場所**がおすすめ
   - `ue5` フォルダだけを抜き出さないでください。隣の `data` と `assets` も使います

## 3. 準備する（ダブルクリック1回）

`basou` → `ue5` フォルダの **`SETUP_WINDOWS.bat`** をダブルクリックします。

1. 黒い窓が開き、Unreal Engine と Visual Studio を探します
2. ゲーム本体（C++）を組み立てます
3. 村を作ります（モデル・素材・効果音・地形・建物の配置）
4. Unreal Editor が開きます

文字が流れている間は動いています。閉じずに待ってください。途中で「×」が出たら、その下に書いてあるとおりにします。

「Windows によって PC が保護されました」と出たら、「詳細情報」→「実行」です。

## 4. 遊ぶ

- **エディターから**: 上にある緑色の ▶（プレイ）を押す。右下に「シェーダーをコンパイル中」と出ている間は、画面が灰色だったり重かったりします
- **ゲームだけ**: `RUN_GAME.bat` をダブルクリック
- 題名の画面で「はじめる」を選ぶと、操作の手ほどきから始まります

### 操作

| すること | キーボード・マウス | ゲームパッド |
|---|---|---|
| 歩く／運転する | W A S D（矢印でも可） | 左スティック |
| 見回す | マウス | 右スティック |
| 走る | Shift を押している間 | 左スティック押し込み |
| 跳ぶ／（車）サイドブレーキ | Space | A |
| 攻撃 | 左クリック（X） | 右トリガー |
| 構える | 右クリック（Z） | 左トリガー |
| 避ける | V | B |
| しゃがむ | C（Ctrl） | 右スティック押し込み |
| 話す・調べる・任務を受ける | E | X |
| 乗る／降りる・車を奪う | F | Y |
| 警笛 | H | 十字キー右 |
| 武器を替える | ホイール、Tab、Q、数字の1〜8 | LB・RB |
| 弾を込める／武器を捨てる | R ／ G | 十字キー左 ／ － |
| 挑発する | T | 十字キー下 |
| キヨを呼ぶ・帰す | K | 電話から |
| 電話／持ち物／地図 | P ／ I ／ M | 十字キー上 ／ － ／ 左の小ボタン |
| 小休止（記録・音量・操作の一覧） | Esc | 右の小ボタン |

エディターの中では Esc を押すとプレイそのものが終わります。小休止は **BackSpace** を使ってください。

### できること

- 物語の任務12本、村の頼まれごと10本、街の出来事8種類、シニアカーのタイム計測3本
- 乗り物15種類、武器、通報と追っ手、隠れて逃げ切る仕組み
- 体操・盆踊り・ゲートボール・釣り・草競馬・大根運び、店・質屋・銭湯・寝床
- 昼と夜、天気。誰も死にません。体力が尽きたら気絶するだけです

### 新しい版を取り直したとき

**`SETUP_WINDOWS.bat` をもう一度ダブルクリック**します。ゲーム本体と村の両方が変わっていることがあるので、`REBUILD_VILLAGE.bat` だけでは足りません。先に Unreal Editor を閉じてください。2回目からは、変わった物だけを作り直します。

## 5. うまくいかないとき

| 起きたこと | すること |
|---|---|
| `basou` フォルダが無い | 上の「2. 入れる」の3番の文を Claude Code に貼る（ブランチが違います） |
| 「組み立てに失敗しました」 | `PROMPTS_JA.md` の1番を Claude Code に貼る |
| 「村づくりが終わりませんでした」 | `PROMPTS_JA.md` の3番を貼る |
| 「村に、できていない物が残っています」 | もう一度 `SETUP_WINDOWS.bat`（失敗した物だけ作り直す）。同じ失敗が残れば `PROMPTS_JA.md` の3番を貼る |
| 押しても真っ黒／落ちる | `PROMPTS_JA.md` の4番を貼る |
| 重い | `PROMPTS_JA.md` の5番を貼る |
| 人が立ったまま滑る／手足が変 | `PROMPTS_JA.md` の6番を貼る |

記録はすべて `ue5\Saved\BasouBuild` にあります（`build_log.txt`、`village_log.txt`、`村づくり報告.txt`）。

## 6. もっと良くする

`PROMPTS_JA.md` に、そのまま貼れる文章があります。Unreal Editor と Claude Code を直接つなぐ手順（公式の Unreal MCP）も、そこに書いてあります。

## 7. 人に渡せる形にする

`PACKAGE_WINDOWS.bat` をダブルクリックすると、`ue5\Packaged` に、Unreal Engine が無い Windows PC でも動く形ができます（これも未検証です）。

## 8. ほかのファイル

| ファイル | 役目 |
|---|---|
| `REBUILD_VILLAGE.bat` | 村だけ作り直す。自分でモデルやデータを直したときに使う（新しい版を取り直したときは `SETUP_WINDOWS.bat`） |
| `PROMPTS_JA.md` | Claude Code に貼る文章集 |
| `CLAUDE.md` | Claude Code が読む設計書 |
| `API_CHECK.md` | 公式ドキュメントとの照合の記録 |

素材の出典と権利は `basou/docs/LICENSES*.md` にあります。画面の文字は Windows に入っている日本語フォントを使います。好きなフォントを使いたいときは `ue5/Content/Fonts` に入れてください。
