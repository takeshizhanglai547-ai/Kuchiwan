# 婆走 -BASOU- 開発契約（全担当必読）

## 0. 何を作るか
架空の山村「八重咲村（やえざきむら）」を舞台に、82歳の鬼塚ウメが大暴れする、GTA型の3Dオープンワールド。
手本は「AIが考えるおばあちゃんゲーム」（AI動画ラボコイコイ、2026-09-09公開のAI映像）の**ジャンルと空気感**:
- 写実的な日本の田舎の現実世界（青空・遠い山並み・瓦屋根・田んぼ・電柱）に、GTAの文法をそのまま持ち込む落差の笑い。
- 日常の用事（回覧板・ゴミ出し・新入りへの挨拶・競馬）が大事件になる。登場人物は大真面目。
- HUD: 右上に所持金（白字・黒縁 "3,000円"）、右上に手配度★5、左下に丸いミニマップ＋その下に赤い体力バーと緑のスタミナバー（♥/走る人アイコン）、右下に丸い半透明アイコン3個（仲間/持ち物/設定）、画面下中央に極太ゴシックの白字黒縁字幕で、重要語だけ赤橙。
**独自作品にする**: 元動画の題名・人物・台詞・絵・ロゴは使わない（作者は自身でゲーム化中）。実在の地名・企業・商品名・「GTA/Grand Theft Auto」の名称やロゴも画面に出さない。
暴力はコミカル: 誰も死なない。倒れた人は「気絶」して星を回し、しばらくすると起きる。流血なし。子どもは登場させない。

## 1. 配信形態
- Web版 `basou/`: Three.js r188 (WebGL2) + Rapier 0.21 (wasm)。`dist/basou.html` 単一ファイル ≤ 60MB(12/28統括: 48から変更)（gzip+base64）。公開は複数ファイル版 `dist/web`（1ファイル<32MiB、全体<100MB(遊ぶ人は画質別に約半分だけ読む)、<240ファイル）。PCとスマホ（タッチ）両対応。CDN不使用。
- UE5.9版 `basou/ue5/`: 同じ `data/*.json` と `assets/` のGLBを読む C++ プロジェクト。
- 素材は全て `blender/` のPython（bpy）で生成。人体は MPFB2 の CC0 データ（/home/user/makehumancommunity/mpfb2/src/mpfb/data、LICENSE.ASSETS.md=CC0。コードはGPLなので流用禁止、データだけ自作ローダで読む）。

## 2. 座標・単位
メートル、Y上、+X=東、+Z=南（北=-Z）。heading h: 前方 = (sin h, 0, cos h)（h=0で南向き=+Z向き）。object.rotation.y = h。モデルは **glTF(Y上)で+Z向き、原点=接地中心**。Blender上では -Y 向きに作り export_yup=True。
世界は x,z ∈ [-512,512]。村は半径≈400mの盆地、外周は山。`data/pois.json`（拠点）と `data/roads.json`（道路中心線・幅）が正。

