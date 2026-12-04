'use strict';
// Mutate the VM inputs, never production files. Each removed behavior must fail
// a behavior assertion rather than syntax or module loading.
const {spawnSync}=require('node:child_process'),assert=require('node:assert/strict'),path=require('node:path');
const checks=[
 {name:'missing eighth journey',suite:'snail_campaign_cpu.cjs',file:'43_snail_campaign.js',from:'G.stages.push({',to:'if(false)G.stages.push({',failure:'46 !== 51'},
 {name:'reused chapter dialogue',suite:'snail_campaign_cpu.cjs',file:'99_storybook_revision.js',from:'h.start[i]=voice.start[i%3](s.name);',to:"h.start[i]='同じ出発のセリフ';",failure:'unique opening quotes'},
 {name:'metadata without visible form geometry',suite:'campaign_events_cpu.cjs',file:'98_campaign_presentation.js',from:'root.add(m);parts.push(m);',to:'parts.push(m);',failure:'changes actual rendered geometry'},
 {name:'missing transformation invulnerability',suite:'snail_campaign_cpu.cjs',file:'93_frenzy.js',from:'e.grabbedBy=0;e.intangible=true;',to:'e.grabbedBy=0;e.intangible=false;',failure:'AssertionError'}
];
for(const check of checks){const r=spawnSync(process.execPath,[path.join(__dirname,check.suite)],{encoding:'utf8',env:{...process.env,INU25D_CPU_MUTATION:JSON.stringify(check)}}),output=r.stdout+r.stderr;
 assert.notEqual(r.status,0,check.name+' must be detected');assert(output.includes(check.failure),check.name+' failed for an unrelated reason: '+output);assert(!output.includes('SyntaxError'),output);console.log('PASS mutation detected: '+check.name);}
