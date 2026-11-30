import {createServer} from 'node:http';
import {readFile,realpath,stat} from 'node:fs/promises';
import {dirname,extname,isAbsolute,relative,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {createLinkPreviewHandler} from './link-api.mjs';
import {hashContent} from './content-digest.mjs';
const project=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.ico':'image/x-icon','.ttf':'font/ttf','.woff':'font/woff','.woff2':'font/woff2','.json':'application/json','.wasm':'application/wasm','.gz':'application/gzip','.tar':'application/x-tar','.bcmap':'application/octet-stream','.pfb':'application/octet-stream','.pdf':'application/pdf','.txt':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8','.webm':'video/webm','.srt':'text/plain; charset=utf-8','.vtt':'text/vtt; charset=utf-8'};
function outside(base,target){const path=relative(base,target);return path==='..'||path.startsWith('..'+sep)||isAbsolute(path);}
export async function createWorkbenchServer({root=resolve(project,'galaxy-workbench-v4'),readLink,publicOrigin,linkEnabled=true}={}) {
 const base=await realpath(root);
 const previewLink=linkEnabled?createLinkPreviewHandler(readLink,{publicOrigin}):null;
 return createServer(async(req,res)=>{
   res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
   let url;
   try{url=new URL(req.url,'http://127.0.0.1');}catch{res.writeHead(400).end();return;}
   res.setHeader('Cache-Control','no-cache');
   if (url.pathname === '/api/link-preview') {
     if (previewLink) await previewLink(req,res);
     else res.writeHead(404).end();
     return;
   }
   if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{'Allow':'GET, HEAD'}).end();return;}
   let path;
   try{path=decodeURIComponent(url.pathname);}catch{res.writeHead(400).end();return;}
   if(path.includes('\\')||path.includes('\0')){res.writeHead(403).end();return;}
   const requested=resolve(base,'.'+(path==='/'?'/index.html':path));
   if(outside(base,requested)){res.writeHead(403).end();return;}
   try {
     const target=await realpath(requested);
     if(outside(base,target)){res.writeHead(403).end();return;}
     const info=await stat(target);if(!info.isFile()){res.writeHead(403).end();return;}
     const extension=extname(target).toLowerCase();
     const type=types[extension];if(!type){res.writeHead(403).end();return;}
     const stamp=url.searchParams.get('v');
     const versioned=extension!=='.html' && /^[a-f0-9]{12}$/.test(stamp || '');
     const body=versioned || req.method==='GET' ? await readFile(target) : null;
     if(versioned && hashContent(body,target)===stamp) {
       res.setHeader('Cache-Control','public, max-age=31536000, immutable');
     }
     res.writeHead(200,{'Content-Type':type,'Content-Length':body?.length ?? info.size});
     res.end(req.method==='HEAD' ? undefined : body);
   } catch(error) { if(!res.headersSent)res.writeHead(error.code==='ENOENT'||error.code==='ENOTDIR'?404:500);res.end(); }
 });
}
async function main(){
 const {values}=parseArgs({options:{port:{type:'string',default:process.env.PORT || '18767'},root:{type:'string'},host:{type:'string',default:'127.0.0.1'},
   static:{type:'boolean'},help:{type:'boolean',short:'h'}}});
 if(values.help){console.log('npm start -- [--port 18767] [--root dist] [--static] [--host 127.0.0.1]\n本机启动 preQoder 银河永恒；默认端口对应原有浏览器工作区。');return;}
 const port=Number(values.port);if(!Number.isInteger(port)||port<0||port>65535)throw new Error('端口应为 0–65535 之间的整数');
 const server=await createWorkbenchServer({root:values.root,publicOrigin:process.env.PREQODER_PUBLIC_ORIGIN,
   linkEnabled:!values.static});
 server.on('error',error=>{console.error(error.code==='EADDRINUSE'?`端口 ${port} 已被占用。可先使用已有预览，或用 npm start -- --port 18768 开启另一份浏览器工作区。`:error.message);process.exitCode=1;});
 server.listen(port,values.host,()=>console.log(`preQoder 银河永恒 http://127.0.0.1:${server.address().port}/\n沉浸展示 http://127.0.0.1:${server.address().port}/?view=galaxy\nCtrl+C 结束服务。`));
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>process.exit(0)));
}
if(resolve(process.argv[1]||'')===fileURLToPath(import.meta.url))main().catch(error=>{console.error(error.message);process.exitCode=1;});
