import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,writeFile,rm,mkdir,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,relative} from 'node:path';
import {createWorkbenchServer} from './serve.mjs';
import {hashContent} from './content-digest.mjs';

test('本地入口正确提供模块、HEAD 和错误状态，并拦截越界与目录联接',async t=>{
 const temporary=await mkdtemp(join(tmpdir(),'preqoder-server-')),root=join(temporary,'app');
 await mkdir(root);await writeFile(join(root,'index.html'),'<h1>银河永恒</h1>');await writeFile(join(root,'module.mjs'),'export const ok=true;');await writeFile(join(temporary,'secret.txt'),'outside');
 t.after(async()=>{assert.ok(relative(resolve(tmpdir()),temporary).startsWith('preqoder-server-'));await rm(temporary,{recursive:true,force:true});});
 const server=await createWorkbenchServer({root});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const origin='http://127.0.0.1:'+server.address().port;
 let response=await fetch(origin+'/');assert.equal(response.status,200);assert.match(await response.text(),/银河永恒/);
 response=await fetch(origin+'/module.mjs',{method:'HEAD'});assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/javascript/);assert.equal(await response.text(),'');
 const version=hashContent(Buffer.from('export const ok=true;'),'module.mjs');
 assert.equal((await fetch(origin+'/module.mjs?v='+version,{method:'HEAD'})).headers.get('cache-control'),'public, max-age=31536000, immutable');
 assert.equal((await fetch(origin+'/module.mjs?v=000000000000')).headers.get('cache-control'),'no-cache');
 assert.equal((await fetch(origin+'/?v='+version)).headers.get('cache-control'),'no-cache');
 assert.equal((await fetch(origin+'/not-found.mjs?v='+version)).headers.get('cache-control'),'no-cache');
 assert.equal((await fetch(origin+'/',{method:'POST'})).status,405);
 assert.equal((await fetch(origin+'/not-found.mjs')).status,404);
 assert.ok([400,403,404].includes((await fetch(origin+'/%2e%2e%5csecret.txt')).status));
 await symlink(temporary,join(root,'outside'),process.platform==='win32'?'junction':'dir');
 assert.equal((await fetch(origin+'/outside/secret.txt')).status,403);
 assert.equal((await fetch(origin+'/outside/')).status,403);
});
