// Hand-authored weapon handling. One row per owner/weapon, including the
// starting weapons. Range is in native units (60 per world unit). Timings are
// ticks to first contact and from last active tick to idle, excluding hit-stop.
// The last three columns are shoulder arc, torso turn and wrist roll in degrees.
// A final speed selects a travelling shot instead of a contact hit.
(function(){'use strict';
const G=window.G,book=new Map(),rad=Math.PI/180;
function register(owner,data){
 for(const line of data.trim().split('\n')){
  const [id,title,path,...values]=line.trim().split(/\s+/);
  let [reach,start,end,arm,turn,wrist,speed]=values.map(Number);
  // Keep fast jabs responsive. A longer lever needs more time to reverse.
  if(id==='sansetsu'){reach=660;start=14;end=18;}
  else if(path!=='chain'){
    reach=Math.round(reach*(speed?1.12:reach<200?.94:reach<300?1.22:1.48));
    reach+=({kodachi:-7,caltrop:3,smokebomb:6,kunai:-4,meteorh:14,genghisBow:8}[id]||0);
    start+=Math.max(0,Math.round((start-4)*.55));
    end+=Math.max(0,Math.round((end-4)*.56));
  }
  book.set(owner+'/'+id,{owner,id,title,path,reach,start,end,arm:arm*rad,turn:turn*rad,wrist:wrist*rad,speed});
 }
}
register('inu',`
dagger すばやい斜め斬り cut 157 4 5 22 9 14
katana 右肩から袈裟斬り draw 248 7 8 39 23 26
rapier 軽い片手突き stab 277 3 5 9 12 -18
flamberge 炎を巻く振り上げ lift 292 10 11 -48 16 -32
chakram 輪を横投げ toss 425 6 9 18 -38 112 14
lance 腰だめの踏み込み槍 stab 397 12 14 13 32 -33
gsword 肩担ぎの一撃 chop 319 13 16 61 17 28
estoc 半身の長突き stab 335 8 10 17 40 -27
falchion 刃先を引っ掛ける hook 223 5 8 37 -14 48
sabre 返す刃の払い sweep 251 6 7 -17 45 33
claymore 両手の横一文字 sweep 343 15 17 24 58 39
khopesh 内巻きの引き斬り hook 231 8 9 -32 28 -59
gladius 盾元から短突き stab 189 3 3 14 6 -8
urumi しなる波打ち lash 469 11 15 42 44 75
zweihander 頭上から大断ち chop 377 18 21 76 29 36
dawnsword 夜明けの逆袈裟 lift 309 9 12 -51 -27 -24`);
register('shima',`
fists 踏み込み正拳 jab 128 2 4 9 14 -9
sansetsu 三節を開く大車輪 wheel 288 7 9 37 25 119
bostaff 両手の棒払い sweep 307 6 8 21 48 12
kali 左右交互の短打 jab 173 2 3 27 -20 32
meteorh 大きく回して放つ分銅 lash 446 14 17 64 42 83
ironfan 扇を開く裏拳 fan 202 5 6 -16 24 68
nunchaku2 脇下から振り抜く wheel 242 4 7 -39 19 147
tekko 肩を入れた鉄拳 jab 151 2 5 15 26 8
chui 双錘の打ち下ろし chop 198 10 13 50 9 41
hookswd 掛けて返す双剣 hook 227 6 10 31 -32 56
rope 投げ縄を巻き取る lash 487 12 18 20 51 128
guandao 低い姿勢から薙ぐ sweep 365 13 14 42 -61 18
emeici ひねりを加えた刺突 stab 162 4 3 6 -18 88
whipchain 足元から鎖を払う lash 421 10 16 -38 57 -44
dadao 踏み込む大鉈 chop 274 11 14 56 30 20
shaolin 棍を返して跳ね上げる lift 298 8 11 -46 31 -62`);
register('nuko',`
wand 杖先から光の粒 cast 563 5 5 18 7 23 10
orb 両手から星を放つ orb 627 7 7 -21 13 37 13
icerod つららで突き上げる lift 243 6 6 -33 12 -18
bell 手首で鈴を振る fan 196 5 9 14 -18 59
tarot 指先からカードを放つ toss 476 4 6 -22 27 81 12
broom ほうきで足払い sweep 284 7 10 27 52 19
grimoire 本を開き呪弾を放つ orb 523 12 13 -37 -23 24 9
flamerod 杖を振り下ろす火球 cast 549 9 9 47 21 31 12
thunderod 頭上から雷光を放つ cast 734 14 12 63 28 -24 24
crystal 水晶を押し出す orb 511 8 12 25 8 -34 11
voodoo 人形を揺らす呪い hook 229 11 8 -27 -37 41
censer 香炉を弧状に回す wheel 257 10 14 32 19 104
gravrod 重力の押しつぶし chop 279 15 16 51 -12 15
mirrorw 鏡面を返す光弾 fan 685 10 9 -12 23 95 21
bloomrod 花開く両手の詠唱 orb 504 13 10 -46 17 44 8
starbow 弦を引き星を射る bow 813 16 14 26 36 -11 23`);
register('guard8',`
ghammer 基本の鉄槌 chop 266 9 10 46 12 31
pillar 柱を背負って振り落とす chop 354 20 23 81 19 41
anchor 錨を低く引っ掛ける hook 372 15 21 46 55 70
jackdrill 身体を固定して掘る drill 232 4 8 17 9 156
bshield 盾の縁で押す brace 176 6 11 14 31 8
chainsaw 腰からせり上げる刃 drill 211 8 8 -36 23 -67
wreckball 頭上で鉄球を回す lash 438 19 25 68 57 134
ramplate 肩から壁ごと押す brace 217 10 12 28 37 -18
ironfist 重いストレート jab 192 6 5 21 35 17
pilebunker 杭を引き絞って貫く stab 256 12 16 -7 30 -13
flamethr 腰だめで火炎を掃く spray 331 7 11 17 28 6 11
gatling2 両足を開く回転射撃 burst 646 11 13 26 15 25 20
breaker 大地に打ち込む chop 247 16 19 71 -22 -11
magnetarm 磁力で引き戻す拳 hook 318 9 14 -22 18 28
turbine 風車の回転打ち wheel 290 12 11 33 38 177
junkarm 規格外の裏拳 sweep 302 14 16 -33 -49 52`);
register('watch',`
dagger 逆手のすれ違い斬り cut 143 3 4 -18 16 -26
whip 長い鞭のしなり lash 512 8 13 40 37 102
boomerang 回転させて投げ戻す toss 394 7 12 -28 49 137 12
yoyo 指先で引き戻す hook 322 3 7 -14 17 73
crossbow 膝を落とす狙い撃ち aim 759 10 10 19 18 -4 22
canesword 杖から居合い抜き draw 258 7 6 -26 41 32
kunai 逆手の早投げ toss 443 2 6 28 11 -43 19
smokebomb 足元へ煙玉を投げる toss 316 9 11 52 13 -57 9
net 網を両手で広げる fan 384 12 15 -37 52 21
caltrop 足元へまきびしを払う sweep 191 5 10 31 39 -16
grapple 鉤縄をまっすぐ放つ lash 492 11 17 15 24 -34
sickle 手首で鎌を返す hook 212 4 9 41 9 66
bombsatchel 肩越しの爆弾投げ toss 368 13 15 67 -26 34 10
fishhook 釣り針を振り戻す lash 457 10 15 -44 33 59
lockpick 鍵先の急所突き stab 149 4 4 10 -9 19
coinpurse 横殴りの袋打ち wheel 205 11 11 29 -51 74`);
register('wanden',`
inuboshi 鞘から抜く一文字 draw 289 5 7 27 37 -23
nodachi 頭上から野太刀を落とす chop 416 15 19 69 24 37
kodachi 逆手の小太刀 cut 175 2 7 -29 -19 -23
nagamaki 柄を回して薙ぐ sweep 369 11 12 31 54 42
muramasa 呪いの逆袈裟 lift 314 11 10 -54 29 -42
shirasaya 静止からの抜き付け draw 347 9 8 -21 43 31
tachi 足を開いて袈裟斬り cut 327 8 7 41 26 39
zanbatou2 肩から両断する剛剣 chop 455 21 24 83 33 43
jitte 十手で引っ掛け返す hook 204 3 8 -31 25 38
yari 半身から槍を突き出す stab 481 9 15 13 36 -24
naginata2 石突きから大旋回 wheel 388 13 13 41 52 152
kusarigama2 分銅を画面端まで投げて手繰る chain 0 16 22 46 34 79
wakizashi 脇から小さく抜く draw 183 2 8 -14 21 23
otachi 大太刀の大回転 sweep 498 19 23 37 -67 53
iaito 一拍置いて閃く抜刀 draw 306 12 6 14 61 -38
tessen2 鉄扇であおぎ上げる fan 216 5 11 -38 23 92`);
register('mack',`
fists 腰のホルスターから早撃ち shot 574 3 6 12 14 27 20
revolver 手首で跳ね上げる単発 shot 649 4 10 19 11 49 21
smg 肘を寄せた高速連射 burst 531 5 4 8 15 11 19
laserrifle 肩付けの直射 aim 851 8 14 21 20 -7 29
flamer 腰から火炎を左右へ spray 283 6 4 16 42 -9
railgun 溜めて放つ貫通砲 brace 1080 32 19 42 27 24 32
sniper 長い照準から一射 aim 1024 18 16 11 38 -15 35
autoshot 反動を吸収する散弾 brace 353 7 13 33 24 31 16
grenadel 砲口を上げる擲弾 shot 499 14 18 54 -11 26 13
minigun 銃身を回して掃射 burst 609 12 12 31 22 41 18
plasma 圧縮弾の重い反動 brace 726 15 18 37 -21 17 14
harpoon 銛を肩から突き出す stab 694 11 16 18 31 -20 20
nailgun 小刻みに釘を打つ burst 461 5 3 14 -17 22 24
acidgun 斜め下へ薬液の噴射 spray 379 6 12 27 -28 35 12
coilgun 腰をひねって電磁射出 aim 932 16 13 24 -35 14 31
shotcane 杖を返して隠し撃ち shot 585 8 6 -24 41 71 22`);
register('kuro',`
kuroSlayer 鉄塊を背中から振り下ろす chop 382 19 17 54 16 32
kuroFurnace 炉心を溜めて大地を割る chop 426 24 23 81 34 54
kuroDawn 暁をすくう斬り上げ lift 458 16 20 -59 46 -37`);
register('genghis',`
genghisBow 肩まで引く速射 bow 677 13 17 19 20 8 18
genghisEagle 頬まで引く鷹の速矢 bow 797 9 13 33 -25 17 25
genghisSky 胸を開く遠射 bow 979 19 21 44 41 -22 29`);
const shared=new Map();for(const w of book.values())if(!shared.has(w.id))shared.set(w.id,w);
function find(owner,id){return book.get(owner+'/'+id)||shared.get(id);}
G.handles={book,find};
})();
