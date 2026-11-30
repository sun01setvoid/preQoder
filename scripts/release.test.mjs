import assert from "node:assert/strict";
import { request } from "node:http";
import { mkdtemp, readFile, realpath, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { createWorkbenchServer } from "./serve.mjs";

test("演示发布目录只有前端资源和新编写的示例，入口版本匹配实际内容", async t => {
  const { buildSite } = await import("./build-site.mjs");
  const scratch = await mkdtemp(join(await realpath(tmpdir()),"preqoder-release-"));
  t.after(async () => {
    const target = await realpath(scratch);
    if (target === scratch && dirname(target) === await realpath(tmpdir())) {
      await rm(target,{recursive:true,force:true});
    }
  });
  const destination = join(scratch,"demo");
  const report = await buildSite({destination,profile:"demo"});
  const {seedAssets} = await import(pathToFileURL(join(destination,"catalog.mjs")));
  assert.ok(seedAssets.length > 8);
  assert.ok(seedAssets.every(asset=>asset.source.label==="演示样本" && asset.source.path.startsWith("demo/")));
  const app = await readFile(join(destination,"app.mjs"),"utf8");
  const index = await readFile(join(destination,"index.html"),"utf8");
  assert.doesNotMatch(app,/E:[/\\]skills/i);
  assert.match(index,/Content-Security-Policy/);
  assert.match(index,/connect-src 'self'/);
  assert.match(index,/catalog\.mjs\?v=[a-f0-9]{12}/);
  assert.ok(report.bytes > 0);
  assert.equal(await stat(join(destination,"assets","galaxy-mark.svg")).then(x=>x.isFile()),true);
  for (const unexpected of [".env",".git","tests","serve.py","README.md","output","scripts"]) {
    await assert.rejects(stat(join(destination,unexpected)),{code:"ENOENT"});
  }
});

test("生产链接入口绑定配置的 HTTPS 源，并在发起读取前拒绝凭证型链接", async t => {
  const calls = [];
  const server = await createWorkbenchServer({ publicOrigin:"https://demo.example.org",readLink:async url => {
    calls.push(url.href);
    return { url:url.href,evidence:"article",text:"假设原文" };
  }});
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const address = "http://127.0.0.1:"+server.address().port+"/api/link-preview";
  const submit = (url, origin="https://demo.example.org") => new Promise((resolve,reject)=>{
    const req = request(address,{method:"POST",headers:{Host:"demo.example.org",Origin:origin,"Content-Type":"application/json"}},res=>{
      res.resume();
      res.once("end",()=>resolve({status:res.statusCode}));
    });
    req.on("error",reject);
    req.end(JSON.stringify({url}));
  });
  assert.equal((await submit("https://example.org/a","https://another.example.org")).status,403);
  assert.equal((await submit("https://example.org/a?api_key=synthetic-qa-value")).status,400);
  assert.deepEqual(calls,[]);
  assert.equal((await submit("https://example.org/a?page=2")).status,200);
  assert.deepEqual(calls,["https://example.org/a?page=2"]);
});

test("纯静态展示服务没有链接代理写入端点", async t => {
  const server = await createWorkbenchServer({linkEnabled:false,readLink:()=> { throw new Error("unexpected link read"); }});
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const result = await fetch("http://127.0.0.1:"+server.address().port+"/api/link-preview",{method:"POST",
    headers:{"Content-Type":"application/json"},body:JSON.stringify({url:"https://example.org/a"})});
  assert.equal(result.status,404);
});
