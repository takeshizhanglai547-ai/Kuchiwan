// Seventh journey: familiar silhouettes, corrupted techniques, a tropical mystery.
(function(){'use strict';
const G=window.G,T=window.THREE,F=G.foes,H=F.h;
const ids=['inu','shima','nuko','guard8','watch','wanden','mack','kuro','621'];
const names=['ビターイッヌ','ビターシマダックス','ビターヌコ','ビターガードワン','ビターワッチ','ビターワンデン','ビターマック','ビター黒犬士','６２１'];
const accents=['#d99ae9','#f0a1a8','#ca9ff8','#e0b381','#c19cec','#f5a8cc','#f7b080','#d99eb9','#ff786c'];
const pose=['atk1','atk2','special','specialUp','ult'];
function build(hero,scale=1.7){
 if(hero==='621'&&G.coral621)return G.coral621.build(scale);
 const coral=hero==='621',rig=G.heroes.build(coral?'kuro':hero),update=rig.update.bind(rig),dispose=rig.dispose.bind(rig);
 const owned=[],materials=[],source=new T.Color(),cocoa=new T.Color('#5a342b'),cream=new T.Color('#e7d3c1'),red=new T.Color(coral?'#ff6863':'#dc9bad');
 const body=rig.root,root=new T.Group();body.scale.setScalar(scale);root.add(body);rig.root=root;
 rig.root.name=coral?'coral-hound-621':'bitter-'+hero;
 rig.root.traverse(o=>{
  if(!o.isMesh||o.userData.isOutline)return;
  const geo=o.geometry.clone(),colors=geo.getAttribute('color');owned.push(geo);o.geometry=geo;
  const eyes=[rig.n.eyes,rig.n.eyesSq,rig.n.eyesX,rig.n.eyesHappy].includes(o);
  if(colors)for(let i=0;i<colors.count;i++){
   source.setRGB(colors.getX(i),colors.getY(i),colors.getZ(i));
   const light=(source.r+source.g+source.b)/3;
   if(eyes)source.copy(light>.7?cream:red).multiplyScalar(light>.7?1:.55+light*.7);
   else if(coral&&o.parent===rig.n.wpn)source.copy(red).multiplyScalar(.65+light*.6);
   else if(coral&&light>.68)source.copy(cream).multiplyScalar(.76+light*.24);
   else source.copy(cocoa).multiplyScalar(.32+light*1.48);
   colors.setXYZ(i,source.r,source.g,source.b);
  }
  // Never tint a shared material: hero previews must keep their original colors.
  if(o.material!==rig.mat){const mat=o.material.clone();materials.push(mat);o.material=mat;}
 });
 rig.height*=scale;rig.radius*=scale;
 rig.n.eyes.geometry.computeBoundingBox();const eyeBox=rig.n.eyes.geometry.boundingBox;
 const browMat=new T.MeshStandardMaterial({color:'#291b20',roughness:.9});materials.push(browMat);
 for(const side of [-1,1]){
  const geo=new T.BoxGeometry(.026,.034,.123);owned.push(geo);
  const brow=new T.Mesh(geo,browMat);brow.position.set(eyeBox.max.x+.012,eyeBox.max.y+.011,side*Math.max(.09,eyeBox.max.z*.65));
  brow.rotation.x=side*.43;rig.n.eyeP.add(brow);
 }
 const halo=new T.Group();body.add(halo);
 const crystalGeo=new T.OctahedronGeometry(.12),crystalMat=new T.MeshStandardMaterial({color:coral?'#ff5f67':'#bd81cb',emissive:coral?'#ff3649':'#633b70',emissiveIntensity:.7,roughness:.32});
 owned.push(crystalGeo);materials.push(crystalMat);
 for(let i=0;i<(coral?7:3);i++){
  const gem=new T.Mesh(crystalGeo,crystalMat),a=i*Math.PI*2/(coral?7:3);
  gem.position.set(Math.cos(a)*.62,.78+Math.sin(a)*.35,Math.sin(a)*.57);gem.scale.set(.55,1.7,.65);halo.add(gem);
 }
 let clock=0;
 rig.update=(e,dt)=>{
  const action=e.atk?.def||e.pending?.def;
  const anim=e.dead?'ko':e.state==='hurt'||e.stun>0?'hurt':e.pending?'charge':action?(action.heroAnim||'atk1'):
   Math.hypot(e.vx||0,e.vz||0)>.01?'run':e.anim==='down'?'down':'idle';
  update({...e,anim,animLen:e.atk?Math.max(1,action.len):e.pending?.t||30,animT:e.atk?.t??e.animT,charge:e.pending?.t?1:0},dt);
  clock+=(dt||1/60);halo.rotation.y=clock*.65;
  halo.visible=!e.dead&&e.flashT<=0;
  G.roundMoves.marks(e);
 };
 rig.dispose=()=>{for(const geo of owned)geo.dispose();for(const mat of materials)mat.dispose();dispose();};
 return rig;
}
const card=(name,stance,windup,recover,...events)=>({name,pose:stance,windup,recover,events});
const zone=(at,anchor,x,z,r,zr,fx,dmg,y1=1.6,extra={})=>({at,kind:'zone',anchor,x,z,r,zr,fx,dmg,y1,...extra});
const hit=(at,x,z,r,zr,fx,dmg,y1,extra)=>zone(at,'boss',x,z,r,zr,fx,dmg,y1,extra);
const trap=(at,x,z,r,zr,fx,dmg,y1,extra)=>zone(at,'target',x,z,r,zr,fx,dmg,y1,extra);
const shot=(at,projectile,angles,speed,damage,extra={})=>({at,kind:'shot',projectile,angles,speed,damage,...extra,
 ...(typeof extra.boom==='number'?{boom:{r:extra.boom,zr:extra.boom*.7,dmg:Math.round(damage*.75),y1:1.8,power:2,fx:'flame',color:'#ebadbf'}}:{}),
 ...(projectile==='coral'?{homing:.018}:{})});
const rush=(at,frames,speed,reach,fx,damage,extra={})=>({at,kind:'dash',frames,speed,reach,fx,damage,...extra});
const blink=(at,offset)=>({at,kind:'blink',offset});
const decks={
 inu:[
  card('黒月・真空波','sweep',33,36,shot(10,'shadow',[-.12,0,.12],.27,17),hit(31,1.2,0,2.0,.7,'slash',23)),
  card('闇天昇斬','rush',35,39,rush(9,16,.22,1.25,'slash',22,{jump:.25}),hit(32,0,0,1.8,.85,'magic',21,2.5)),
  card('月蝕・疾走居合','rush',38,45,rush(11,22,.29,1.4,'slash',25),shot(39,'wave',[0],.32,19)),
  card('ダークわんわんフォース・次元断','spin',49,57,blink(7,2.3),hit(27,0,0,2.7,1.35,'slash',28),blink(42,-2.3),hit(60,1.1,0,2.5,.65,'slash',29)),
  card('黒月の帰り刃','cast',44,50,shot(12,'shadow',[-.2,0,.2],.28,18,{returnAt:20,pierce:2}),trap(48,0,0,2.1,.75,'magic',25))],
 shima:[
  card('黒掌・波動拳','cast',28,32,shot(9,'shadow',[0],.36,19),shot(22,'ball',[-.09,.09],.29,15)),
  card('闇烈昇龍脚','rush',32,37,rush(8,17,.20,1.05,'shock',22,{jump:.28}),hit(32,.7,0,1.4,.8,'slash',24,2.6)),
  card('黒旋風脚','spin',34,39,rush(9,24,.18,1.45,'slash',19,{sidestep:.055}),hit(40,0,0,2.1,1.25,'shock',24)),
  card('黒肉球・百裂封陣','sweep',45,51,...[10,18,26,34,42].map((t,i)=>hit(t,.9,i%2?.45:-.45,1.5,.65,'shock',12)),hit(58,1,0,2.2,1.1,'magic',28)),
  card('残像・三連崩拳','rush',40,48,blink(7,-2),rush(22,10,.26,1.1,'shock',22),blink(37,2),hit(54,1,0,1.8,.8,'shock',27))],
 nuko:[
  card('黒氷・三連魔弾','cast',33,37,shot(10,'ice',[-.14,0,.14],.25,16,{status:'slow'}),shot(29,'shadow',[0],.32,20)),
  card('宵闇の火柱','cast',39,44,...[-1.8,0,1.8].map((x,i)=>trap(19+i*12,x,0,.78,.9,'flame',22,2.8))),
  card('暗雲・サンダーボルト','cast',37,42,trap(18,0,0,.9,.7,'thunder',23,3),trap(36,1.7,.9,.9,.7,'thunder',23,3)),
  card('ダークフォース・巨大竜巻','spin',50,57,trap(20,0,-1.1,2.5,.5,'magic',19,3,{linger:22}),trap(47,0,1.1,2.5,.5,'magic',22,3,{linger:22}),shot(66,'wave',[-.18,0,.18],.26,19)),
  card('闇に降る星の夜','cast',47,53,...[-2,-1,0,1,2].map((x,i)=>trap(18+i*10,x,i%2?.8:-.8,.75,.6,'stars',21,3)))],
 guard8:[
  card('黒鉄ハンマー衝撃波','sweep',39,45,hit(19,1.3,0,2.1,.95,'shock',28),shot(32,'wave',[0],.23,19)),
  card('黒壁・重装タックル','rush',38,46,rush(10,24,.18,1.6,'dustRing',25,{armor:true,radius:1.0})),
  card('闇天昇ハンマー','rush',41,47,rush(9,14,.14,1.4,'shock',25,{jump:.24,armor:true}),hit(38,0,0,2.2,1.3,'shock',29)),
  card('メガトン・黒震葬','sweep',52,63,hit(22,0,0,3.2,1.55,'shock',32),...[-2,0,2].map((x,i)=>trap(45+i*13,x,0,1.0,1.0,'magic',25))),
  card('黒鉄三重城壁','cast',47,54,trap(20,-1.6,0,.65,1.7,'shock',25,2.5,{box:true}),trap(20,1.6,0,.65,1.7,'shock',25,2.5,{box:true}),rush(44,18,.21,1.5,'shock',29,{armor:true}))],
 watch:[
  card('黒札・トランプ投げ','cast',29,33,shot(8,'card',[-.24,-.12,0,.12,.24],.25,14)),
  card('宵煙・背後の一礼','rush',35,40,blink(8,2.3),hit(28,1.1,0,1.6,.65,'magic',23),shot(40,'card',[-.1,.1],.33,17)),
  card('黒床スライディング','rush',31,35,rush(8,24,.26,1.15,'slash',21,{sidestep:-.04})),
  card('夜盗・紙吹雪ロックンロール','spin',46,53,shot(10,'card',[-.3,-.2,-.1,0,.1,.2,.3],.28,17,{returnAt:18}),blink(37,-2.2),hit(56,0,0,2.6,1.3,'petals',27)),
  card('裏返るジョーカー','cast',43,49,shot(12,'card',[-.15,0,.15],.31,20,{opposite:true,returnAt:17}),trap(45,0,0,1.7,.8,'magic',26))],
 wanden:[
  card('黒霞・八重の刃','sweep',31,35,hit(12,1.3,-.7,2.6,.6,'slash',22),hit(29,1.3,.7,2.6,.6,'slash',23)),
  card('夜燕返し','rush',34,39,rush(9,13,.21,1.3,'slash',22,{jump:.27}),hit(34,-.7,0,2.1,.8,'slash',25,2.3)),
  card('影縮地・抜刀','rush',36,42,blink(7,-2.6),rush(26,13,.32,1.4,'slash',27)),
  card('秘剣・闇の免許皆伝','spin',48,58,blink(8,2.3),hit(25,1.4,0,2.7,.55,'slash',27),blink(38,-2.3),hit(56,1.4,0,2.7,.55,'slash',28),hit(73,0,0,2.1,1.3,'petals',26)),
  card('黒桜・帰り八重霞','cast',43,49,shot(10,'wave',[-.16,0,.16],.3,19,{returnAt:19,pierce:2}),hit(46,1.1,0,2.8,.7,'slash',27))],
 mack:[
  card('闇砲・バズーカ','cast',35,40,shot(12,'mechaGrenade',[0],.31,24,{boom:1.6,radius:.32}),shot(34,'bolt',[-.12,.12],.37,16)),
  card('黒星グレネード','cast',38,43,shot(10,'mechaGrenade',[-.16,0,.16],.20,19,{vy:.14,grav:-.01,boom:1.4})),
  card('地獄のドリルダッシュ','rush',34,40,rush(10,26,.25,1.2,'flame',23,{armor:true}),hit(44,1,0,1.9,.9,'shock',25)),
  card('黒花火・一斉砲撃','cast',49,58,...[10,26,42].map((t,i)=>shot(t,'mechaGrenade',i%2?[-.08,.08]:[-.17,0,.17],.24,20,{boom:1.6,vy:.08,grav:-.006})),trap(64,0,0,2.2,1.2,'flame',29)),
  card('闇の十字射線','cast',45,52,shot(12,'beam',[0],.44,25,{lane:-1}),shot(28,'beam',[0],.44,25,{lane:1,opposite:true}),trap(49,0,0,3.3,.3,'shock',27,2,{box:true}))],
 kuro:[
  card('黒鉄塊・断ち割り','sweep',40,46,hit(20,1.4,0,2.5,.8,'slash',30),trap(37,0,0,1.1,.9,'shock',24)),
  card('大剣軸・暗転倒立斬り','spin',39,45,hit(16,0,0,2.3,1.2,'slash',26,2.6),hit(38,1.5,0,2.2,.75,'slash',28)),
  card('黒牙・闇の突進斬り','rush',38,44,rush(12,27,.28,1.5,'slash',28,{armor:true}),hit(48,1,0,2.0,.9,'shock',27)),
  card('黒天・大剣乱舞','spin',51,61,blink(8,-2.4),rush(24,18,.30,1.5,'slash',27,{armor:true}),hit(49,0,0,2.8,1.3,'slash',31),hit(70,1.1,0,2.8,.65,'magic',30)),
  card('影縫い・壁砕きの剣圧','rush',47,54,trap(18,0,0,.9,.8,'magic',17,1.6,{status:'slow'}),rush(36,26,.29,1.7,'slash',29,{armor:true}),hit(67,1.5,0,2.3,1.1,'shock',33))],
 '621':[
  card('コーラル・ブレード','sweep',34,39,hit(14,1.7,-.7,2.8,.52,'slash',26,2),hit(32,1.3,.7,2.6,.52,'slash',27,2)),
  card('赤光・追尾ミサイル','cast',37,42,shot(10,'coral',[ -.16,0,.16],.27,19,{returnAt:22,pierce:1}),shot(31,'coral',[-.08,.08],.36,20)),
  card('アサルト・ブースト','rush',38,44,rush(9,25,.32,1.4,'flame',26,{jump:.20,armor:true}),hit(46,0,0,2.2,1.25,'shock',29)),
  card('コーラル解放・赤い海','cast',54,64,trap(22,0,-1.15,4,.32,'flame',27,2.4,{box:true,linger:16}),trap(47,0,1.15,4,.32,'flame',28,2.4,{box:true,linger:16}),shot(72,'coral',[-.24,-.12,0,.12,.24],.34,22)),
  card('ルビコンの残響・交差斬光','spin',49,60,blink(8,2.5),hit(27,1.2,0,3.0,.45,'slash',30,2.4),blink(42,-2.5),hit(61,1.2,0,3.0,.45,'slash',31,2.4),trap(78,0,0,1.65,1.1,'stars',32,3))]
};
const places=['貝がらの到着浜','潮風の稽古場','星砂と魔法の森','珊瑚岩の大門','月明かりの入り江','黒桜の吊り橋','沈んだ保安官の港','大剣岬の夜明け','赤い珊瑚の円環'];
const intros=[
 '機械の国で拾った貝がらが、南の島への航路を示した。歓迎の旗の下で、イッヌそっくりの茶色い影が剣を抜く。',
 '浜辺に残った黒い足跡は、潮風の稽古場へ続く。シマダックスの拳法を使う影が、闇の波動をためている。',
 '闇がほどけた拳士は、星砂の森を指さした。紫の帽子の向こうで、黒い魔法が島の星を閉じ込めている。',
 '森の星が戻り、珊瑚岩の門が見えてきた。重装のビターガードワンが、大きなハンマーで道をふさいでいる。',
 '開いた大門の向こうには、月光が揺れる入り江。盗まれた航海図を追うと、帽子の影から黒いカードが舞った。',
 '航海図には、吊り橋を渡る一本の道があった。黒桜の下、ビターワンデンが静かに抜刀の間合いを測る。',
 '橋を越え、半分海に沈んだ港に着いた。ビターマックの闇の砲撃が、島から出る船を狙っている。',
 '港の船は守られた。しかし岬には、誰より大きな剣を引きずる影がいる。黒犬士は、力だけでは守れないと知っていた。',
 '八つの闇が消え、珊瑚の円環が赤く灯る。そこで待つ謎のイヌ「６２１」は、島を閉ざすコーラルの力を一身に受けていた。'];
const endings=[
 'ビターイッヌの体から闇のチョコ色がほどけ、小さな子犬が笑った。次の入り江から、拳を打ち合わせる音が聞こえる。',
 '黒い拳がやさしい肉球に戻った。子犬の案内で、星砂が光る森へ足を踏み入れる。',
 '黒い竜巻がほどけ、森に星が降った。助かった子犬が、珊瑚岩の大門への道を照らしてくれた。',
 '重いハンマーが砂に静かに置かれた。大門が開き、月明かりの入り江へ海風が流れ込んだ。',
 '最後の黒いカードが白く戻り、航海図が手元に届いた。黒桜の吊り橋が、次の岬へつながっている。',
 '闇の刀が鞘に収まり、桜の色が戻った。橋の先の港には、まだ闇の砲声が響いていた。',
 '黒い砲口が静まり、船の灯りがともった。島の岬で、最後のビターが夜明けを待っている。',
 '大剣を包んだ闇が消え、子犬がそっと礼をした。八つの貝がらを合わせると、赤い円環への道が開いた。',
 '６２１の赤い光は、島を傷つける刃から道しるべに変わった。「ありがとう。今度は、みんなで帰ろう」。南の海に朝日が昇る。'];
ids.forEach((hero,index)=>{
 const shape='bitter'+hero,id='lap7Boss'+(index+1),deck=decks[hero],color=accents[index];
 G.roundMoves.register(shape,color,deck.slice(0,4),deck[4],hero==='nuko'?'fire':hero==='621'?'column':null);
 const moves=G.roundMoves.make(shape,id);moves.forEach((move,i)=>{move.heroAnim=pose[i];});
 F.define(id,{name:names[index],boss:true,elite:true,hp:hero==='621'?1280:880+index*42,spd:hero==='guard8'?.047:.064,
  height:hero==='guard8'?3.0:2.65,radius:hero==='guard8'?.86:.72,weight:2.7,poise:124,armor:hero==='guard8'?3:2,
  score:3100+index*100,xp:135,roundMoves:moves,bitterHero:hero,frenzyStyle:'bitter',frenzyColor:color,
  rescueLine:hero==='621'?'ありがとう。みんなで帰ろう。':'助かったワン！ いつものぼくに戻れた！',
  build:()=>build(hero,hero==='guard8'?1.6:1.85),
  init(e){e.onInterrupt=()=>G.roundMoves.marks(e,true);},onKOTick(e){G.roundMoves.marks(e,true);},
  ai(e){
   const target=H.target(e);if(!target){H.stop(e);return;}H.face(e,target);
   const rage=e._frenzyForm===(e.form||1),i=rage&&!e._bitterRaged?3:(e.roundMove||0)%(rage?5:3),move=moves[i];
   if(Math.abs(e.x-target.x)>move.reach||Math.abs(e.z-target.z)>move.lanes){H.walkTo(e,target.x-e.face*Math.min(2.2,move.reach*.65),target.z);return;}
   H.stop(e);if(e.cool<=0&&H.attack(e,move,rage?Math.round(move.windup*.84):move.windup)){
    e.roundMove=i+1;e._bitterRaged=rage;H.say(e,move.name+'！');
   }
  }});
 const theme=G.journeyScenery.theme(G.stage.THEMES.town,'island',index),[a,b,c,arena]=theme.marks;
 const troops=index%3===0?['islandShell','islandCoco','islandCoral']:index%3===1?['islandCoco','islandCoral','islandShell']:['islandCoral','islandShell','islandCoco'];
 G.stages.push({id:'lap7stage'+(index+1),no:G.stages.length+1,lap:7,chapter:index+1,region:'討伐編・ビターの島',journeyStyle:'island',
  name:places[index],kana:places[index],intro:intros[index],epilogue:endings[index],length:arena+16,theme,bgm:'stage'+(G.stages.length+1),
  waves:[{at:a,width:16,foes:[[troops[0],2],[troops[1],1]]},{at:b,width:17,foes:[[troops[2],2],[troops[0],1]],reward:'bone'},
   {at:c,width:18,foes:[[troops[1],2],[troops[2],1]],reward:'coin'}],boss:{type:id,at:arena,x:arena},props:[],
  hints:[{at:8,name:'チャム',text:index===8?'赤い光の線から離れて！ 大技のあとは反撃のチャンスにゃ。':'そっくりでも、闇に操られた別の子だにゃ。技の予告を見て助けよう！'}]});
});
for(const [id,name,hero,kind]of [['islandShell','貝がらガードわんこ','guard8','shell'],['islandCoco','ヤシの実拳士わんこ','shima','coco'],['islandCoral','赤珊瑚の魔法わんこ','nuko','coral']]){
 const action=kind==='coral'?card('珊瑚のしずく','cast',31,35,shot(10,'coral',[-.1,.1],.23,14)):
  kind==='coco'?card('ヤシの実・転がり拳','rush',30,34,rush(9,17,.19,1.1,'dustRing',17)):
  card('貝がらの盾押し','rush',35,39,rush(10,18,.14,1.2,'shock',18,{armor:true}));
 G.roundMoves.register(id,'#ebaa9c',[action,action,action,action],action);const move=G.roundMoves.make(id,id)[0];move.heroAnim=kind==='coral'?'special':'specialDash';
 F.define(id,{name,hp:kind==='shell'?91:74,spd:kind==='coco'?.063:.044,height:1.65,radius:.43,weight:1.5,armor:kind==='shell'?2:1,elite:kind==='shell',squad:kind==='coral'?'ranged':'assault',
  build:()=>build(hero,.97),onKOTick:e=>G.roundMoves.marks(e,true),init(e){e.onInterrupt=()=>G.roundMoves.marks(e,true);},
  ai(e){const target=H.target(e);if(!target){H.stop(e);return;}H.face(e,target);const reach=kind==='coral'?5:1.9;
   if(Math.abs(e.x-target.x)>reach||Math.abs(e.z-target.z)>.6){H.walkTo(e,target.x-e.face*reach*.7,target.z);return;}
   H.stop(e);if(e.cool<=0&&H.token(e))H.attack(e,move,move.windup);
  }});
}
G.bitterCampaign={ids,bosses:ids.map((_,i)=>'lap7Boss'+(i+1)),build,places};
})();
