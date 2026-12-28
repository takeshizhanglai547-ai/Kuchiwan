# 婆走 -BASOU-（Unreal Engine 5.9 版）設計書

このファイルは、利用者の PC で Claude Code が作業するための案内です。
**このプロジェクトは UE 5.9 の実機で一度も組み立ても起動もしていません**（作成環境に UE も GPU も無かった）。書いてあることは「そう作ってある」であって「そう動いた」ではありません。

## 利用者について・守ること

- 利用者はプログラミングの知識がありません。日本語で、することを1つずつ、画面に見える言葉で伝える
- 直したら「確かめたこと」と「まだ確かめていないこと」を分けて報告する。組み立てが通っただけで「動きます」と言わない
- UE の名前を記憶で書かない。この PC の `Engine\Source` のヘッダーか、公式ドキュメントで確かめる。記録は `API_CHECK.md`
- エラーを消すために機能を削らない
- 作品の決まり: 誰も死なない（体力が尽きたら気絶）、血を出さない、子どもを出さない。実在の地名・会社・商品・人物・既存ゲームの名前を画面に出さない
- 利用者が頼むまで、コミット・プッシュ・公開をしない

## 全体のつながり

```
basou/data/*.json, *.bin      村・地形・水・任務・人・乗り物の数値（ブラウザー版と共用。ここが本物）
basou/assets/world/ue/*.glb   建物・小物・植物・乗り物（非圧縮）
basou/ue5/Import/             人物・動き・動物・地面の絵（UE 用に整えた物）
        │  Content/Python/basou_build.py（村づくり）
        ▼
Content/Basou/ …… アセットとマップ L_Basou（git に入れない。いつでも作り直せる）
Content/Data/  …… 数値の写し＋ue_models.json＋ue_chars.json（同上）
        │  Source/Basou（C++）が実行時に読む
        ▼
      ゲーム
```

- `Content/Basou` と `Content/Data` は手で直さない。村づくりで上書きされる。元（data、Import、basou_build.py）を直す
- 利用者がエディターで足した物は残る。村づくりが消すのは、タグ `BasouAuto` の付いたアクターだけ
- 人・乗り物・任務の物は、マップには置かず、ゲーム開始後に C++ が出す

## 組み立て・確かめ

| すること | 命令 |
|---|---|
| 全部（組み立て → 村づくり → エディター） | `SETUP_WINDOWS.bat` |
| 組み立てだけ | `<UE>\Engine\Build\BatchFiles\Build.bat BasouEditor Win64 Development -Project="<ue5>\Basou.uproject" -WaitMutex` |
| 村づくりだけ | `REBUILD_VILLAGE.bat` |
| 書式の検査 | `python tools\lint_ue.py` |
| 村づくりの試験（偽の unreal で最後まで流す。C++ の組み立て道具も要る） | `python tests\test_python.py` |
| 波と流れの式の突き合わせ（Node.js と C++ の組み立て道具が要る） | `python tests\test_waves.py` |
| 道の網の突き合わせ（Node.js と C++ の組み立て道具が要る） | `python tests\test_roads.py` |
| 馬の歩き方の突き合わせ（同上。先に `basou` で `npm install`） | `python tests\test_horse.py` |
| 偽ヘッダーでの構文検査（clang がある場合だけ） | `python tests\clang_check.py` |

- Python が無ければ、エンジン付属の `<UE>\Engine\Binaries\ThirdParty\Python3\Win64\python.exe` を使う
- エンジンの場所は `tools\basou.ps1` が探す。見つからないときは環境変数 `BASOU_UE` に `UE_5.9` のフォルダを入れる
- 記録は `Saved\BasouBuild`（`build_log.txt` `village_log.txt` `package_log.txt` `村づくり報告.txt`）。`report.txt` の最後の `RESULT=OK|PARTIAL|ABORT` で成否が分かる（PARTIAL は「できていない物がある」。直すまで完成と言わない）。`RETRY=EDITOR` の行は「画面なしでは素材を組み立てられなかった」の合図
- エディターが開いたままだと組み立ても村づくりも失敗する

`tests/stubs` は、公式ページの宣言から作った**偽のヘッダー**です。UE の実物があるなら、そちらが正しい。

## 座標（間違えやすい）