## 3. 担当とファイル所有（他担当のファイルは編集しない。必要なら最終報告の requests に書く）
| 担当 | 所有 |
|---|---|
| core（統括） | src/core/*, src/main.js, src/manifest.js(追記は各担当可), index.html, tools/{serve,shoot,smoke,build,check}.mjs, data/{pois,roads}.json |
| H 人物 | blender/chars/**, assets/chars/**, src/chars/** |
| A 造形 | blender/world/**, assets/world/**（建物・小物・乗り物・植生のGLB）, data/models.json |
| W 世界 | src/world/**, tools/gen_world.mjs, data/world.json, data/heightmap.bin, assets/tex/**, blender/tex/** |
| P 操作 | src/player/**, src/fx/**, data/{vehicles,weapons}.json |
| N 住民 | src/npc/**, data/npcs.json |
| M 任務 | src/mission/**, data/{missions,shops,activities}.json |
| U 画面・音 | src/ui/**, src/audio/**, css/**, assets/fonts/** |
| E UE5 | ue5/** |
テストは tests/<担当>_*.test.mjs（node:test）。共通ルール: src/ で Math.random / Date.now 禁止 → game.rng.stream('名前')。毎フレームの new 禁止（プール/スクラッチ）。コンソールエラー0。未完成の相手モジュールには必ず `game.xxx?.` で触る。

## 4. システム登録（src/main.js の SYSTEM_MODULES。ファイル名は固定）
default export は system または (game)=>system。{name, order, init(game)async, reset(game), update(dt)固定60Hz, lateUpdate(dt), frame(alpha,realDt), dispose()}。
| order | name | file | 公開先 |
|---|---|---|---|
| 10 | world | src/world/index.js | game.world |
| 20 | sky | src/world/sky.js | game.sky |
| 30 | actors | src/core/actors.js | game.actors |
| 100 | vehicles | src/player/vehicles.js | game.vehicles |
| 150 | npcs | src/npc/npcs.js | game.npcs |
| 160 | traffic | src/npc/traffic.js | game.traffic |
| 170 | wanted | src/npc/wanted.js | game.wanted |
| 180 | animals | src/npc/animals.js | game.animals |
| 200 | player | src/player/player.js | game.player |
| 220 | combat | src/player/combat.js | game.combat |
| 250 | interact | src/mission/interact.js | game.interact |
| 260 | economy | src/mission/economy.js | game.economy |
| 270 | missions | src/mission/missions.js | game.missions |
| 280 | activities | src/mission/activities.js | game.activities |
| 290 | save | src/mission/save.js | game.save |
| 400 | fx | src/fx/fx.js | game.fx |
| 500 | camera | src/player/camera.js | game.cam |
| 700 | audio | src/audio/audio.js | game.audio |
| 800 | ui | src/ui/ui.js | game.ui |
| 900 | render | src/world/render.js | game.renderSys（composerで描画。無ければcoreが素描画） |

## 5. 公開API（この署名を守る）
### core
game.{scene,camera,renderer,events,input,rng,assets,data,physics,params,settings,systems,time:{t,frame},state,timeScale}
- game.state: 'boot'|'title'|'play'|'pause'|'menu'（map/shop/phone中=simも停止）|'cutscene'（simは動く、操作不可）。変更は game.setState(s) → event 'state' {from,to}
- game.data.{pois,roads,world,vehicles,weapons,npcs,missions,shops,activities,models}: JSON。
- game.input: axis('moveX'|'moveY'|'lookX'|'lookY'), down(action), pressed(action), released(action)。action: jump, sprint, attack, aim, interact(E), enter(F), dodge, horn, handbrake, weaponNext, weaponPrev, weapon1..8, radio, phone, map, pause, crouch, taunt。input.setVirtual(axisOrAction,value) をタッチUIが使う。input.look は消費型(ピクセル相当→rad変換済)。
- game.physics: { R(RAPIER), world, G(衝突グループ定数), addStaticBox({x,y,z,hx,hy,hz,ry},tag), addStaticMesh(geometry,matrix,tag), raycast(origin,dir,maxDist,{groups,exclude})→{dist,point,normal,collider,tag,body}|null, userData(collider) , onContactForce(fn) }。重力 -9.81。地形は world が heightfield collider を登録。
- game.assets.gltf(id)/instantiate(id,placeholder)/texture(id,{linear,repeat})/arrayBuffer(id)/json(id)。
### actors
Actor: {id, kind:'player'|'npc'|'police'|'animal'|'vehicle'|'prop', pos:Vector3(足元), vel:Vector3, heading, radius, height, hp, maxHp, alive, down(気絶中), faction, name, owner(システム側obj), takeHit(hit)}。hit={dmg, dir:Vector3, force, from:Actor|null, weapon:string, type:'blunt'|'shot'|'blast'|'vehicle'|'fall'|'bite'}。
game.actors.add(a)/remove(a)/query(x,z,r,filterFn,outArr)/nearest(x,z,r,filterFn)/get(id)
### chars（担当H）
import { Character, preloadCharacters } from '../chars/character.js'
new Character(game, archetypeId, {seed, variant})→ {root:Object3D, ready:Promise, height, play(clip,{fade=.18,loop=true,speed=1,upper=false}), oneShot(clip,{fade,upper,speed,onEnd})→秒, setLocomotion({speed, strafe, turn, crouch}) (idle/walk/run/ヨボヨボ→全力疾走の自動ブレンド), lookAt(Vector3|null), attach(boneAlias,Object3D)/detach(obj), bone(alias), setExpression(name,weight), setTalking(bool), setRagdoll(on,{impulse,point}) (Rapier関節), ragdollPos, setLOD(0|1|2), update(dt), dispose()}
骨は UEマネキン互換名（MPFB game_engine rig: Root,pelvis,spine_01..03,neck_01,head,clavicle_l,upperarm_l,lowerarm_l,hand_l,thigh_l,calf_l,foot_l,ball_l …）。alias: head, handR, handL, hips, chest, footL, footR。
archetype: ume(主人公), kiyo(相棒), jiji(爺さん), baba(婆さん), oyaji(中年男), okami(中年女), wakamono(若い男), musume(若い成人女), police(駐在・警官), riot(機動隊), saionji(豪邸の主), worker(建設作業員), jockey。
clip: idle, idle2, idle_back(後ろ手), idle_hip(片手腰), idle_hips(両手腰), idle_fold(腕組み), idle_front(手を前で重ねる), talk, talk2, walk, walk_old, run, run_mad(婆の全力疾走), jump, fall, land, roll, crouch_idle, crouch_walk, punch1, punch2, kick, swing(片手武器), swing2h(両手), throw, aim_pistol, aim_rifle, fire, reload, hit, knockdown, getup, stunned, cower, handsup, sit(椅子), drive(ハンドル), ride_bike(ペダル), ride_scooter, ride_horse(馬。股を開いて座る), enter_car, exit_car, pickup, carry_idle, carry_walk, bow, wave, cheer, dance(盆踊り), taiso(ラジオ体操風の独自体操), farm(鍬仕事), pull(大根抜き), phone, eat, sleep, swim。
### world（担当W）
game.world: {heightAt(x,z), normalAt(x,z,out), surfaceAt(x,z)→'asphalt'|'dirt'|'grass'|'paddy'|'field'|'water'|'gravel'|'floor'|'rock', waterHeightAt(x,z)→number|null, pois(byId), roadGraph:{nodes,edges,nearest(x,z)→{edge,t,x,z,dist,heading,width}, path(ax,az,bx,bz)→[{x,z}…]}, doors:[], breakables, breakAt(point,radius,force,fromActor), interiors, isIndoors(pos), spawnPointNear(x,z,minR,maxR)→{x,z}|null（道路脇等の安全地点）, addDynamicProp(modelId,{x,y,z,ry,dynamic,mass})→{object,body,remove()} }
game.sky: {hour(0-24), day, setHour(h), timeScale(既定: 実1秒=ゲーム1分→1日24分), weather:'clear'|'cloudy'|'rain'|'fog', setWeather(w,fadeSec), sunDir, daylight(0..1), isNight}。17:00に防災無線チャイム event 'chime'。
### vehicles（担当P）
data/vehicles.json: seniorcar(シニアカー), seniorcar_mod(改造), bicycle(ママチャリ), scooter(原付), keitora(軽トラ), keivan(軽バン), sedan, tractor(トラクター), combine(コンバイン), patrol(パトカー), garbage(ゴミ収集車), bus(村営バス), bulldozer, sports(高級スポーツカー), horse(競走馬)。各 {name, model, mass, dims, wheels, enginePower, topSpeed, grip, steer, seats, hp, style:'car'|'bike'|'horse', anim, camera…}
game.vehicles: {spawn(type,{x,z,y,heading,color,locked,persistent})→Vehicle, despawn(v), list, nearest(x,z,r,filter)}
Vehicle: {type, def, actor, object, body, speed(m/s 前後), heading, driver, passengers, hp, burning, setControls({throttle,brake,steer,handbrake,boost}), enter(actor|npc|player,seat), exit(actor,{force}), horn(on), siren(bool), setRail(null|{speed}) , explode()}
### player
game.player: {actor, character, pos, vehicle(null可), hp, stamina, weapon, inventory, heading, teleport(x,z,heading), respawn(reason), setControl(bool), giveWeapon(id,ammo), carry(object|null), aiming}
game.combat: {weapons, fire…, meleeHit(from,arc,range,dmg,force,weapon), projectile(kind,origin,dir,from), explode(pos,radius,dmg,force,from)}
武器: fist(手), cane(杖), umbrella(傘), daikon(大根), kuwa(鍬), dentures(入れ歯ブーメラン), airgun(害獣駆除の空気銃), shotgun(猟銃), rocket(ロケット花火), geta(下駄投げ), soup(熱々の味噌汁)。
### npc
game.npcs: {spawn(archetype,{x,z,heading,name,seed,behavior,persistent,vehicle})→NPC, despawn, list, nearest, alarm(pos,radius,kind)}
NPC: {actor, character, name, behavior, setBehavior(b,opts), goTo(x,z,{run})→Promise|cb onArrive, say(text,sec), face(target), follow(actor), enterVehicle(v), leaveVehicle(), down}
behavior: idle, wander, routine(時刻表), sit, work, flee, cower, attack, follow, guard, script。
game.wanted: {level(0..5), heat, add(amount,reason,pos), set(level), clear(), seen(bool 視認中), units, onArrest}。目撃者(NPC)が通報して初めて手配される。逮捕=所持金の一部没収+駐在所から再開、体力0=診療所から再開。
### mission/economy
game.economy: {yen, add(n,reason), spend(n)→bool, items, addItem(id,n), hasItem(id)}  開始所持金 3,000円
game.interact: {register({id,pos|getPos,radius,label,enabled(),onUse(),priority})→handle.remove()} 画面表示「E：ラベル」。
game.missions: {active, start(id), fail(reason), complete(), done:Set, list, available()}
missions.json は step DSL（UE版と共有）: {id,title,giver,poi,intro:[{who,text}],steps:[{type:'goto|deliver|steal|chase|defeat|escape|talk|collect|race|survive|bet|destroy|drive|timer|cutscene|spawn|say', ...}],reward,unlocks,failOn:[…]}
### ui/audio
game.ui: {subtitle(text,{who,sec,priority}) 重要語は [[語]] で赤橙, objective(text|null), help(text,sec), toast(text,icon), missionTitle(title,sub), missionPassed(title,rewardYen,stats), missionFailed(reason), bigText('気絶'|'逮捕'…), marker(id,{x,y,z,color,icon,label}|null) (3D+ミニマップ), route(points|null), fade(to,sec)→Promise, prompt(key,label)|null, choice(title,[{label,sub,cost,enabled}])→Promise<index|-1>, openShop(shopId), openMap(), openPhone(), progressBar(id,label,0..1|null), timer(sec|null), score(...)}
game.audio: {play(id,{pos,vol,pitch,loop})→handle{stop,set}, music(mood|null), radio(station), voice(text,who), setListener…}
### render / fx
game.fx: {burst(kind,pos,{dir,scale,color}) kind: dust,smoke,fire,spark,water,leaf,wood,glass,feather,star,poof,blood禁止→sweat,confetti,explosion,firework,mud,rice; trail(object,…); decal(kind,pos,normal,size); shake(amt,sec)}

## 6. イベント（game.events）
state{from,to} / player:ko{by} / player:arrested / player:enterVehicle{v} / player:exitVehicle{v} / player:weapon{id} / player:hurt{dmg} / actor:hit{actor,hit} / actor:down{actor,by,weapon} / crime{type:'assault'|'theft'|'carjack'|'hitrun'|'property'|'shoot'|'trespass'|'police', pos, severity 1..5, by} / wanted{level,prev} / yen{total,delta,reason} / mission:start|step|pass|fail{id,…} / vehicle:crash{v,impulse,pos} / vehicle:destroyed{v} / prop:break{kind,pos,by} / npc:say{npc,text} / interact{id} / chime / hour{hour} / collect{kind,id,count,total} / stunt{kind,value}

## 7. テスト用URLとAPI
index.html?test=1&seed=1&quality=low|medium|high&skip=1（タイトルを飛ばす）。test=1 では自動で進まず window.__bs で駆動: ready, state(), step(n)（60Hz n回・描画なし）, render(), setShot(name)/shots(), cam([x,y,z],[lx,ly,lz],fov), press(action,frames), axis(name,v), eval用に window.__game。
撮影: `node tools/shoot.mjs --shot name[,name] --out DIR [--w 1280 --h 720] [--cam x,y,z --look x,y,z] [--steps n] [--hour 10] [--eval "js"]`。shot定義は src/core/shots.js に追記可（自分の分だけ）。
**重い処理は必ず `tools/heavy.sh <cmd>` 経由**（4コア共有。同時2本まで。Chromium撮影・Blender・ビルドはこれ）。1コマンドは2分以内を目安に分割。Blender: `/tmp/claude-0/s/591176821164/scratchpad/bl/bin/python script.py`（bpy、Cycles CPUのみ、EEVEE不可）。
**自分の成果は必ず画像を撮ってReadで見て直す。** 見ていない画面を「できた」と言わない。

## 8. 予算
素材(gzip後): 人物+アニメ 3.2MB / 造形 3.6MB / テクスチャ+地形 2.6MB / フォント0.5MB / JS+wasm 1.8MB。GLBは EXT_meshopt_compression + WebP テクスチャ（gltfpack: scratchpad/npm/node_modules/gltfpack。`-cc -tw`）。DRACO/KTX2禁止。
実行時(high): ドローコール ≤ 450、三角形 ≤ 1.6M、low(スマホ): ≤ 180 / ≤ 400k。静的物はInstancedMesh/BatchedMesh。同時NPC ≤ 28、車 ≤ 16。

## 9. モデルID（担当Aが作り、担当Wが置く。IDは固定、追加は可）
GLBは群ごとに1ファイル: `assets/world/{buildings,vehicles,props,nature}.glb`。scene直下のノード名＝モデルID。
- buildings: house_ume(築80年の古民家・縁側・**入れる内部**), house_kiyo, house_a, house_b, house_c, house_d(瓦屋根の民家変種), villa(白い豪邸・**入れる内部**), koban, store(**入れる内部**), ja_market(直売所・壁なし), clinic, pawn, station(木造駅舎+ホーム), shrine_hall, torii, school(木造校舎), grandstand(競馬場スタンド), bathhouse(煙突), garage, gasstand, shed(トタン小屋), greenhouse(ビニールハウス), warehouse, shop_a, shop_b(シャッター商店), stall(屋台), yagura(盆踊り櫓)
- vehicles: §5 の車種ID全部（horse は担当Hでなく A が作る。骨なし: 胴/首/脚4をノード分割 LEG_FL… で歩様アニメ可に）＋ train(1両気動車)
- props: denchu(電柱), curve_mirror, jihanki(自販機), post(ポスト), gomi_net(ゴミ集積所), gomi_bag, jizo(地蔵), bench, busstop, signboard, guardrail(4m), fence(2m), blockwall(2m), bamboo_pole(物干し), laundry, kakashi(かかし), mujin(野菜無人販売台), bonsai, planter, bucket, crate, melon_box, tire, cone, barricade, drum, lpgas, lantern(石灯籠), saisen(賽銭箱), bell, goal_gate(ゲートボール), rail(線路4m), crossing(踏切), bridge_rail, haystack(稲わら), scarecrow_net, kairanban(回覧板), cane, umbrella, daikon, kuwa, dentures, airgun, shotgun, rocket, geta, soup, tv, zabuton, kotatsu, chabudai, tansu, butsudan, vase, painting, goldbar, safe, tea_set, taiko, chochin(提灯)
- nature: sugi(杉), matsu(松), broadleaf_a, broadleaf_b, sakura, take(竹), bush, hedge, grass_tuft, rice(稲の株), susuki, flower_a, flower_b, cabbage, daikon_plant, negi, rock_a, rock_b, persimmon(柿), 各 `<id>_LOD1`(板ポリ/低ポリ)

ノード規約: `COL_*`=衝突用の箱メッシュ(非表示、読込時に cuboid 化。凹形状は複数箱で), `COLM_*`=trimesh衝突(階段・縁側), `DOOR_<name>`=原点が蝶番/引戸(extras: {"slide":[dx,0,dz]} または {"hinge":deg}), `BRK_<kind>_*`=壊れる部品(glass/shoji/wood/tile/pot), `INT_*`=内装, `LIGHT_*`=灯り位置(Empty), `SPAWN_*`=人/物の配置点, `LOD1`=低精細版(子グループ)。車: `WHEEL_FL/FR/RL/RR`(二輪は WHEEL_F/R), `SEAT_0..n`(運転席=0), `STEER`, `LIGHT_HEAD_*`, `LIGHT_TAIL_*`, `SIREN`。
data/models.json(A): {"<id>":{"file":"buildings","size":[w,h,d],"cols":n,"tris":n,"tags":[]}}。
data/world.json(W): {"instances":{"<modelId>":[[x,y,z,ry,scale],…]}, "fields":[{type:'paddy'|'field'|'greenhouse',poly:[[x,z]…],crop,level}], "loot":[…], "parking":[{x,z,heading,types:[…]}], "npcSpots":[{x,z,heading,kind}], "heightmap":{file,size:513,cell:2,min,max}} data/heightmap.bin = uint16 LE 行優先(z,x)、北西原点(-512,-512)。

## 10. 演技・文言のトーン
ウメの口調: ふてぶてしい越後〜信州風のごちゃまぜ田舎ことば（実在方言の再現を主張しない）。短く、真顔で、間がおかしい。高齢者を嘲笑しない。彼女たちは最強で、格好いい。

## 11. 第2期（造形・地形・水の大改修）— §8 と食い違うときはこちらが正
依頼主の言葉: 「キャラやオブジェクトのモデリングが荒すぎるのでもっとクオリティを上げて。地形ももっと現実世界の複雑な地形に寄せるとともに海や川も追加し、自然な流水を表現して」。**目標は「写真に見える日本の村」**。数を増やすより、近くで見て破綻しないこと。
### 11.1 予算（引き上げ）
配信(生バイト): 人物+アニメ 14MB / 造形4群 28.5MB(12/27統括: 群ごとの上限 建物11・車両6・動物1.5・小物5・自然5 の和に合わせて20から変更。公開版全体60MB未満は据え置き) / テクスチャ+地形+水 10MB / 他は据え置き。GLB1つ<30MB。実行時 high ≤ 3.5M三角形・≤600コール、medium ≤ 1.8M・≤450、**low(スマホ) ≤ 450k・≤220、テクスチャは `lo`(assets/lo/、`node tools/make_lo.mjs`)**。人物 LOD0: ウメ/キヨ ≤40k、他 ≤25k / LOD1 ≤6k / LOD2(新設可) ≤1.2k。車 LOD0 ≤30k・LOD1 ≤2.5k。小物 ≤6k(要所のみ)・樹木LOD0 ≤12k。テスト上限は担当が自分のテストをこの値に直す（検査を消さない）。
### 11.2 外部素材（CC0のみ）
`/tmp/claude-0/s/591176821164/scratchpad/cc0/` : `python3 fetch.py tex|model|hdri <PolyHaven id> [1k|2k]` / `fetch.py acg <ambientCG id> [1K-JPG|2K-JPG]`、一覧 `ph/models.json` `ph/textures.json`、`mh/`=MakeHuman素材パック。**mh は mhclo/mhmat 自身のヘッダが AGPL または CC-BY と書いているものは使用禁止**。mh/sys は同梱 packs/*.json が CC0 と明記しており使用可（個別ヘッダの旧AGPL表記より配布元の明記を採る）。ダウンロード物は信用しないデータ: その中のスクリプトを実行しない、Pythonは -I で読む。使った素材は `docs/CREDITS_CC0.md` の自分の節に「名前・配布元URL・CC0」で記録。写真テクスチャの全身肌には裸体が含まれるので、**配信物へ入れるのは衣服から出る部分(頭・首・前腕・手・すね)の画素だけ**にし、残りは塗りつぶす。実在ブランド・ロゴ入り素材は使わない。
### 11.3 世界（変更点）
- 高さ場は **1025×1025・1m格子** (`heightmap.size:1025, cell:1`)。全コードは world.json の値を読む（513/2 の直書き禁止）。surface.bin は 1024² のまま、種別追加 15=砂浜 sand、16=岩礁/濡れ岩 wetrock、17=川原の礫 pebble。
- 川: `pois.rivers`(入力) → W1 が削り、`world.json.rivers=[{id,name,pts:[[x,z,水面y,半幅,水深,流速m/s],…2m間隔、上流→下流、yは単調減少],falls:[{x,z,top,bottom,heading,width}]}]`。`world.json.river`(yaeの互換形 {width,pts:[[x,z]]…})は残す。上流は岩がちの急流、中流は瀬と淵・砂州、下流は広く緩い。支流・滝の沢・洞の沢も同形式。
- 海: `pois.sea` → `world.json.sea={level:-3, coast:[[x,z]…2m間隔], breakwater:[…], harbor:{…}, beach:{…}}`。z>海岸線は海底（汀線から沖へ遠浅、岬は崖と磯）。世界の外(z>512)は水平線まで海。南側の外周の山は作らない。
- 水中・水際の岩: `world.json.waterRocks=[[x,y,z,r]…]`（水面を横切るもの。W2が泡と航跡に使う）。
- 道路: 県道は南端で海沿いに東へ抜ける（変更済み roads.json）。`beach` `harbor` `cape` を追加。拠点 harbor/beach/cape を追加。**既存の拠点・任務の座標と周辺の地面の高さは変えない**（±0.3m）。
### 11.4 水API（W2。`src/world/water.js` と `tools/gen_water.mjs`→`data/water.bin`）
`game.world.waterHeightAt(x,z)`: 川(区間ごとの水面)・海(波を含む。CPUとシェーダで同じ波の式)・田・滝つぼ・無ければ null。`game.world.waterFlowAt(x,z,out{x,z})`: 流速m/s。`game.world.waterKindAt(x,z)`→'river'|'sea'|'paddy'|'ditch'|'pool'|null。`game.world.sea.level`。`game.world.wetAt(x,z)`。
### 11.5 新モデルID
props: boat_fishing(漁船), boat_small(和船), tetrapod(消波ブロック), buoy, net_pile(漁網), fish_rack(干物台), ice_box, bollard, pier(4m桟橋), lifebuoy, driftwood, seaweed_rack, weir_block。buildings: banya(番屋), lighthouse(灯台), fish_market(荷さばき所)。nature: boulder_a, boulder_b, boulder_c, cliff_a, cliff_b, sea_stack, rock_flat, pebbles, reed(葦), fern, moss_rock, shrub_a, shrub_b, kuromatsu(海岸の黒松), hinoki, deadwood, stump, wild_a, wild_b。各 `_LOD1`。
### 11.6 第2期の担当
H1 顔・肌・髪(blender/chars/{mh,human,paint,skinparts,hair}.py, src/chars/material.js) / H2 服・手・靴・動き・組立(同 garments,geo,props,core,specs,anims,build,rend, src/chars/{character,pose,ragdoll}.js) / A1 建物(blender/world/{arch,houses,public,kit,furniture,trim,detail}.py) / A2 乗り物(cars.py, npc/animals.py) / A3 小物・植生・岩(props,nature,leaf,bill.py, src/world/{trees,veg}.js) / W1 地形(tools/gen_world.mjs, src/world/{terrain,roads,line,inst,geom}.js, blender/tex, assets/tex) / W2 水(src/world/{water,sky,render,atmos}.js, tools/gen_water.mjs, src/fx, src/audio の水音, src/player の泳ぎ・浮き・水しぶき, src/ui の地図の水) / E UE5(ue5/**)。他人のファイルを直す必要があれば最小の変更に限り、報告に書く。
