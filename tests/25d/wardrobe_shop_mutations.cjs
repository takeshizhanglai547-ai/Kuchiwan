'use strict';
const {spawnSync}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict');
const camp='85_camp_state.js',shop='85_wardrobe_shop.js',combat='54_command_moves.js';
for(const [name,file,from,to] of [
 ['armor has no combat effect',combat,'r.defMul=(base||1)*(100-percent)/100;','r.defMul=base;'],
 ['armor permanently changes native carry',combat,'finally{r.defMul=base;}','finally{}'],
 ['enemy projectile bypasses armor',combat,'withArmor(p,r,()=>ctx.ref.incomingProjectile(pr))','ctx.ref.incomingProjectile(pr)'],
 ['costume unexpectedly grants defense',camp,'return worn?armorSlots.reduce','return worn?.costume?35:worn?armorSlots.reduce'],
 ['outfit saved without wallet debit',camp,'next.coins=s.coins-cost;','next.coins=s.coins;'],
 ['overwriting P1 from the P2 dressing room',camp,"return (seat===1?1:0)+':'+p.type;","return '0:'+p.type;"],
 ['accepting wrong-slot saved IDs',camp,'owned.includes(id)&&stock.get(id)?.slot===slot','owned.includes(id)'],
 ['shopping preview silently purchases',shop,'s.tryOn=id;', 'G.wardrobe.purchase(p,id);s.tryOn=id;'],
 ['displayed comparison pretends there is no gain',shop,'future=defense-base+focus.defense','future=defense']
]){
 const result=spawnSync(process.execPath,[path.join(__dirname,'wardrobe_shop_cpu.cjs')],{encoding:'utf8',timeout:90000,
  env:{...process.env,INU25D_CPU_MUTATION:JSON.stringify({file,from,to})}});
 assert(result.status===1&&result.stderr.includes('AssertionError')&&!result.stderr.includes('mutation target missing'),
        name+' survived or failed before the intended assertions: '+result.stderr.slice(-600));
 console.log('PASS detected '+name);
}