- データと GLB は glTF 式: メートル、Y が上、+X が東、+Z が南
- UE への変換は `(x, y, z)` → `(x*100, z*100, y*100)`。C++ は `BasouMath::ToUE`、Python は `basou_geo.ue_pos`
- 向き `heading`（ラジアン、0 が +Z、正面の向き = (sin h, cos h)）→ アクターの Yaw = `90 - deg(h)`。置いたモデルの回転 `ry` → Yaw = `-deg(ry)`
- モデルは glTF の +Z が正面 → UE では +Y が正面。だから人物と車のメッシュは、アクターに対して Yaw -90 で付けてある
- `docs/MISSION_DSL.md` に別の UE 変換が書いてあっても、このプロジェクトは上の式で統一している。混ぜない
- 村づくりの最初に、見本の箱（glTF で 1×2×3m → UE で 100×300×200）を取り込んで確かめている。違えば報告に出る

## C++（Source/Basou）

| ファイル | 役目 |
|---|---|
| BasouJson | JSON を「無ければ既定値」で読む。ほかのファイルは JSON の API を直接使わない |
| BasouData | 数値とアセットの入口（GameInstanceSubsystem）。地面の高さ、道の網、場所の指定、名前からアセットを読む |
| BasouGameInstance | お金・持ち物・評判・終えた任務・保存（SaveGame） |
| BasouGameMode | 係を生成してつなぐ。人・車の出現、当たり、爆発、音、病院と交番からの再開 |
| BasouPlayer / BasouPlayerController | ウメ。操作の割り当ては Controller の `BuildInput` でコードから作る（アセットは無い） |
| BasouCharacter / BasouAnimInstance | 人の土台、ラグドール、動きの合成 |
| BasouNpc / BasouPopulation | 村人の日課、通報、逃げる、戦う。まわりの人と車の数の管理 |
| BasouPolice | 手配の星、追跡、見失い |
| BasouRoads.h | 道の網の組み立てだけの計算（UE の型を使わない）。道は `world.json` の `roads`。`basou/src/world/graph.js` と同じつながりになる。`data/roads.json` は古い版で、使わない |
| BasouVehicle | 乗り物（自前の運転計算。Chaos Vehicle は使わない） |
| BasouHorse.h | 馬の歩き方だけの計算（UE の型を使わない）。`basou/src/player/vehicles.js` の `_horse` と同じ式なので、片方だけ直さない |
| BasouMissionRunner / BasouMissionRun | 任務。`missions.json` の手順を上から実行する。会話劇、失敗とやり直し、街の出来事、幕開け |
| BasouActivities / BasouInteract | 店、寝床、体操・釣りなどの遊び、「E で○○」 |
| BasouHUD | 画面表示とメニュー（UMG は使わず Canvas で描く） |
| BasouSky / BasouFx | 時刻・天気・太陽・雨（真上からの線で屋根の高さを調べ、軒下と屋内には降らせない）、煙や火花 |
| BasouWorldActors | 扉、壊れる物、まとめて置いた物（BasouInstanceGroup）、飛び道具、列車、踏切の遮断機と警報灯（BasouCrossing） |
| BasouBuildLibrary | 村づくりの Python から呼ぶ、当たり判定づくり（エディター専用の処理を含む） |

### 名前の約束

C++ はアセットを名前で読む。無いときは日本語の警告を1回出して、止まらずに続ける。

`/Game/Basou/Models/SM_<id>`、`Chars/SK_<id>`、`Anims/A_<動き>`、`Audio/S_<音>`、`UI/T_<絵>`、`Materials/M_<素材>`、部品は `SM_<id>__<部品名>`。

### 人物

- 骨組みは13人とも同じ（UE マネキンと同じ名前、53本）。どの骨も、基準の姿勢では回転ゼロ
- 1人目の `ume.glb` に62個の動きを入れてあり、いっしょに取り込む。2人目以降は `SK_ume` の Skeleton を共用する
- アニメーション Blueprint は使わない。`FBasouAnimProxy::EvaluateSamples` が動きを直接読み、**回転だけ**をもらう。骨の長さはその人の物を使い、腰の高さは脚の長さの比で合わせる。座る動き（`bAbs`）だけは座面の高さを守る
- 体格・歩幅・腰の曲がり・手の握りの数値は `Import/chars/chars.json`（ゲーム内では `ue_chars.json`）
- 立ち姿は人ごとの癖で選び、21〜38秒ごとに身じろぎ（`idle2`）をはさんで次へ替わる。物を持つ間は `idle`。割り当ては `BasouAnimInstance.cpp` の `BasouStances`（`src/chars/character.js` の `STAND` と `ARM`）
- 服の色違いは `M_Char_<id>_v0`、`_v1` …。名前のある人はいつも同じ色になる
- 作り直すとき: `tools/prep_chars.py <圧縮前 GLB のフォルダ>`（元は `basou/blender/chars`。Pillow が要る）。絵は梅とキヨだけ 2048、ほかは 1024 に縮める（`SIDE`）
- `_orm` の絵は 赤=肌の場所・緑=粗さ・青=くぼみ。**青は金属ではない**（金属は 0 に固定してある）
- `basou/assets/chars/*.glb` はブラウザー用に圧縮してあり、UE では読めない

