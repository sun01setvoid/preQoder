import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { chromium, firefox, webkit } from "playwright";
import { buildSite } from "./build-site.mjs";
import { createWorkbenchServer } from "./serve.mjs";

const project = resolve(dirname(fileURLToPath(import.meta.url)),"..");
const options = parseArgs({options:{
  browser:{type:"string",default:process.platform==="win32"?"msedge":"chromium"},
  media:{type:"boolean"}, root:{type:"string"}, report:{type:"string"},
}}).values;
const runner = {msedge:chromium,chromium,firefox,webkit}[options.browser];
assert.ok(runner,"Unsupported browser");
const localOutput = join(project,"output","site-qa");
await mkdir(localOutput,{recursive:true});
const parent = await realpath(localOutput);
const scratch = await mkdtemp(join(parent,"visitor-"));
const served = options.root ? resolve(options.root) : join(scratch,"dist");
const rows = [];
let server, browser;
try {
  if (!options.root) await buildSite({destination:served});
  server = await createWorkbenchServer({root:served,linkEnabled:false});
  await new Promise((done,fail)=>{server.once("error",fail);server.listen(0,"127.0.0.1",done);});
  const origin = "http://127.0.0.1:"+server.address().port;
  browser = await runner.launch({headless:true,
    ...(options.browser==="msedge"?{channel:"msedge"}:{}),
    ...(process.env.GALAXY_TEST_SOFTWARE_RENDERER==="1"&&runner===chromium?
      {args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]}:{}),
  });

  const privateMarker = "PREQODER_VISITOR_TEST_57C4_ONLY";
  const perVisitor = [];
  for(const [index,town] of ["松岛","白榆"].entries()){
    const root = join(scratch,"访客"+town+"的技能 目录");
    const id = "visitor-check-"+(index+1);
    const title = index ? id : town+"本机资料核对";
    const data = join(root,"部门 "+(index+1),id);
    await mkdir(join(data,"references"),{recursive:true});
    await writeFile(join(data,"SKILL.md"),"---\nname: "+id+(index?"":"\ntitle: "+title)+"\ndescription: 核对"+town+"项目资料和证据。\n---\n\n# "+title+"\n\n核对原始资料，保留证据。 "+privateMarker+"-"+index);
    await writeFile(join(data,"references","本机参考.txt"),privateMarker);
    await writeFile(join(data,".env"),"QA_VALUE="+privateMarker);
    const context = await browser.newContext({viewport:{width:1180,height:860},reducedMotion:"reduce"});
    const requests = [];
    const problems = [];
    const headerChecks = [];
    context.on("request",req=>{
      const url = new URL(req.url());
      if (!/^https?:$/.test(url.protocol)) return;
      if (req.postData() || !["GET","HEAD"].includes(req.method())) problems.push("request-body-or-write");
      if (url.origin !== origin) problems.push("foreign-origin");
      if (decodeURIComponent(url.href).includes(privateMarker)) problems.push("private-marker-in-url");
      if (url.pathname === "/api/link-preview") problems.push("unexpected-proxy-call");
      headerChecks.push(req.allHeaders().then(headers=>{
        if (JSON.stringify(headers).includes(privateMarker)) problems.push("private-marker-in-headers");
      }).catch(()=>{}));
      requests.push(url.pathname);
    });
    await context.addInitScript(()=>{
      window.sitePolicyViolations=[];
      document.addEventListener("securitypolicyviolation",event=>window.sitePolicyViolations.push(event.effectiveDirective));
    });
    const page = await context.newPage();
    page.setDefaultTimeout(14000);
    page.on("websocket",()=>problems.push("websocket"));
    page.on("pageerror",error=>problems.push("pageerror "+error.message.slice(0,120)));
    await page.goto(origin,{waitUntil:"domcontentloaded"});
    const ready = page.getByRole("heading",{name:"我的技能库",exact:true});
    await ready.waitFor();
    assert.equal(await page.evaluate(()=>isSecureContext&&Boolean(crypto.subtle)&&Boolean(indexedDB)),true);
    const button = name => page.getByRole("button",{name,exact:true});
    const resultList = page.locator("[data-search-results]");
    if(index){
      await page.locator("#gw-query").fill(perVisitor[0].id);
      assert.equal(await resultList.getByRole("button",{name:new RegExp(perVisitor[0].title)}).count(),0);
      const available = await page.evaluate(async () => {
        const {openWorkspace} = await import("./workspace.mjs");
        return (await (await openWorkspace()).read()).workspace.assets.map(asset=>asset.versions.at(-1).name);
      });
      assert.ok(!available.includes(perVisitor[0].id),"first visitor is absent from second visitor storage");
      await button("清空").click();
    }
    await button("导入目录").click();
    await page.locator('input[data-file="directory"]').setInputFiles(root);
    await page.getByText("预览已就绪",{exact:true}).waitFor();
    await button("确认导入").click();
    await page.locator(".gw-origin").getByText(/18 项/).waitFor();
    await page.locator("#gw-query").fill(id);
    await resultList.getByRole("button",{name:new RegExp(title)}).click();
    await page.getByRole("heading",{name:title,exact:true}).waitFor();
    await page.getByText("查看与编辑内容",{exact:true}).click();
    assert.match(await page.getByLabel("当前正文").inputValue(),new RegExp(privateMarker+"-"+index));
    await page.getByText("包内参考与文件 · 1",{exact:true}).click();
    await page.getByText("references/本机参考.txt",{exact:true}).waitFor();
    assert.equal(await page.getByText(".env",{exact:true}).count(),0);
    await button("收藏").click();
    await button("取消收藏").waitFor();
    await page.reload();
    await page.locator("#gw-query").fill(id);
    await resultList.getByRole("button",{name:new RegExp(title)}).click();
    await button("取消收藏").waitFor();
    if(!index){
      const promptRoot=join(project,"galaxy-workbench-v4","tests","fixtures","packaged-prompts");
      await page.locator('.gw-header button[aria-label="导入"]').click();
      await page.getByLabel("目录内容").selectOption("Prompt");
      await page.locator('input[data-file="directory"]').setInputFiles(promptRoot);
      await page.getByText("预览已就绪",{exact:true}).waitFor();
      await button("确认导入").click();
      await page.locator(".gw-origin").getByText(/19 项/).waitFor();
      await button("任务路线").click();
      await button("筛选论文摘要").click();
      await button("保存路线").click();
      await page.getByText(/已保存 v1/).waitFor();
      await button("素材提取").click();
      await page.locator("#gw-material").fill("https://example.org/preview?api_key="+privateMarker);
      await button("提取草稿").click();
      await page.getByRole("alert").filter({hasText:"访问凭证"}).waitFor();
      await button("试用示例链接").click();
      const review=page.getByRole("region",{name:"链接识别预览"});
      await review.getByText(/随站点发布的示例正文/).waitFor();
      await button("确认加入星图").click();
      await page.locator(".gw-origin").getByText(/2[01] 项/).waitFor();
      await button("变更").click();
      const pending=page.waitForEvent("download");
      await button("备份工作区").click();
      const backup=await pending;
      const content=JSON.parse(await readFile(await backup.path(),"utf8"));
      assert.ok(content.workspace.assets.some(asset=>asset.versions.at(-1).name===id));
      assert.equal(content.workspace.routes.length,1);
      if(options.media){
        const fixture=join(project,"galaxy-workbench-v4","tests","fixtures");
        await button("素材提取").click();
        await page.locator('[data-file="material"]').setInputFiles(join(fixture,"evidence-spec.pdf"));
        await page.getByLabel("evidence-spec.pdf").waitFor({timeout:30000});
        await page.locator('[data-file="material"]').setInputFiles(join(fixture,"ocr-check.png"));
        await page.getByLabel("ocr-check.png").waitFor({timeout:55000});
        await page.waitForFunction(()=>/原文证据/.test(document.querySelector("#gw-material")?.value||""),{},{timeout:55000});
        await page.locator('[data-file="video-ocr"]').setInputFiles(join(fixture,"video-brief-prompt.webm"));
        await page.getByRole("region",{name:"关键帧预览"}).getByText(/Only return JSON/i).waitFor({timeout:110000});
        const screenshot=await page.getByRole("img",{name:"视频证据截图"}).getAttribute("src");
        assert.match(screenshot,/^data:image\/(?:webp|png);base64,/);
      }
    }
    assert.equal(await page.locator("body").getByText(/E:\/skills|E 盘技能库快照/).count(),0);
    await Promise.allSettled(headerChecks);
    const policyViolations=await page.evaluate(()=>window.sitePolicyViolations);
    assert.deepEqual(problems,[]);
    assert.deepEqual(policyViolations,[]);
    rows.push({visitor:index+1,secure:true,ownSkillRead:true,otherVisitorIsolated:index===1,
      requests:requests.length,externalRequests:0,writeRequests:0,credentialViolations:0,policyViolations});
    perVisitor.push({id,title});
    await context.close();
  }
  const report={engine:options.browser,host:process.platform,media:Boolean(options.media),visitors:rows};
  if(options.report) await writeFile(resolve(options.report),JSON.stringify(report,null,2)+"\n");
  console.log(JSON.stringify(report));
}finally{
  await browser?.close();
  if (server) await new Promise(done=>server.close(done));
  const directory = await realpath(scratch);
  if(directory === scratch && dirname(directory)===parent) await rm(directory,{recursive:true,force:true});
}
