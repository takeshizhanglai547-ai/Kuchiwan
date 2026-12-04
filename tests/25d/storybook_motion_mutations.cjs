'use strict';const {spawnSync}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict');
for(const [suite,key,value]of [['storybook_v3_cpu','STORYBOOK_MUTATION','same-frame'],['storybook_v3_cpu','STORYBOOK_MUTATION','wrong-meaning'],['enemy_choreography_cpu','CHOREOGRAPHY_MUTATION','no-arm']]){
 const r=spawnSync(process.execPath,[path.join(__dirname,suite+'.cjs')],{encoding:'utf8',env:{...process.env,[key]:value},timeout:60000,maxBuffer:1024*1024});assert.notEqual(r.status,0,value+' survived');assert.match(r.stderr,/AssertionError/,'must fail behavior, not startup: '+r.stderr);console.log('PASS detected '+value);
}