### 任務を足す・直す

- 書き方は `basou/docs/MISSION_DSL.md`、中身は `basou/data/missions.json`
- 手順の種類を増やすとき: `BasouMissionRun.cpp` の `Enter`（始まり）、`Tick`（毎コマ。true で次へ）、`Instant`（途中再開で飛ばすときの扱い）
- ブラウザー版の同じ処理は `basou/src/mission/steps.js`。動きがそろっているか見比べる
- 直したら村づくり（データの写し）が要る

## 村づくり（Content/Python）

| ファイル | 役目 |
|---|---|
| basou_build.py | 本体。全体の流れ、取り込み、配置、保存、報告 |
| basou_ue.py | UE とのやりとりの共通部（報告、取り込みの予約、素材を部品から組む `Mat`） |
| basou_glb.py | GLB を1モデル1ファイルに分ける（当たり判定・部品・目印・素材の設定もここ） |
| basou_geo.py | 地形・外の山・道・田畑・草・木の散らし方・地図の絵・地面の種類の図 |
| basou_struct.py | 橋・石垣・塀・坑口・石段・堰・岸壁・線路・用水路・電線・路面の線・歩道の縁石と植えます・駅前の上屋・店の看板・踏切の敷板・建設現場などの箱と丸棒（`world.json` の `works`。名前が `Hidden` で始まる物は当たりだけで見えない）・跳び台（`activities.json` の `stunts`。板には当たりが無く、車は `HiddenRamp_` の1枚の坂に乗る）（1つの物ごとに1アセット） |
| basou_water.py | `data/water.bin` を読み、川・滝・海の水面の形と、素材へ渡す数値の絵を作る |
| basou_hlsl.py | 地面・道・石垣・水の、画素ごとの計算（HLSL の文字） |
| basou_mats.py | 絵の取り込みと、素材づくり（専用の素材と、GLB から自動で作る素材） |
| basou_wav.py | 効果音の合成 |

窓明かりは「1軒の・同じ階の・同じ向きの壁」ごとに灯る。壁ごとの数を `glb.bake_windows` が頂点の透明度へ焼き込み、素材が1軒ごとの乱数（PerInstanceRandom）と足す。必ず点く部屋（駐在所・診療所など）は、モデルの側がわざと法線を傾けて印にしてある。`bake_windows` が印を読み、法線は形から作り直す。看板の「夜だけ現れる板」は UE 用のモデルには入っていないので、駐在所の看板と赤い門灯は本物の灯り（`LIGHT_sign` `LIGHT_red`）で照らす。

`Import/tex` の絵は `tools/prep_tex.py` が `basou/assets/tex` から作る（Pillow と numpy が要る。元の絵が変わったかは `--check` で分かる）。

### 地面

- 1m の升目。128m 四方の板 64 枚（1枚 32,768 三角形、合計 2,097,152）。Nanite で描き、当たり判定は同じ三角形そのまま。だから Nanite の代替の形は1枚も減らさない設定にしてある（`exact`）
- 高さを聞くとき（`Village.at`、C++ の `BasouData`）は、升を u+v=1 の斜めで割った三角形の上の高さを返す。割り方を変えると足が浮く
- 色と種類は形に持たせず、素材 `M_Terrain` が世界の位置から図（`T_map_w0〜2`、`T_map_land`）を読んで決める。用水路の通る升だけ、底を抜ける `M_TerrainCut`

### 水（川4本・滝・海）

