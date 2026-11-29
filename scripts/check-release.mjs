import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {hashContent} from './content-digest.mjs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),app=resolve(root,'galaxy-workbench-v4');
const digest=async path=>hashContent(await readFile(path),path);
const modules=(await readdir(app)).filter(n=>n.endsWith('.mjs'));
for(const page of ['index.html','artifact-lab.html','galaxy-lab.html']) {
 const html=await readFile(resolve(app,page),'utf8'),match=html.match(/<script type="importmap" data-release-modules>([\s\S]*?)<\/script>/);assert.ok(match,page+' import map');
 const {imports}=JSON.parse(match[1]);assert.equal(Object.keys(imports).length,modules.length,page);
 for(const name of modules)assert.equal(imports['./'+name],'./'+name+'?v='+await digest(resolve(app,name)),page+' '+name);
 for(const m of html.matchAll(/<link rel="stylesheet" href="\.\/([^"?]+)\?v=([a-f0-9]{12})"/g))assert.equal(m[2],await digest(resolve(app,m[1])),page+' '+m[1]);
}
const {artifactVersions}=await import('../galaxy-workbench-v4/artifact-versions.mjs');
for(const [name,version] of Object.entries(artifactVersions))assert.equal(version,await digest(resolve(app,'assets/artifacts',name+'.png')),name);
for(const file of ['README.md','package-lock.json','docs/usage.md','docs/THIRD_PARTY.md','galaxy-workbench-v4/vendor/three/LICENSE','galaxy-workbench-v4/vendor/pdfjs/LICENSE','galaxy-workbench-v4/vendor/mediabunny/LICENSE.txt','galaxy-workbench-v4/assets/fonts/OFL.txt'])await readFile(resolve(root,file));
const ocrVendor=resolve(app,'vendor/paddleocr');
const ocrSums=(await readFile(resolve(ocrVendor,'SHA256SUMS'),'utf8')).trim().split(/\r?\n/);
for(const line of ocrSums) {
 const entry=/^([0-9a-f]{64}) {2}([A-Za-z0-9_.-]+)$/.exec(line);
 assert.ok(entry,'OCR vendor checksum format');
 const [,expected,name]=entry;
 const actual=createHash('sha256').update(await readFile(resolve(ocrVendor,'0.4.2',name))).digest('hex');
 assert.equal(actual,expected,name);
}
for(const name of ['PADDLEOCR','ONNXRUNTIME','OPENCV-JS','JS-YAML','CLIPPER'])await readFile(resolve(ocrVendor,'LICENSE-'+name+'.txt'));
await readFile(resolve(ocrVendor,'ONNXRUNTIME-ThirdPartyNotices.txt'));
console.log(JSON.stringify({status:'passed',versionedModules:modules.length,icons:Object.keys(artifactVersions).length,entryPages:3}));
