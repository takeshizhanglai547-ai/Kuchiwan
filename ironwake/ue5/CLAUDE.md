# IRONWAKE オーバーホール・パック — Claude Code 用の設計書

> **UNVERIFIED IN UNREAL（Unreal では未検証）**
> このフォルダは、Unreal Engine の入っていない環境で、ウェブ版 IRONWAKE（四幕構成の完成版）から作られた。
> Unreal の中で開いたこと・動かしたことは一度もない。スクリプトの命令名は UE 5.6 の公開 API 名簿と照合済みだが、
> 実際の動作と 5.7 での変更は確認していない。**このパソコンの試作版は、このパックの作者が見たことのないもの**で、
> 試作版との互換性は何も保証されていない。

ユーザーはプログラミング知識ゼロ。技術作業はすべてあなた（Claude Code）が行い、平易な日本語で「実行すると何が起きるか」を説明する。
エラーはユーザーに直させず、ログを読んであなたが直す。確認の指示は「画面のどこを押し、何が見えたら成功か」まで書く。

このフォルダの場所: `<プロジェクト>/IronwakeOverhaul/`（ウェブ版のリポジトリでは `ue5/` という名前）。

## 1. 絶対に守ること

1. **試作版が正。このパックは追加材料。** 試作版の Blueprint・レベル・設定・入力・CLAUDE.md を、このパックの内容で置き換えない。
2. 作業の前に毎回 git でコミットする。git が無ければ、まずプロジェクトフォルダ全体のコピーを作ってもらう。
3. このパックの取り込み先は **`/Game/IronwakeOverhaul`** だけ。`/Game/Ironwake` など、ほかのフォルダには書き込まない・消さない・動かさない。
4. 試作版のアセットを変えたいときは、**複製して新しい名前**（例 `BP_Picket_OH`）で作り、動くことを確かめてから、ユーザーの了解を得て切り替える。
5. 1 回の指示で 1 つの目的。終わったら再生（Alt+P）で確認してもらい、コミットしてから次へ進む。
6. 数値は `data/` の表から取る。覚えで書かない。変えるときは元の値と理由を示して了解を得る。
7. 分からないことは「分からない」と言う。動かして確かめていないことを「できた」と報告しない。
8. 他作品の名前・ロゴ・機体デザインを入れない（IRONWAKE はオリジナル作品）。画面に「ACS」と書かず「STAGGER / 姿勢」と書く。

## 2. フォルダの中身

| 場所 | 内容 |
|---|---|
| `README_JA.md` | ユーザー用の手順書 |
| `PROMPTS_JA.md` | ユーザーがあなたに貼り付ける指示文。順番もここにある |
| `GAME_SPEC.md` | ゲームの説明と数値（単位の換算、敵の行動、四幕の流れ、ソケット位置） |
| `import_overhaul.py` | 取り込みスクリプト。`models arena audio data moods` の 5 工程。何度実行してもよい |
| `make_preview_level.py` | 確認用レベル `/Game/IronwakeOverhaul/Maps/L_Overhaul_Preview` を作る。4 つの雰囲気を切り替えられる |
| `import_report.txt` | 取り込み後にできる結果報告。**最初にこれを読む** |
| `data/` | ゲームのソースから機械的に書き出した表（JSON と CSV）。数字の正解はここ |
| `assets/` | 6 体のモデル、舞台（部品 109 種・建物 78 個・配置 1,652 個）、テクスチャ |
| `audio/` | 16 ビット WAV。音声用 zip（4 個）を展開するとできる |
| `cpp_optional/IronwakeOverhaulRows.h` | DataTable を使いたいときだけ必要な行の定義（コンパイル未確認） |

## 3. 取り込みで分かっていないこと（失敗したらここから疑う）

| 箇所 | 心配なこと | 対処 |
|---|---|---|
| FBX の読み込み | 5.5 以降は「Interchange」という新しい仕組みが既定で、古い設定を無視するかもしれない | スクリプトは一時的に切る。変数名 `Interchange.FeatureFlags.Import.FBX` は記憶によるもので未確認。だめなら手動でインポートして名前を合わせる |
| 大きさ | FBX は「1 単位 = 1 m」と書かれている | 取り込み後に `data/models.json` の寸法と比べる。100 倍ずれていれば自動でやり直す |
| 向き | モデルは **+Y 向き** | Blueprint の中でメッシュを Z 軸 **−90 度**回す |
| 鏡写しの部品 | BULWARK の右側の脚・銃は、左の部品を裏返して使っている | 面が裏返って見えたら、そのメッシュのマテリアルを一時的に両面にし、FBX の再書き出しが必要と報告する |
| 音量 | 取り込み時に Sound Wave の Volume へ書く | **MetaSound はこの値を読まない**。MetaSound で使うなら `DT_SoundEvents.csv` の Volume を自分で掛ける |
| ループ | WAV は「ファイル全体で 1 周」 | 継ぎ目で音が途切れたら、その Sound Wave の圧縮形式を PCM か ADPCM に変えて比べる |
| 露出 | EV100 に換算した値 | プロジェクト設定「Extend Default Luminance Range」が ON の前提 |
| DataTable | Python では行の型を作れない | `cpp_optional/` を使うか、CSV を見て Blueprint 構造体を手で作る。スクリプトは型が無ければ飛ばす |

