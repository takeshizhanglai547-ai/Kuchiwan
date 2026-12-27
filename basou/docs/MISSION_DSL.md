# 任務データの書式（data/missions.json）

Web版（`src/mission/runner.js` + `steps.js`）と UE5 版が同じ JSON を読む。実行系が変わっても、この文書の意味を守れば同じ任務になる。
長さは m、時間は秒、所持金は円、角度はラジアン。`heading 0 = +Z(南)`、前方 = `(sin h, 0, cos h)`。UE へは `X=x*100, Y=z*100, Z=y*100`（cm）。

## 全体
```
{ opening:{幕開け}, missions:[物語12], sides:[寄り道10], events:[街の出来事8] }      data/activities.json の gp[] も同じ書式
```
| 任務の項目 | 意味 |
|---|---|
| `id title sub giver desc` | 識別子、題、副題、依頼人の名前、説明 |
| `poi` / `at` | 受注地点（下の「位置」） |
| `requires[]` | 先に終える任務。全部済みで受注印が出る |
| `hour` `hours[a,b]` `weather` `music` | 開始時に合わせる時刻 / 受けられる時間帯 / 天気 / 曲 |
| `reward repGain items[] flag` | 報酬、評判、品物、恒久フラグ |
| `cast[]` | 任務の間ずっといる登場物（下の「登場物」） |
| `intro[] outro[]` | 会話場面。`stage` `outroStage` は開始前にウメを立たせる位置 |
| `steps[]` | 手順。上から順に進む |
| `bonus[]` | `{kind,text,reward}`。`time`(sec以内) `stolen`(円以上) `noHurt` |
| `failOn[]` | 全手順共通の失敗条件 |
| `repeat medals` | 再挑戦可 / GPの金銀銅の秒数 |
| `maxSec leash near` | events専用。寿命、離れたら消える距離、発生の近さ |

`opening` は「始める」を選んだ直後だけ流れる場面と手ほどき。`hour cast stage intro steps` を任務と同じ書式で持つ。任務の数・報酬・記録には入らず、失敗もしない。途中で任務を始めたら捨てる（web: `missions.startOpening()`、合図は `game:new`、終わりは `opening:end`）。

## 位置
| 形 | 意味 |
|---|---|
| `{x,z,h?}` | 世界座標 |
| `{poi,front,side,dx,dz,turn}` | 施設の正面方向へ front、正面を向いて +X 側へ side。`dx,dz` は世界軸の足し引き。向きは施設の heading + turn |
| `{ent,i?,front,side}` | 登場物を基準にする |
| `"player"` | ウメの位置 |
| `"@here"` | events だけ。発生地点の道端に置き換わる |
y は地面（屋内は床）の高さ。

## 台詞の行
`{who, text, sec?, shot?, off?, from?, look?, fov?}`。`[[語]]` は字幕の強調。`shot` は `close two over wide`、省略時は話者を交互に写す。`off:true` は画面外の声。`from`/`look` で直にカメラを指定できる。決定・攻撃・跳躍で次の行、小休止ボタンで場面ごと飛ばす。

## 登場物（cast / spawn.ents）
共通 `tag at n spread names[] name scale respawn hint keep`。種別は次のどれか一つの鍵で決まる。

| 鍵 | 種別と追加項目 |
|---|---|
| `npc` | 体型の型。`hp weapon behavior anim seed`。`villager` を書くと data/npcs.json の村人本人を借りる |
| `vehicle` | data/vehicles.json の車種。`own`(ウメの愛車を新しく出さずに連れてくる) `color hp locked driver driverName route[] loop speed rubber hunt`。route は道なりの自動運転、hunt は対象を追う |
| `prop` | data/models.json の造形。`hp radius height` があれば壊せる |
| `animal` | `inoshishi saru` など。`hp behavior` |

`behavior`: `idle guard attack flee follow wander leave`。手順で必要な乗り物が壊れるか、水につかって動かなくなったら、約4秒後に代わりが近くの道ばたへ届く（UE版は乾いた場所を選ぶ）。ウメがまだ座っていれば先に降ろし、その間に動くようになったら数え直す。`respawn:false` なら届かない。`driver` つきの車（敵）は届かず「倒した」になる。

