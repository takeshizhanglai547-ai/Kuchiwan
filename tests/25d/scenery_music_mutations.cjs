'use strict';
const {spawnSync}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict');
const cases=[
 ['missing architecture','scenery_craft_cpu',{CRAFT_MUTATION:'missing'}],
 ['unpainted slope rectangle','scenery_craft_cpu',{INU25D_CPU_MUTATION:JSON.stringify({file:'99_terrain_routes.js',from:'G.stage.paintGround?G.stage.paintGround():trailTexture(current.lap)',to:'trailTexture(current.lap)'})}],
 ['missing sustained score','orchestra_cpu',{INU25D_AUDIO_MUTATION:JSON.stringify({from:'if(S.orchestra){',to:'if(false){'})}],
 ['recorded sustain loops disabled','orchestra_cpu',{INU25D_AUDIO_MUTATION:JSON.stringify({from:'s.loop=true;',to:'s.loop=false;'})}],
];
for(const [name,suite,mutation]of cases){const r=spawnSync(process.execPath,[path.join(__dirname,suite+'.cjs')],{encoding:'utf8',timeout:60000,env:{...process.env,...mutation}});assert(r.status===1&&r.stderr.includes('AssertionError')&&!r.stderr.includes('mutation target missing'),name+' survived: '+r.stderr.slice(-800));console.log('PASS detected '+name);}
