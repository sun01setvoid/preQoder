import {readdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),args=new Set(process.argv.slice(2));
if([...args].some(v=>!['--unit','--browser'].includes(v))||args.size>1){console.error('用法：npm test / npm run test:unit / npm run test:browser');process.exit(2);}
const files=[];
for(const folder of ['galaxy-workbench-v4/tests','scripts'])for(const name of await readdir(resolve(root,folder))){
 if(!name.endsWith('.test.mjs'))continue;const browser=name==='browser.test.mjs';
 if(args.has('--unit')&&browser||args.has('--browser')&&!browser)continue;files.push(resolve(root,folder,name));
}
const child=spawn(process.execPath,['--test','--test-concurrency=1','--test-timeout='+(process.env.GALAXY_TEST_SOFTWARE_RENDERER==='1'?600000:300000),...files.sort()],{cwd:root,stdio:'inherit',env:process.env});
child.on('error',error=>{console.error(error.message);process.exitCode=1;});child.on('exit',code=>{process.exitCode=code??1;});