## 手順の共通項目
| 項目 | 意味 |
|---|---|
| `helpTouch` | タッチ操作の端末で `help` の代わりに出す文 |
| `text help say` | 目的文 / 操作の助言 / 開始時の台詞（ゲームは止まらない） |
| `limit limitText` | 制限秒と失敗理由 |
| `if unless` | 任務フラグによる実行条件 |
| `id` | `goto` の飛び先 |
| `checkpoint:false` `at0` | 区切りにしない / 再開位置を指定 |
| `failOn[]` | `npcDown:tag` `vehicleDestroyed:tag` `wanted:n`。`vehicleDestroyed` は壊れたときだけで、水没では失敗にならない |
| `detect` | `{ents,r,fov,sec,fail?,say?,wanted?}`。視界で気配が溜まる。しゃがむと半分、変装で 0.75 倍。`fail` なしなら襲ってくる |
| `avoid[]` | `{位置,r,fail?|wanted?,say?}` 近づいてはいけない所 |

## 手順の種類
### 即時（1フレームで次へ。再開時に実行し直す）
| type | 項目 |
|---|---|
| `spawn` / `despawn` | `ents[]` / `tag` |
| `set` | `hour weather wanted music flag value rep hp behavior[{tag,do}]` |
| `give` / `take` | `weapon ammo item n yen toast` / `item n` |
| `timer` | `sec label reason` で手順をまたぐ時計。`stop:true` で止める |
| `place` | `at` へウメを移す（再開時は飛ばす） |

### 時間のかかる手順と完了条件
| type | 主な項目 | 完了 |
|---|---|---|
| `cutscene` | `lines place` | 会話が終わる |
| `learn` | `action:look|walk|phone max` | 見回す(約40度) / 4m歩く / キヨに電話する。やらなくても max 秒で次へ |
| `say` / `wait` | `lines` / `sec` | すぐ / 秒数 |
| `choice` | `title options[{label,sub,cost,flag,value,say,goto}] default` | 選ぶ。閉じたら default |
| `goto` | `at r onFoot vehicle` | r 以内 |
| `drive` | `vehicle at r stop cargo{n,name,unit,min,k,fail}` | その車で到着（at なしなら乗車で完了）。衝突の強さ/k だけ荷が落ち、min 未満で失敗 |
| `race` | `checkpoints[] laps r rivals[] countdown vehicle limit` | 順に全部通る。相手が先なら失敗 |
| `talk` | `ent|at who label lines` | 話しかけて会話が終わる |
| `deliver` | `targets[] item need fromVehicle hold` | 届け先を任意順で need 件 |
| `interact` | `points[] hold need order fx sfx`、点ごとに `breakEnt bi explode give crime lines` | 全点を操作 |
| `collect` | `items[] model give need r` | 触れて拾う |
| `steal` | `loot[{at,item,model}] need limit exit exitR` | need 円以上を持って exit へ。全部取れば need 未満でもよい |
| `chase` | `ent mode:down|near|toss n sec r lost lostSec` | 倒す・止める / 近くに sec 秒 / n 回投げ込む。lost m 以上が lostSec 秒で失敗 |
| `defeat` / `destroy` | `ent need aggro` | 全員気絶 / 全部壊す |
| `defend` | `ent goal goalR allow span` | 全車を止める。goal に allow 台を超えて入られたら失敗 |
| `survive` | `sec waves[{t,spawn}]` | 秒数を耐える |
| `escape` | `from dist wanted wantedClear to` | dist 以上離れ、手配が消える（to があればそこへ着く） |
| `hide` | `at r sec crouch` | 見られずに合計 sec 秒 |
| `escort` | `ent at r` | 連れて到着。相手が気絶で失敗。止まれば助手席に乗る |
| `bet` `horserace` | `horse stake rig ride need` | レース終了。ride は need 着以内 |
| `rhythm` | `song need` | need 点以上（1万点満点） |
| `gateball` | `rival level turns` | 相手より高得点 |
| `fish` `pull` `sell` | `need shop` | 釣る / 大根を抜く / need 円ぶん売る |

## 失敗・再開・中断
- 失敗（時間切れ、気絶、逮捕、条件違反）→ 約3秒後に「続きから / 最初から / やめる」。やめると受注印が戻る。
- 「続きから」は最後の区切りの位置・フラグ・手配に戻し、そこまでの即時手順だけ実行し直す。すでに倒し終えた相手は出し直さない。報酬の `give yen` は二重に払わない。
- 手順の実装が例外を出したら失敗扱いにして再開へ回す。未知の `type` は警告して飛ばす。
- 車に乗っていた手順からやり直すときは、その車を区切りの位置に出して乗った状態で始める。前の挑戦の車は片づける。
- `race` の秒読みは、指定の車に乗ってから始まる。
- 記録（セーブ）に入るのは済んだ任務・最高記録・フラグで、任務の途中経過は入らない。

## イベント
`mission:start mission:step mission:fail mission:pass event:start event:pass story:end` を `game.events` に流す。音・UI はこれだけを見る。