- 式のおおもとは `basou/src/world/hydro.js`。C++ は `Source/Basou/BasouWaves.h`、素材は `basou_hlsl.py`。**3か所は同じ式なので、1つだけ直さない**。`tests/test_waves.py` と `tests/test_python.py` の `Hlsl` が食い違いを見つける
- 波の時刻は C++ が毎コマ `MPC_Water`（Ph0, Ph1, Rain, Night）に入れる。C++ が動いていないエディター画面では波は止まって見える
- 水のメッシュに当たり判定は無い。水の中かどうかは C++ の `UBasouData`（`WaterHeight` `WaterFlow` `WaterKind`）が答える。`BasouWater` は船・しぶき・音を動かす係
- 川口では、川の面が海の波へ混ざりきる所まで海の面を張らず、重なる頂点は川の面の高さへ合わせる（`river_owns` `wave_size`）。支流の終わりは本流の水面へなじませ、端は本流か地面の下へもぐらせる（`join` `tail`）。`water.bin` の数値そのものは変えないので、合流の手前 8m ほどは、見える水面と体の浮く高さが最大 0.3m ほど違う
- 海の色は `src/world/aqua.js` と同じ数値。片方を変えると `test_sea_colour_matches_web` が落ちる
- 高さ 3m を超える滝だけ、幕の前に水の筋を束ねる（`strands`。頂点色の緑が .1 を超える所）。急な区間の泡は `rapid_foam` が組み直してから表に入れる。どちらも `src/world/aqua.js` と同じ式
- 川の uv は「数値の絵の中の番地」で、模様の位置ではない。海の uv は「升の大きさ」と「地面の高さ」

- 中身の指紋を `Saved/BasouBuild/state.json` に持ち、変わらない物は作り直さない（絵・素材・形・音・人物）。**全部うまくいった物だけを記録する**。素材か当たり判定か設定が1つでも欠けたら記録せず、次の回に作り直す。飛ばす形も、素材と当たり判定が付いているかは毎回見る。全部やり直すときはこのファイルを消す
- 素材は1つずつ作る（`make_material`）。絵が1枚欠けても、その絵を使う素材だけが失敗になる。`basou_ue.py` `basou_mats.py` `basou_hlsl.py` のどれかを書き換えると、素材は全部作り直す
- 地面は Landscape ではなく、64枚の静的メッシュ（見える形のまま当たり判定）
- 動かない大きな物は Nanite。ガラスは Nanite に入れられないので `__GLASS` として分けてある
- 素材は GLB の設定を読んで、自前のマスター素材として作る

## 実機で最初に疑う所（危ない順）

1. **C++ の組み立て**: 偽ヘッダーでしか検査していない。とくに `BasouAnimInstance.cpp`（骨の配列の型）、`BasouHUD.cpp`（Canvas と文字）、`BasouBuildLibrary.cpp`（当たり判定）、`BasouJson.cpp`
2. **人物の取り込み**: 62個の動きの名前が `A_<動き>` に直っているか、2人目以降が同じ Skeleton になっているか
3. **素材づくり**: 端子の名前の違いで線がつながらないと、報告の「失敗」に「素材 …ができていません」と出る。地面・道・石垣・水は HLSL を書いた `Custom` ノードなので、書き間違いは素材エディターの赤い文字で分かる
4. **頂点の色**: 建物が暗すぎ・白すぎるときは、素材の数値 `VtxGamma` を 0 にして比べる
5. **コマンド画面だけの村づくり**: `-run=pythonscript -AllowCommandletRendering` で終わらないときや、素材を組み立てられなかったときは、自動でエディターを開いてやり直す
6. **水の見た目**: 濃さの単位を確かめられていない。濃すぎ・透けすぎなら素材の数値 `WaterUnit` を動かす
7. **重さ**: 木や草が多い。`stat unit` と `stat gpu` で測ってから直す

## エディターとつなぐ

公式の Unreal MCP（実験的）が使える。手順は `PROMPTS_JA.md` の2番。`.mcp.json` は `ue5` フォルダにできる。エディターが開いている間だけつながる。
マップを直接直しても、`BasouAuto` の付いた物は次の村づくりで元に戻る。残したい変更は basou_build.py か data に書く。

## まだ無いもの

- 声、音楽（効果音だけ）。顔の表情（モデルには入っているが、動かしていない）
- ブラウザー版とは、店の画面・小さな遊び・カメラの細かな演出が少し違う
- ゲームパッドの割り当て変更、画質の設定画面
