import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';
const here=path.dirname(fileURLToPath(import.meta.url)),base=path.resolve(process.argv[2]||'evidence/playthrough-audit-mutations'),url=process.argv[3]||'http://127.0.0.1:8773/champion-qa.html#test';
for(const [fault,expected]of [['hidden-body','invisible-living-foe'],['locked-gate','gate-clear-with-living-enemies'],['frozen-boss','boss-stopped-after-grab'],['tiny-speech','unreadable-boss-farewell']]){
 const out=path.join(base,fault),result=await new Promise((resolve,reject)=>{const child=spawn(process.execPath,[path.join(here,'public_playthrough.mjs'),'--last=0','--url='+url,'--out='+out,'--fault='+fault],{windowsHide:true,stdio:'ignore'});child.once('error',reject);child.once('exit',resolve);});
 const report=JSON.parse(fs.readFileSync(path.join(out,'report.json'),'utf8'));
 assert.equal(result,1,'fault must fail the playthrough');assert(report.error?.includes(expected),'fault failed before the intended runtime observation: '+report.error);assert(report.audit?.steps>0,'real play must begin before the assertion');console.log('PASS browser audit detected '+fault+' during actual play');
}