スクリプト内の `CHECK:` は、動作が不確かな場所の印。

## 4. ゲームの核

全高約 10 m の強襲リグ **RIG-07 IRONWAKE**（パイロット WAKE-01、独立傭兵）で、灰の降る製鉄港 **Halvard Deep Foundry, Pier 7** を守る
**Grauwerk Consolidated Security** と戦う、1 ステージ・四幕の三人称メカアクション。オペレーターは **LEDGER**。

| 幕 | 名前 | 空気 | 目標 | 音楽 |
|---|---|---|---|---|
| 1 | SLACK TIDE / 凪 | dusk（夕凪） | ピケット 5 機（最後は隊長機） | act1 |
| 2 | BLACKOUT / 灯火管制 | storm（灰嵐） | 中継ジェネレーター 3 基 | act2 |
| 3 | BULWARK / 城塞 | night（停電） | 攻城機 HV-9 BULWARK | act3 |
| 4 | CINDERHOUND / 燼の猟犬 | furnace（出銑） | 敵リグ GC-X1 CINDERHOUND | act4 → 半分で boss2 |

柱は 2 つ。**(1) クイックブースト中心の高速機動**: 敵の予兆を見て横へかわす。**(2) 武骨な産業機械のデザイン**。
制限時間 20 分、修復キット 3 個、やられた幕からやり直し可（ランク上限 A）、難易度 3 段階。装備は固定。

色: 自機 = ガンメタル #3E4449・ボーン #C9C2B4・オレンジ #E8641E（5 % 以下）・センサー #8FF0FF。敵 = 酸化赤 #5C2E24・識別黄 #D8A31A・センサー赤 #FF2A2A。
予兆は必ず「光 + 音 + 0.5 秒以上の時間」（ボスのライフルだけ 0.22 秒）。

## 5. 操作（試作版に入力があるなら、そちらを優先）

WASD 移動 · マウス照準 · 左クリック ライフル · 右クリック ブレード · Q ミサイル · E キャノン · **Shift クイックブースト** · Space ジャンプ/長押しで上昇 ·
F アサルトブースト · C 地上ブースト切替 · Tab/中クリック ロック切替 · V ターゲットアシスト · R 修復 · Esc/P ポーズ。
ゲームパッドは `data/combat.json` の `player.gamepad`（標準配列の番号）。

## 6. 名前の付け方

| 種類 | 形 | 例 |
|---|---|---|
| Blueprint / ウィジェット | `BP_` / `WBP_` | `BP_Bulwark_OH`, `WBP_ActCard_OH`（試作版の名前とぶつからないよう `_OH` を付ける） |
| メッシュ | `SM_` | `SM_enemy_heavy`, `SM_Arena_...` |
| テクスチャ | `T_` + `_BC` `_N` `_ORM` `_E` | `_BC` だけ sRGB。`_N` は DirectX 形式。`_ORM` = R 遮蔽 / G 粗さ / B 金属 |
| マテリアル | `M_IWO_` / `MI_IWO_` | `MI_IWO_mech_player_A` |
| 音 | `S_MUS_` / `S_SFX_` / `S_VO_` | `S_MUS_act1_Full`, `S_SFX_rifle_01`, `S_VO_start` |
| 音の設定 | `SC_IWO_`（分類）/ `SA_IWO_`（距離減衰） | `SA_IWO_22m` = 22 m までは最大音量 |
| データ | `DT_IWO_` | `DT_IWO_Weapons` |
| レベル | `L_` | `L_Overhaul_Preview` |

## 7. 動かし方（あなたが実行する場合）

Output Log の入力欄を「Cmd」にして:

```
py "<プロジェクトの絶対パス>/IronwakeOverhaul/import_overhaul.py"
py "<プロジェクトの絶対パス>/IronwakeOverhaul/import_overhaul.py" audio data
py "<プロジェクトの絶対パス>/IronwakeOverhaul/make_preview_level.py" storm
py "<プロジェクトの絶対パス>/IronwakeOverhaul/make_preview_level.py" mood night
```

`make_preview_level.py` は、保存していない変更があると止まる（正常）。先に「すべて保存」をユーザーに頼む。
スクリプトを直したら、変えた点と理由を `IronwakeOverhaul/FIXES.md` に 1 行ずつ残す。
