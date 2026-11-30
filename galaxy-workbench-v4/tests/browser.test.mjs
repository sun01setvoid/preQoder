import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, extname, isAbsolute, join, relative, resolve } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const app = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const project = dirname(app);
const artifacts = join(project, "output", "workbench-v4");
const materialFixtures = join(app, "tests", "fixtures");
const baseline = process.env.GALAXY_BASELINE === "1";
// CPU-only runners still execute the real particle scene and every GL assertion.
// Lower framebuffer density leaves CSS layout and source fixtures unchanged.
const softwareRenderer = process.env.GALAXY_TEST_SOFTWARE_RENDERER === "1";
const testPixelRatio = Number(process.env.GALAXY_TEST_PIXEL_RATIO ?? 1);
if (!Number.isFinite(testPixelRatio) || testPixelRatio < .0625 || testPixelRatio > 2) throw new Error("GALAXY_TEST_PIXEL_RATIO must be between 0.0625 and 2");
const renderOptions = { deviceScaleFactor: testPixelRatio };
const require = createRequire(import.meta.url);
function loadPlaywright() {
  if (process.env.GALAXY_PLAYWRIGHT_NODE_MODULES) return require(join(process.env.GALAXY_PLAYWRIGHT_NODE_MODULES, "playwright"));
  try {
    return require("playwright");
  } catch (error) {
    if (error.code !== "MODULE_NOT_FOUND") throw error;
    return require(join(project, "output", "playwright", ".npm-cache", "_npx", "31e32ef8478fbf80", "node_modules", "playwright"));
  }
}
const { chromium } = loadPlaywright();
const mime = new Map([
  [".html", "text/html; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".gz", "application/octet-stream"],
  [".tar", "application/x-tar"],
  [".wasm", "application/wasm"],
  [".jpg", "image/jpeg"],
  [".png", "image/png"],
  [".webp", "image/webp"],
  [".bcmap", "application/octet-stream"],
  [".pfb", "application/octet-stream"],
  [".ttf", "font/ttf"],
]);

let server;
let origin;
let browser;

before(async () => {
  await mkdir(artifacts, { recursive: true });
  const previous = baseline ? await readFile(join(project, "galaxy-workbench-preview.html"), "utf8") : "";
  server = createServer(async (request, response) => {
    const pathname = new URL(request.url, "http://127.0.0.1").pathname;
    if (baseline && pathname === "/baseline") {
      response.writeHead(200, { "Content-Type": mime.get(".html") });
      response.end("<!doctype html><html lang='zh-CN'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width, initial-scale=1'><title>银河永恒</title></head><body>" + previous + "</body></html>");
      return;
    }
    const file = resolve(app, "." + (pathname === "/" ? "/index.html" : decodeURIComponent(pathname)));
    const within = relative(app, file);
    if (within.startsWith("..") || isAbsolute(within) || !mime.has(extname(file))) {
      response.writeHead(404).end();
      return;
    }
    try {
      const data = await readFile(file);
      response.writeHead(200, { "Content-Type": mime.get(extname(file)) }).end(data);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((accept, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", accept);
  });
  origin = "http://127.0.0.1:" + server.address().port;
  const requested=process.env.GALAXY_BROWSER_CHANNEL;
  const channel=requested==="chromium"?undefined:requested||(process.platform==="win32"?"msedge":undefined);
  const args=softwareRenderer?["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]:[];
  browser = await chromium.launch({ channel, headless: true, args });
  const probe=await browser.newContext(renderOptions);
  try {
    const page=await probe.newPage();
    console.log("RENDERER_DIAGNOSTIC",JSON.stringify(await page.evaluate(()=>{
      const gl=document.createElement("canvas").getContext("webgl2"),extension=gl?.getExtension("WEBGL_debug_renderer_info");
      return {renderer:extension?gl.getParameter(extension.UNMASKED_RENDERER_WEBGL):null,pixelRatio:devicePixelRatio,webgl2:!!gl};
    })));
  } finally { await probe.close(); }
});

after(async () => {
  await browser?.close();
  if (server) await new Promise(accept => server.close(accept));
});

async function open(t, options = {}) {
  const {graphics=false,...contextOptions}=options;
  const forceFallback=process.env.GALAXY_TEST_WORKBENCH_FALLBACK === "1" && !graphics;
  const context = await browser.newContext({
    ...renderOptions,
    viewport: { width: 1080, height: 820 },
    reducedMotion: "reduce",
    ...contextOptions,
  });
  t.after(() => context.close());
  if(softwareRenderer&&graphics&&contextOptions.reducedMotion==="no-preference") await context.addInitScript(()=>{
    // Leave an input/IPC window between full software-rendered animation frames.
    // Cancellation covers both the delay and the native RAF; timestamps stay real.
    const request=window.requestAnimationFrame.bind(window),cancel=window.cancelAnimationFrame.bind(window);
    let sequence=0;const pending=new Map();
    window.requestAnimationFrame=callback=>{
      const id=++sequence,entry={timer:null,frame:null};pending.set(id,entry);
      entry.timer=setTimeout(()=>{entry.frame=request(time=>{pending.delete(id);callback(time);});},250);
      return id;
    };
    window.cancelAnimationFrame=id=>{
      const entry=pending.get(id);if(!entry)return;
      clearTimeout(entry.timer);if(entry.frame!==null)cancel(entry.frame);pending.delete(id);
    };
  });
  if(forceFallback) await context.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args){
      if(this.classList.contains("gw-space")&&["webgl","webgl2","experimental-webgl"].includes(kind))return null;
      return original.call(this,kind,...args);
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(softwareRenderer ? 15000 : 5000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(origin + (baseline ? "/baseline" : "/"));
  await page.getByRole("heading", { name: "我的技能库", exact: true }).waitFor({ timeout: 20000 });
  if (!baseline) await page.locator(".gw-origin").filter({ hasText: /保存到当前浏览器/ }).waitFor();
  if (!baseline) {
    await page.waitForFunction(() => ["ready", "fallback"].includes(document.querySelector(".gw-stage").dataset.space), undefined, { timeout: 20000 });
    if(forceFallback) assert.equal(await page.locator(".gw-stage").getAttribute("data-space"),"fallback");
    if(graphics) await page.locator('.gw-stage[data-space="ready"][data-structure="complete"]').waitFor({timeout:30000});
    console.log("SCENE_COVERAGE",JSON.stringify({test:t.name,mode:await page.locator(".gw-stage").getAttribute("data-space"),graphics}));
  }
  return { context, page, errors };
}

function button(page, name) {
  return page.getByRole("button", { name, exact: typeof name === "string" });
}

async function snapshot(page, filename) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(artifacts, filename + ".png"), scale: "css" });
}

test("旧路线在页面刷新后仍可重新打开", async t => {
  const { page, errors } = await open(t);
  const prefix = baseline ? "v3" : "v4";
  await snapshot(page, prefix + "-1080-library");
  await button(page, "任务路线").click();
  await button(page, "整理文献综述").click();
  await button(page, "保存路线").waitFor();
  await snapshot(page, prefix + "-1080-route");
  const save = button(page, "保存路线");
  await save.focus();
  await page.keyboard.press("Enter");
  await page.locator("[data-announcement]").filter({ hasText: /路线已保存/ }).waitFor({ state: "attached" });
  if (!baseline) assert.ok(await save.evaluate(element => document.activeElement === element));
  await page.reload();
  await button(page, /^变更/).click();
  const history = page.getByRole("complementary", { name: "当前详情" });
  await history.getByRole("heading", { name: "最近变更", exact: true }).waitFor();
  assert.match(await history.innerText(), /已保存路线/, "刷新后应保留刚才的路线");
  await history.getByRole("button", { name: /整理文献综述/ }).click();
  await button(page, "查看任务卡").click();
  assert.match(await page.getByRole("textbox", { name: "可复制任务卡" }).inputValue(), /scientific-thinking-literature-review/);
  assert.deepEqual(errors, []);
});

test("读过变更后刷新，提示只计还没看过的新事件", { skip: baseline }, async t => {
  const { page, errors } = await open(t);
  await button(page, "任务路线").click();
  await button(page, "评审一篇论文").click();
  await button(page, "保存路线").click();
  const unread = page.locator("[data-unread]");
  await unread.waitFor();
  assert.equal(await unread.innerText(), "1");
  await button(page, /^变更/).click();
  await unread.waitFor({ state: "hidden" });
  await page.reload();
  await page.locator(".gw-origin").filter({ hasText: /保存到当前浏览器/ }).waitFor();
  assert.equal(await unread.isVisible(), false);
  await button(page, "任务路线").click();
  await button(page, "整理文献综述").click();
  await button(page, "保存路线").click();
  await unread.waitFor();
  assert.equal(await unread.innerText(), "1");
  assert.deepEqual(errors, []);
});

test("从晚到字幕补一颗星，旧路线跨刷新仍冻结正文和原文证据", { skip: baseline }, async t => {
  const { page, errors } = await open(t);
  const transcript = join(materialFixtures, "materials", "证据工作坊延迟字幕.srt");
  const video = join(materialFixtures, "materials", "evidence-cue-fixture.webm");
  await button(page, "任务路线").click();
  const task = "查找一手论文，筛选 EEG 论文摘要，按纳排标准输出证据表。";
  await page.getByLabel("描述目标和使用环境").fill(task);
  await button(page, "生成路线").click();
  const gap = page.locator('[data-step="screen-abstracts"]');
  assert.match(await gap.innerText(), /待补资产/);
  assert.equal(await page.locator(".gw-edge-gap").count(), 1);
  await snapshot(page, "v4-1080-gap");
  await gap.getByRole("button", { name: "从素材补齐" }).click();
  assert.equal(await page.locator(".gw-node.is-gap").count(), 1, "素材审阅应继续显示待补步骤的路线");
  await button(page, "返回任务路线").waitFor();
  await page.locator('[data-file="material"]').setInputFiles(transcript);
  await page.getByLabel("证据工作坊延迟字幕.srt").waitFor();
  await button(page, "提取草稿").click();
  const draft = page.getByRole("textbox", { name: "草稿正文" });
  assert.match(await draft.inputValue(), /只输出结构化表格/);
  assert.doesNotMatch(await draft.inputValue(), /调整一下屏幕/);
  await page.getByRole("textbox", { name: "名称", exact: true }).fill("EEG 摘要筛选 · 证据记录");
  await page.locator('[data-file="video"]').setInputFiles(video);
  await button(page, "00:01:11").click();
  await page.waitForFunction(() => Math.abs(document.querySelector("video").currentTime - 71) < .05);
  const proofStar = page.locator('[data-node="source@proof"]');
  assert.match(await proofStar.getAttribute("aria-label"), /原文证据.*00:01:11/);
  assert.equal(await page.locator(".gw-edge-source").count(), 1);
  await page.locator("video").evaluate(video => { video.currentTime = 0; });
  await proofStar.click();
  await page.waitForFunction(() => Math.abs(document.querySelector("video").currentTime - 71) < .05);
  await page.locator("video").scrollIntoViewIfNeeded();
  await snapshot(page, "v4-1080-source");
  await button(page, "保存并补齐步骤").click();
  await page.locator("[data-announcement]").filter({ hasText: /资产已保存并补齐/ }).waitFor({ state: "attached" });
  assert.match(await gap.innerText(), /EEG 摘要筛选 · 证据记录\s+· v1/);
  assert.equal(await page.locator(".gw-edge-gap").count(), 0);
  assert.equal(await page.locator(".gw-edge-source").count(), 0);
  await page.locator(".gw-panel").evaluate(element => { element.scrollTop = 0; });
  await snapshot(page, "v4-1080-filled");
  await button(page, "保存路线").click();
  await page.locator("[data-announcement]").filter({ hasText: /路线已保存/ }).waitFor({ state: "attached" });
  await gap.getByText("依据与定位", { exact: true }).click();
  await gap.getByRole("button", { name: "查看星点" }).click();
  await page.getByText("查看与编辑内容", { exact: true }).click();
  const priorBody = await page.getByRole("textbox", { name: "当前正文" }).inputValue();
  await page.getByRole("textbox", { name: "当前正文" }).fill(priorBody + "\n\n新增 v2 复核编号。");
  await button(page, "保存新版本").click();
  await page.locator("[data-announcement]").filter({ hasText: /已保存 v2/ }).waitFor({ state: "attached" });
  await page.reload();
  await page.getByRole("heading", { name: "我的技能库", exact: true }).waitFor({ timeout: 20000 });
  await button(page, /^变更/).click();
  const impact = page.locator("[data-route-impact]");
  await impact.getByText("查看仍引用旧版的 1 条路线", { exact: true }).click();
  await impact.getByRole("button", { name: "筛选论文摘要 · 路线 v1" }).click();
  await button(page, "查看任务卡").click();
  const card = page.getByRole("textbox", { name: "可复制任务卡" });
  assert.match(await card.inputValue(), /Prompt v1/);
  assert.match(await card.inputValue(), /00:01:17/);
  assert.doesNotMatch(await card.inputValue(), /新增 v2 复核编号/);
  await gap.getByText("依据与定位", { exact: true }).click();
  await gap.locator(".gw-inline-proof summary").filter({ hasText: "00:01:17" }).click();
  assert.equal(await page.locator(".gw-panel h2").innerText(), "筛选论文摘要");
  assert.match(await gap.locator("details[open]").last().innerText(), /只输出结构化表格/);
  await gap.locator(".gw-inline-proof[open]").getByRole("button", { name: "打开完整素材" }).click();
  await button(page, "返回任务路线").waitFor();
  assert.match(await page.locator("[data-cue-proof]").innerText(), /00:01:17.*只输出结构化表格/);
  assert.equal(await page.locator(".gw-node[data-node='route@screen-abstracts']").count(), 1);
  await button(page, "返回任务路线").click();
  assert.equal(await gap.locator(".gw-inline-proof[open]").count(), 1);
  await gap.getByText("对比 v1 与 v2", { exact: true }).click();
  assert.match(await gap.locator("[data-revision-diff]").innerText(), /新增 v2 复核编号/);
  await gap.locator("[data-revision-diff]").scrollIntoViewIfNeeded();
  await snapshot(page, "v4-1080-revision-review");
  assert.match(await card.inputValue(), /Prompt v1/);
  await button(page, "采用新版").click();
  await button(page, "查看任务卡").click();
  assert.match(await card.inputValue(), /Prompt v2/);
  assert.match(await card.inputValue(), /新增 v2 复核编号/);
  assert.deepEqual(errors, []);
});

test("PDF 保留可核对的真实页码，纯图图片页给出可恢复提示", { skip: baseline }, async t => {
  const { page, errors } = await open(t);
  await button(page, "素材提取").click();
  const chooser = page.locator('[data-file="material"]');
  await chooser.setInputFiles(join(materialFixtures, "evidence-spec.pdf"));
  await page.getByLabel("evidence-spec.pdf").waitFor();
  await button(page, "提取草稿").click();
  assert.match(await page.getByRole("textbox", { name: "草稿正文" }).inputValue(), /证据表，按条记录来源页。/);
  await button(page, "第 2 页 · 第 1 行").click();
  assert.match(await page.locator("[data-cue-proof]").innerText(), /第 2 页 · 第 1 行 · 输出：证据表/);
  await page.getByText("查看原始输入", { exact: true }).click();
  await chooser.setInputFiles(join(materialFixtures, "image-only.pdf"));
  await page.getByRole("alert").filter({ hasText: /没有可读文字层/ }).waitFor();
  assert.match(await page.getByRole("textbox", { name: "草稿正文" }).inputValue(), /证据表，按条记录来源页。/);
  assert.deepEqual(errors, []);
});

test("视频分享链接留待补正文，生成的任务卡可回查原链接", { skip: baseline }, async t => {
  const { page, errors } = await open(t);
  const videoUrl = "https://b23.tv/galaxy-example";
  const remote = [];
  page.on("request", request => { if (request.url().startsWith("https://")) remote.push(request.url()); });
  await button(page, "任务路线").click();
  await button(page, "筛选论文摘要").click();
  await button(page, "从素材补齐").click();
  await page.locator("#gw-material").fill("【摘要筛选示例】 " + videoUrl);
  await button(page, "提取草稿").click();
  await page.getByText("待补正文或字幕", { exact: true }).waitFor();
  await button(page, "保存到资料箱").click();
  await button(page, "补充正文或字幕").click();
  const link = page.getByRole("link", { name: "打开原链接" });
  assert.equal(await link.getAttribute("href"), videoUrl);
  await page.locator("#gw-material").fill("输入：已有摘要。\n第一步：核对年份。\n输出：保留原句的证据表。");
  await button(page, "提取草稿").click();
  await button(page, "保存并补齐步骤").click();
  await button(page, "查看任务卡").click();
  const card = await page.getByRole("textbox", { name: "可复制任务卡" }).inputValue();
  assert.ok(card.includes(videoUrl));
  assert.match(card, /保留原句的证据表/);
  assert.deepEqual(remote, []);
  assert.deepEqual(errors, []);
});

test("视频链接先预览两个草稿，只把已选项和可追溯字幕写入星图", { skip: baseline }, async t => {
  const { page, errors } = await open(t);
  const link = "https://b23.tv/BV1ys411472E?p=2#clip";
  const canonical = "https://www.bilibili.com/video/BV1ys411472E/?p=2";
  const subtitle = [
    "WEBVTT", "",
    "00:00:03.000 --> 00:00:06.000", "第一步，整理材料。", "",
    "00:00:09.000 --> 00:00:12.000", "第二步，检查证据。", "",
    "00:00:14.000 --> 00:00:19.000", "只输出清单，注明出处。",
  ].join("\n");
  const requests = [];
  await page.route("**/api/link-preview", route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({json:{url:canonical, platform:"B 站", type:"video", evidence:"subtitles",
      title:"视频链接回归示例", author:"样例作者", text:subtitle, notice:""}});
  });
  const counts = page.locator(".gw-origin");
  const originalCount = await counts.textContent();
  await button(page, "素材提取").click();
  await page.locator("#gw-material").fill(link);
  await button(page,"提取草稿").click();
  const review = page.getByRole("region",{name:"链接识别预览"});
  await review.getByText("B 站 · 视频字幕 · 样例作者",{exact:true}).waitFor();
  assert.deepEqual(requests,[{url:link}]);
  assert.equal(await review.getByRole("link",{name:"打开提交的链接"}).getAttribute("href"),link);
  assert.equal(await counts.textContent(),originalCount,"预览不写入星图");
  await review.getByRole("checkbox",{name:"选入 Skill 草稿",exact:true}).check();
  await review.getByRole("checkbox",{name:"选入 Prompt",exact:true}).uncheck();
  await review.getByRole("button",{name:"查看 Skill 草稿",exact:true}).click();
  await page.getByRole("textbox",{name:"名称",exact:true}).fill("已确认的视频操作流程");
  assert.match(await page.getByRole("textbox",{name:"草稿正文"}).inputValue(),/第一步[\s\S]*第二步/);
  await page.getByRole("button",{name:"00:00:03",exact:true}).click();
  assert.match(await page.locator("[data-cue-proof]").innerText(),/00:00:03.*整理材料/);
  await button(page,"确认加入星图").click();
  await page.getByRole("heading",{name:"已确认的视频操作流程",exact:true}).waitFor();
  assert.match(await counts.textContent(),/51 项/);
  await page.getByText("关联证据 · 3 段",{exact:true}).click();
  const firstReference = page.locator("details.gw-inline-proof").filter({
    has: page.locator("summary > span").filter({hasText:/^00:00:03$/}),
  });
  await firstReference.locator("summary").click();
  const anchor = firstReference.getByRole("link",{name:"在原视频打开时间点"});
  assert.match(await anchor.getAttribute("href"),/[?&]p=2(?:&|$)/);
  assert.match(await anchor.getAttribute("href"),/[?&]t=3(?:&|$)/);
  await firstReference.getByRole("button",{name:"打开完整素材"}).click();
  assert.equal(await review.getByRole("link",{name:"打开提交的链接"}).getAttribute("href"),link);
  assert.deepEqual(errors,[]);
});


test("仅有简介时，手动审阅保持原文且不会读取简介里的链接", { skip: baseline }, async t => {
  const { page, errors } = await open(t);
  const url = "https://www.douyin.com/video/7470752747139222793";
  const description = "https://example.org/inside-description";
  const requests = [];
  await page.route("**/api/link-preview", route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({json:{url, platform:"抖音", type:"video", evidence:"description",
      title:"仅有简介的公开视频", author:"样例作者", text:description, notice:"可读取的内容为作品简介。"}});
  });
  await button(page,"素材提取").click();
  await page.locator("#gw-material").fill(url);
  await button(page,"提取草稿").click();
  await page.getByText("查看完整原文",{exact:true}).click();
  await page.getByText(description,{exact:true}).waitFor();
  await button(page,"用原文手动整理").click();
  await page.getByRole("textbox",{name:"草稿正文"}).waitFor();
  assert.deepEqual(requests,[{url}]);
  assert.match(await page.locator(".gw-origin").textContent(),/50 项/);
  assert.deepEqual(errors,[]);
});


test("自动找到只闪过几帧的提示词，并把识别文字和画面一起预览", { skip: baseline }, async t => {
  const { page, errors } = await open(t);
  const external = [];
  const workers = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (["http:", "https:"].includes(url.protocol) && url.origin !== origin) external.push(url.href);
  });
  page.on("worker", worker => workers.push(worker.url()));
  assert.equal(workers.some(url => url.includes("/vendor/paddleocr/")), false);
  await button(page,"素材提取").click();
  assert.equal(await page.getByLabel("指定一个视频时间点（秒，可选）").isVisible(), false);
  await page.locator('[data-file="video-ocr"]').setInputFiles(join(materialFixtures,"video-brief-prompt.webm"));
  const gallery = page.getByRole("region",{name:"关键帧预览"});
  await gallery.getByText(/Only return JSON/i).waitFor({timeout:65000});
  const scan = page.getByRole("region",{name:"视频识别预览"});
  assert.match(await scan.innerText(), /PaddleOCR.*PP-OCRv[56]/);
  assert.ok(workers.some(url => url.startsWith(origin + "/vendor/paddleocr/")));
  assert.deepEqual(external, []);
  assert.match(await scan.innerText(),/扫描 72 帧/,"样片必须通过连续解码检查全部 72 帧");
  const still = gallery.getByRole("img",{name:"视频证据截图"});
  await still.waitFor();
  const flash = await still.getAttribute("src");
  assert.match(flash,/^data:image\/(?:webp|png);base64,/);
  assert.match((await gallery.locator("figcaption").textContent()).trim(),/^00:00:00\.(?:7|8)\d{2}/);
  const time = gallery.getByLabel("切换关键帧");
  const selectedFrame = await time.inputValue();
  await time.selectOption({index:0});
  await gallery.getByText(/^Workshop recording$/i).waitFor();
  assert.ok((await still.getAttribute("src")) !== flash,"切到开场后应显示另一张截图");
  await time.selectOption(selectedFrame);
  await gallery.getByText(/Only return JSON/i).waitFor();
  assert.equal(await still.getAttribute("src"),flash);
  assert.match(await page.getByRole("textbox",{name:"草稿正文"}).inputValue(),/Only return JSON/i);
  assert.match(await page.locator(".gw-origin").textContent(),/50 项/);
  assert.deepEqual(errors,[]);
});


test("无声视频可从之后出现的画面提取 Prompt，确认后保留画面证据", { skip: baseline }, async t => {
  const { page, errors } = await open(t);
  await page.route("**/vendor/paddleocr/**/worker-entry-*.js", route => route.abort());
  await button(page,"素材提取").click();
  await page.locator('[data-file="video-ocr"]').setInputFiles(join(materialFixtures,"video-screen-prompt.webm"), {timeout:5000});
  const review = page.getByRole("region",{name:"视频识别预览"});
  await review.getByText("本机视频 · 画面 OCR",{exact:true}).waitFor({timeout:65000});
  assert.match(await review.innerText(),/原画面里的 Prompt/);
  assert.match(await review.innerText(),/Tesseract 兼容识别/);
  const sourceDraft = await page.getByRole("textbox",{name:"草稿正文"}).inputValue();
  assert.match(sourceDraft,/You are the event editor[\s\S]*Return only JSON/i);
  const row = page.locator(".gw-evidence-row").filter({hasText:/You are the event editor/i});
  await row.getByRole("button",{name:/00:00:0[12].*画面/}).click();
  const screenshot = page.getByRole("img",{name:"视频证据截图"});
  await screenshot.waitFor();
  assert.match(await screenshot.getAttribute("src"),/^data:image\/(?:webp|png);base64,/);
  assert.match(await page.locator(".gw-origin").textContent(),/50 项/,"预览未入库");
  await button(page,"确认加入星图").click();
  await page.getByText("关联证据 · 2 段",{exact:true}).waitFor();
  await page.reload();
  await page.locator("#gw-query").fill("video-screen-prompt");
  await page.locator("[data-search-results]").getByRole("button",{name:/video-screen-prompt/i}).click();
  await page.getByText("关联证据 · 2 段",{exact:true}).click();
  assert.match(await page.locator(".gw-origin").textContent(),/51 项/);
  const proof = page.locator("details.gw-inline-proof").filter({
    has:page.locator("summary > span").filter({hasText:/00:00:0[12].*画面/}),
  }).first();
  await proof.locator("summary").click();
  await proof.getByRole("button",{name:"打开完整素材"}).click();
  await screenshot.waitFor();
  const confirmedFrame = await screenshot.getAttribute("src");
  const openingSlide = page.locator(".gw-evidence-row").filter({hasText:/Workshop slide/i});
  await openingSlide.getByRole("button",{name:/00:00:00.*画面/}).click();
  const reusableFrame = await screenshot.getAttribute("src");
  assert.match(reusableFrame,/^data:image\/(?:webp|png);base64,/);
  assert.ok(reusableFrame !== confirmedFrame,"打开画面证据要先定位保存的时间点，再切到开场");
  assert.deepEqual(errors,[]);
});


test("本机 OCR 识别中文截图，刷新后原图预览与识别行仍能复核", { skip: baseline }, async t => {
  const { page, errors } = await open(t);
  const outlets = [];
  page.on("request", req => { if (!req.url().startsWith(origin)) outlets.push(req.url()); });
  await button(page, "素材提取").click();
  await page.locator('[data-file="material"]').setInputFiles(join(materialFixtures, "ocr-check.png"));
  await page.getByLabel("ocr-check.png").waitFor({ timeout: 18000 });
  const recognized = await page.getByLabel("ocr-check.png").inputValue();
  assert.match(recognized, /输出[^\n]*原文证据/, "OCR 原文需要保留真实输出行");
  await button(page, "提取草稿").click();
  const output = page.locator(".gw-evidence-row").filter({ hasText: /输出[^\n]*原文证据/ });
  await output.getByRole("button", { name: /OCR 第 \d+ 行/ }).click();
  assert.match(await page.getByRole("textbox", { name: "草稿正文" }).inputValue(), /原文证据/);
  await page.getByText("核对源图", { exact: true }).click();
  const preview = page.getByRole("img", { name: "OCR 识别所用图片" });
  await preview.waitFor();
  assert.ok(await preview.evaluate(img => img.complete && img.naturalWidth > 0));
  await page.getByText("查看原始输入", { exact: true }).click();
  await page.getByLabel("ocr-check.png").fill(recognized + "\n限制：逐条复核原文位置。");
  assert.equal(await button(page, "只保存原文").isDisabled(), true);
  await button(page, "提取草稿").click();
  assert.match(await page.getByRole("textbox", { name: "草稿正文" }).inputValue(), /逐条复核原文位置/);
  await snapshot(page, "v4-1080-ocr");
  await button(page, "只保存原文").click();
  await page.getByRole("heading", { name: "资料箱", exact: true }).waitFor();
  await page.reload();
  await button(page, "素材提取").click();
  await button(page, "资料箱").click();
  await page.locator("[data-shelf-list] li").filter({ hasText: "ocr-check.png" }).getByRole("button", { name: "打开素材" }).click();
  assert.match(await page.getByRole("textbox", { name: "草稿正文" }).inputValue(), /原文证据/);
  assert.match(await page.getByRole("textbox", { name: "草稿正文" }).inputValue(), /逐条复核原文位置/);
  await page.getByText("核对源图", { exact: true }).click();
  await preview.waitFor();
  assert.ok(await preview.evaluate(img => img.complete && img.naturalWidth > 0));
  assert.deepEqual(outlets, []);
  assert.deepEqual(errors, []);
});

test("混合批量入库保留逐项结果，重复原文重选后只存一份", { skip: baseline }, async t => {
  const { page, errors } = await open(t);
  await button(page, "素材提取").click();
  await button(page, "资料箱").click();
  const picker = page.locator('[data-file="material-batch"]');
  const results = page.getByRole("region", { name: "批量准备结果" });
  const items = ["evidence-spec.pdf", "image-only.pdf", "review-notes.txt"].map(name => join(materialFixtures, name));
  await picker.setInputFiles(items);
  await page.getByText("准备完成 · 2 项可保存", { exact: true }).waitFor();
  assert.match(await page.locator("[data-batch-results]").innerText(), /image-only\.pdf[\s\S]*没有可读文字层/);
  await button(page, "保存所选原文").click();
  await results.getByText("新增 2 项 · 已有 0 项 · 容量不足 0 项", { exact: true }).waitFor();
  await page.reload();
  await button(page, "素材提取").click();
  await button(page, "资料箱").click();
  await picker.setInputFiles(items.slice(-1));
  await page.getByText("准备完成 · 1 项可保存", { exact: true }).waitFor();
  await button(page, "保存所选原文").click();
  await results.getByText("新增 0 项 · 已有 1 项 · 容量不足 0 项", { exact: true }).waitFor();
  await page.locator("[data-shelf-list] li").filter({ hasText: "evidence-spec.pdf" }).getByRole("button", { name: "打开素材" }).click();
  await button(page, "第 2 页 · 第 1 行").waitFor();
  assert.deepEqual(errors, []);
});

test("从首页示范补齐流程，Skill 草稿入指定分类并能导出定义", { skip: baseline }, async t => {
  const { page, errors } = await open(t);
  await button(page, "试一条路线").click();
  assert.equal(await page.locator("[data-step]").count(), 2);
  await button(page, "从素材补齐").click();
  await button(page, "载入示例字幕").click();
  await page.getByLabel("保存为").selectOption("Skill 草稿");
  await page.getByLabel("Skill 调用名").fill("bad name");
  await button(page, "确认保存").click();
  await page.locator(".gw-draft-footer").getByRole("alert").filter({ hasText: /小写字母/ }).waitFor();
  await page.getByLabel("Skill 调用名").fill("review-abstract-evidence");
  await page.getByRole("textbox", { name: "名称", exact: true }).fill("摘要筛选校对");
  await page.getByLabel("归入分类").selectOption("author");
  await button(page, "确认保存").click();
  await page.getByRole("heading", { name: "摘要筛选校对", exact: true }).waitFor();
  await page.getByText("调整分类和标签", { exact: true }).click();
  assert.equal(await page.getByLabel("所属分类").inputValue(), "author");
  await page.getByText("查看与编辑内容", { exact: true }).click();
  const download = page.waitForEvent("download");
  await button(page, "导出 SKILL.md").click();
  const file = await download;
  assert.equal(file.suggestedFilename(), "SKILL.md");
  const body = await readFile(await file.path(), "utf8");
  assert.match(body, /^---\nname: review-abstract-evidence\n/);
  assert.match(body, /第一步[\s\S]*第二步/);
  await button(page, "任务路线").click();
  assert.equal(await page.locator(".gw-node.is-gap").count(), 1);
  assert.deepEqual(errors, []);
});

test("同名目录从浏览器导入后可按来源区分，重扫保留身份", { skip: baseline }, async t => {
  const { page, errors } = await open(t);
  await button(page, "导入目录").click();
  await page.getByLabel("来源名称（可选）").fill("项目 A");
  await page.locator('[data-file="directory"]').setInputFiles(join(materialFixtures, "project-a", "workbench"));
  await page.getByText("预览已就绪", { exact: true }).waitFor();
  assert.match(await page.locator(".gw-panel").innerText(), /新增 2/);
  await button(page, "确认导入").click();
  await page.getByText(/已导入 · 新增 2/).first().waitFor();
  await page.getByLabel("导入到").selectOption({ label: "新建来源" });
  await page.getByLabel("来源名称（可选）").fill("项目 B");
  await page.locator('[data-file="directory"]').setInputFiles(join(materialFixtures, "project-b", "workbench"));
  await page.getByText("预览已就绪", { exact: true }).waitFor();
  assert.match(await page.locator(".gw-panel").innerText(), /新增 1/);
  await button(page, "确认导入").click();
  await page.getByText(/已导入 · 新增 1/).first().waitFor();
  await page.locator("#gw-query").fill("abstract-triage");
  const result = page.locator("[data-search-results]");
  assert.equal(await result.locator("button").count(), 2);
  assert.match(await result.innerText(), /项目 A/);
  assert.match(await result.innerText(), /项目 B/);
  await page.getByLabel("来源", { exact: true }).selectOption({ label: "项目 B" });
  assert.equal(await result.locator("button").count(), 1);
  await button(page, "清空").click();
  await button(page, "任务路线").click();
  await page.getByLabel("描述目标和使用环境").fill("abstract-triage");
  await button(page, "生成路线").click();
  await page.getByText("需选择资产", { exact: true }).waitFor();
  await button(page, "从库选择").click();
  const choices = page.locator("[data-step-picker]");
  assert.match(await choices.innerText(), /项目 A/);
  await choices.getByRole("button", { name: /项目 B/ }).click();
  await button(page, "查看任务卡").click();
  assert.match(await page.getByRole("textbox", { name: "可复制任务卡" }).inputValue(), /项目 B/);
  await button(page, "星图").click();
  await button(page, "导入目录").click();
  await page.getByLabel("导入到").selectOption({ label: "项目 A · Skill" });
  await page.locator('[data-file="directory"]').setInputFiles(join(materialFixtures, "project-a", "workbench"));
  await page.getByText("预览已就绪", { exact: true }).waitFor();
  assert.match(await page.locator(".gw-panel").innerText(), /相同 2/);
  assert.equal(await button(page, "确认导入").isDisabled(), true);
  await button(page, "星图").click();
  await button(page, "按来源").click();
  const location = page.locator("[data-location-list]");
  await location.getByRole("button", { name: /项目 B/ }).click();
  const folder = location.getByRole("button", { name: /abstract-triage/ });
  assert.equal(await folder.locator('[data-symbol="folder"]').count(), 1);
  await folder.click();
  await snapshot(page, "v4-1080-source-tree");
  const file = location.getByRole("button", { name: /SKILL\.md/ });
  assert.equal(await file.locator('[data-symbol="skill-file"]').count(), 1);
  await file.click();
  await page.getByRole("heading", { name: "abstract-triage" }).waitFor();
  assert.match(await page.locator(".gw-crumbs").innerText(), /全部来源.*项目 B.*abstract-triage.*SKILL\.md/s);
  await page.locator(".gw-node.is-focus").click();
  await file.waitFor();
  assert.deepEqual(errors, []);
});

test("另一个标签页写入后，旧标签不能覆盖已提交路线", { skip: baseline }, async t => {
  const { page, context, errors } = await open(t);
  const second = await context.newPage();
  await second.goto(origin);
  await second.getByRole("heading", { name: "我的技能库" }).waitFor();
  await button(page, "任务路线").click();
  await button(page, "整理文献综述").click();
  await button(page, "保存路线").click();
  await page.locator("[data-announcement]").filter({ hasText: /路线已保存/ }).waitFor({ state: "attached" });
  await button(second, "任务路线").click();
  await button(second, "评审一篇论文").click();
  await button(second, "保存路线").click();
  await second.getByRole("alert").filter({ hasText: /另一个标签页刚保存了更改/ }).waitFor();
  await button(second, "重新读取工作区").click();
  await second.getByRole("alert").waitFor({ state: "hidden" });
  await button(second, "保存路线").click();
  await second.locator("[data-announcement]").filter({ hasText: /路线已保存/ }).waitFor({ state: "attached" });
  await button(second, /^变更/).click();
  assert.equal(await second.locator('.gw-list [data-action="reopen-route"]').count(), 2);
  assert.deepEqual(errors, []);
});

test("来源树用文件图标显示实际 Prompt，不把目录说明当成 Prompt", { skip: baseline }, async t => {
  const { page, errors } = await open(t);
  await button(page, "导入目录").click();
  await page.getByLabel("目录内容").selectOption("Prompt");
  await page.getByLabel("来源名称（可选）").fill("示例提示词");
  await page.locator('[data-file="directory"]').setInputFiles(join(materialFixtures, "prompt-files"));
  await page.getByText("预览已就绪", { exact: true }).waitFor();
  assert.match(await page.locator(".gw-panel").innerText(), /新增 2/);
  assert.match(await page.locator(".gw-panel").innerText(), /跳过 1/);
  await button(page, "确认导入").click();
  await page.getByText(/已导入 · 新增 2/).first().waitFor();
  await button(page, "星图").click();
  await button(page, "按来源").click();
  await page.locator("[data-location-list]").getByRole("button", { name: /示例提示词/ }).click();
  const file = page.locator("[data-location-list] li").getByRole("button", { name: /brief-check\.md/ });
  assert.equal(await file.locator('[data-symbol="prompt-file"]').count(), 1);
  assert.equal(await page.locator('.gw-node [data-symbol="prompt-file"]').count(), 1);
  await snapshot(page, "v4-1080-prompt-file");
  await file.click();
  await page.getByRole("heading", { name: "证据简报核对" }).waitFor();
  await page.locator("#gw-query").fill("冷光角色特写");
  await page.locator("[data-search-results]").getByRole("button", { name: /冷光角色特写/ }).click();
  await page.getByText("套用可复用模板", { exact: true }).click();
  await page.getByLabel("画面内容", { exact: true }).fill("旅人在河岸回望");
  const preview = page.getByRole("textbox", { name: "套用结果", exact: true });
  const generated = await preview.inputValue();
  assert.match(generated, /^旅人在河岸回望。超宽幅近景/);
  assert.match(generated, /负向提示词\n避免文字、水印、镜头雾/);
  assert.doesNotMatch(generated, /原样图主体/);
  await page.getByText("查看与编辑内容", { exact: true }).click();
  const original = await page.getByRole("textbox", { name: "当前正文" }).inputValue();
  assert.match(original, /【画面内容】/);
  assert.doesNotMatch(original, /旅人在河岸回望/);
  assert.deepEqual(errors, []);
});

test("恢复有效备份会带回路线及其原文，错误备份不写入工作区", { skip: baseline }, async t => {
  const seed = await open(t);
  await button(seed.page, "任务路线").click();
  await button(seed.page, "筛选论文摘要").click();
  await button(seed.page, "从素材补齐").click();
  await button(seed.page, "载入示例字幕").click();
  await button(seed.page, "保存并补齐步骤").click();
  await seed.page.locator("[data-announcement]").filter({ hasText: /资产已保存并补齐/ }).waitFor({ state: "attached" });
  await button(seed.page, "保存路线").click();
  await seed.page.locator("[data-announcement]").filter({ hasText: /路线已保存/ }).waitFor({ state: "attached" });
  await button(seed.page, /^变更/).click();
  const download = seed.page.waitForEvent("download");
  await button(seed.page, "备份工作区").click();
  const backup = await readFile(await (await download).path());
  assert.match(backup.toString("utf8"), /galaxy-workbench\/v1/);

  const { page, errors } = await open(t);
  await button(page, /^变更/).click();
  await page.getByText("恢复备份", { exact: true }).click();
  const chooser = page.locator('[data-file="backup"]');
  const upload = (name, buffer) => chooser.setInputFiles({ name, buffer, mimeType: "application/json" });
  await upload("workspace.json", backup);
  await page.getByText(/备份含 51 项资产、1 条路线/).waitFor();
  await button(page, "确认恢复备份").click();
  await page.locator("[data-announcement]").filter({ hasText: /工作区已恢复/ }).waitFor({ state: "attached" });
  await upload("invalid.json", Buffer.from('{"format":"galaxy-workbench/v1","workspace":[]}', "utf8"));
  await page.getByRole("alert").filter({ hasText: "工作区文件结构不完整" }).waitFor();
  await page.locator(".gw-list [data-action=reopen-route]").click();
  await button(page, "查看任务卡").click();
  assert.match(await page.getByRole("textbox", { name: "可复制任务卡" }).inputValue(), /00:01:17/);
  assert.deepEqual([...seed.errors, ...errors], []);
});

test("窄屏可用键盘直达搜索结果，减少动效时缺项仍有提示", { skip: baseline }, async t => {
  const { page, errors } = await open(t, { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });
  const search = page.locator("#gw-query");
  await search.fill("论文 综述");
  await search.press("ArrowDown");
  assert.equal(await page.locator("[data-search-results] button").first().evaluate(el => el === document.activeElement), true);
  await snapshot(page, "v4-360-search");
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: "文献综述流程" }).waitFor();
  await button(page, "任务路线").click();
  await button(page, "筛选论文摘要").click();
  assert.equal(await page.locator(".gw-node.is-gap").count(), 1);
  await page.setViewportSize({ width: 320, height: 740 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await snapshot(page, "v4-320-route");
  await page.setViewportSize({ width: 320, height: 640 });
  for (const label of ["收藏夹", "导入", "沉浸星图", "变更"]) {
    const bounds = await button(page, label).boundingBox();
    assert.ok(bounds.width >= 40 && bounds.height >= 40, label + " 的点击区至少为 40 × 40");
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  const gapAction = await button(page, "从素材补齐").boundingBox();
  assert.ok(gapAction.y + gapAction.height <= 640, "补齐入口在短屏首屏完整可见");
  await snapshot(page, "v4-320x640-route");
  assert.deepEqual(errors, []);
});

test("短触屏保存草稿时，校验原因留在当前保存动作旁", { skip: baseline }, async t => {
  const { page, errors } = await open(t, { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
  await button(page, "试一条路线").click();
  await button(page, "从素材补齐").click();
  await button(page, "载入示例字幕").click();
  await page.getByLabel("保存为").selectOption("Skill 草稿");
  await page.getByLabel("Skill 调用名").fill("Bad Name");
  await button(page, "确认保存").click();
  const notice = page.locator(".gw-draft-footer").getByRole("alert");
  await notice.filter({ hasText: /小写字母/ }).waitFor();
  const box = await notice.boundingBox();
  assert.ok(box.y >= 0 && box.y + box.height <= 640, "保存失败后可直接看到原因");
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await snapshot(page, "v4-320-draft-error-after");
  assert.deepEqual(errors, []);
});

test("立体星图可推拉、暂停，图形上下文丢失后仍能搜索", { skip: baseline }, async t => {
  const { page, errors } = await open(t, {graphics:true, reducedMotion: "no-preference" });
  const scene = page.locator(".gw-space");
  await page.locator('.gw-stage[data-space="ready"]').waitFor();
  await page.waitForFunction(() => document.querySelector(".gw-space").dataset.objects === "7");
  const before = await scene.getAttribute("data-camera");
  await button(page, "拉近星系").click();
  await page.waitForFunction(value => Number(document.querySelector(".gw-space").dataset.camera.split(",")[2]) < Number(value.split(",")[2]) - 2, before);
  const stage = await page.locator(".gw-stage").boundingBox();
  const points = await page.locator(".gw-node:not(.is-leaving)").evaluateAll(nodes => nodes.map(node => {
    const box = node.getBoundingClientRect(); return { x: box.x, right: box.right, y: box.y, bottom: box.bottom };
  }));
  assert.ok(points.every(box => box.x >= stage.x - 1 && box.right <= stage.x + stage.width + 1 && box.y >= stage.y - 1 && box.bottom <= stage.y + stage.height + 1));
  await button(page, "暂停星空动效").click();
  // Slow CPU renderers may still have a transition frame queued after pause.
  // Observe actual frame silence rather than assuming a fixed draw duration.
  let paused=await scene.getAttribute("data-frames"),quietSince=Date.now();
  const stopBy=Date.now()+15000;
  while(Date.now()<stopBy){
    await page.waitForTimeout(200);
    const current=await scene.getAttribute("data-frames");
    if(current!==paused){paused=current;quietSince=Date.now();}
    if(Date.now()-quietSince>=2000)break;
  }
  assert.ok(Date.now()-quietSince>=2000,"Paused scene must stop producing frames");
  await page.waitForTimeout(180);
  assert.equal(await scene.getAttribute("data-frames"), paused);
  await button(page, "继续星空动效").click();
  await page.waitForFunction(value => document.querySelector(".gw-space").dataset.frames !== value, paused);
  await scene.evaluate(canvas => canvas.getContext("webgl2").getExtension("WEBGL_lose_context").loseContext());
  await page.locator('.gw-stage[data-space="fallback"]').waitFor();
  assert.equal(await scene.isVisible(), false);
  await page.locator("#gw-query").fill("文献综述");
  await page.locator("[data-search-results]").getByRole("button", { name: /文献综述流程/ }).click();
  await page.getByRole("heading", { name: "文献综述流程" }).waitFor();
  assert.deepEqual(errors, []);
});

test("快速切换星图与路线时，旧节点和连线及时退场", { skip: baseline }, async t => {
  const { page, errors } = await open(t, {graphics:true, reducedMotion: "no-preference" });
  await button(page, "任务路线").click();
  await button(page, "拾取物存读档").click();
  await page.locator(".gw-node[data-node='route@save-game']").waitFor();
  for (let count = 0; count < 6; count++) {
    await button(page, "星图").click();
    await button(page, "任务路线").click();
  }
  await button(page, "星图").click();
  await page.waitForFunction(() => !document.querySelector(".gw-node[data-node^='route@']"));
  assert.equal(await page.locator(".gw-edge").count(), 6);
  assert.deepEqual(errors, []);
});

test("展开的子类从被点击的父类出现，收起回到原来的星区位置", { skip: baseline }, async t => {
  const { page, errors } = await open(t, {graphics:true, reducedMotion: "no-preference" });
  const points = await page.evaluate(() => {
    const locate = (id) => {
      const box = document.querySelector(`[data-node="${id}"] .gw-node-marker`).getBoundingClientRect();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const parent = locate("software");
    document.querySelector('[data-node="software"]').click();
    return { parent, child: locate("requirements") };
  });
  assert.ok(Math.hypot(points.parent.x - points.child.x, points.parent.y - points.child.y) < 4, JSON.stringify(points));
  await page.waitForFunction(() => !document.querySelector(".gw-node.is-leaving"));
  if(softwareRenderer){
    // Keyboard activation keeps pointer parallax from chasing a CPU-rendered target.
    await page.locator('[data-node="software"]').focus();
    await page.keyboard.press("Enter");
  }else await page.locator('[data-node="software"]').click();
  await page.getByRole("heading", { name: "我的技能库" }).waitFor();
  try {
  await page.waitForFunction(expected => {
    const box = document.querySelector('[data-node="software"] .gw-node-marker').getBoundingClientRect();
    return Math.hypot(box.x + box.width / 2 - expected.x, box.y + box.height / 2 - expected.y) < 2;
  }, points.parent);
  }catch(error){
    console.log('RESTORE_DIAGNOSTIC',JSON.stringify(await page.evaluate(expected=>{
      const b=document.querySelector('[data-node="software"]'),m=b.querySelector('.gw-node-marker').getBoundingClientRect(),p=document.querySelector('.gw-crumbs').getBoundingClientRect();
      return {expected,actual:{x:m.x+m.width/2,y:m.y+m.height/2},buttonStyle:b.getAttribute('style'),path:{top:p.top,bottom:p.bottom},stageHeight:document.querySelector('.gw-stage').clientHeight};
    },points.parent)));
    throw error;
  }
  assert.deepEqual(errors, []);
});

async function createClassThroughUI(page,label,{parent,symbol}={}) {
  await page.locator('#gw-class-name').fill(label);
  if(parent!==undefined) await page.locator('#gw-class-parent').selectOption(parent);
  if(symbol) {
    const choice=page.locator(`input[name='classification-symbol'][value='${symbol}']`);
    if(!await choice.isVisible())await page.getByText('其他造型',{exact:true}).click();
    await choice.check();
  }
  await button(page,'创建分类').click();
  await page.getByRole('heading',{name:label,exact:true}).waitFor();
  return page.locator('[data-action="edit-classification"]').getAttribute('data-value');
}

async function classificationRecord(page) {
  return page.evaluate(async()=>{
    const {openWorkspace}=await import('./workspace.mjs');
    return (await (await openWorkspace()).read()).workspace;
  });
}

test('分类可逐级新建、改名和移动，长路径搜索与图标跨刷新保持', {skip:baseline}, async t=>{
  const {page,errors}=await open(t,{viewport:{width:1440,height:900}});
  await button(page,'整理分类').click();
  await button(page,'新建分类').click();
  const root=await createClassThroughUI(page,'机器人与空间智能',{parent:'',symbol:'orrery'});
  await button(page,'新增下级').click();
  const child=await createClassThroughUI(page,'视觉导航');
  await button(page,'新增下级').click();
  const leaf=await createClassThroughUI(page,'实机验证');
  await button(page,'编辑分类').click();
  assert.equal(await page.locator(`#gw-class-parent option[value='${leaf}']`).count(),0);
  await page.locator('#gw-class-name').fill('定位与避障验证');
  await page.locator('#gw-class-description').fill('整理实机定位、避障与回归的可复用步骤。');
  await page.locator('#gw-class-parent').selectOption('science');
  await button(page,'保存更改').click();
  await page.getByRole('heading',{name:'定位与避障验证',exact:true}).waitFor();
  await button(page,'在星图查看').click();
  assert.match(await page.locator('.gw-crumbs').innerText(),/科研与数据.*定位与避障验证/s);
  assert.equal(await page.locator(`.gw-node.is-focus[data-node='${leaf}']`).count(),1);
  await page.locator('#gw-query').fill('定位避障');
  await page.locator('.gw-class-matches button[data-action="open-classification-map"]').first().waitFor();
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.value),leaf);
  await page.keyboard.press('Enter');
  await page.getByRole('heading',{name:'定位与避障验证',exact:true}).waitFor();
  await page.reload();
  await button(page,'整理分类').click();
  const classificationQuery=page.locator('#gw-class-query');
  const originalInput=await classificationQuery.elementHandle();
  await classificationQuery.pressSequentially('定位避障');
  assert.equal(await originalInput.evaluate(el=>el===document.getElementById('gw-class-query')),true);
  await originalInput.dispose();
  const row=page.locator('.gw-class-list button').filter({hasText:'定位与避障验证'});
  await row.waitFor();
  assert.match(await row.innerText(),/科研与数据/);
  assert.ok((await row.locator('img').getAttribute('src')).includes('orrery'));
  await row.click();
  await button(page,'编辑分类').click();
  await page.locator('#gw-class-name').fill('文献检索与综述');
  await button(page,'保存更改').click();
  await page.getByRole('alert').filter({hasText:/同名/}).waitFor();
  const workspace=await classificationRecord(page);
  assert.equal(workspace.taxonomy.find(n=>n.id===leaf).label,'定位与避障验证');
  assert.equal(workspace.taxonomy.find(n=>n.id===child).parent,root);
  assert.deepEqual(errors,[]);
});

test('批量归类有数量反馈，变更记录可跨刷新撤销，空分类能归档恢复', {skip:baseline}, async t=>{
  const {page,errors}=await open(t,{viewport:{width:1440,height:900}});
  const before=await classificationRecord(page);
  await button(page,'整理分类').click();
  await button(page,'新建分类').click();
  const target=await createClassThroughUI(page,'本周学习');
  await button(page,'整理资产').click();
  const assetQuery=page.locator('#gw-class-asset-query'), inputHandle=await assetQuery.elementHandle();
  await assetQuery.pressSequentially('验证');
  assert.equal(await inputHandle.evaluate(el=>el===document.getElementById('gw-class-asset-query')),true);
  await inputHandle.dispose();
  await assetQuery.fill('');
  const inputs=page.locator('[data-class-asset]');
  const ids=[await inputs.nth(0).getAttribute('data-class-asset'),await inputs.nth(1).getAttribute('data-class-asset')];
  await inputs.nth(0).check();
  await inputs.nth(1).check();
  assert.equal(await page.locator('[data-class-selection-count]').innerText(),'已选 2 项');
  await button(page,'移动 2 项').click();
  await page.locator('.gw-class-notice').filter({hasText:/2 项/}).waitFor();
  const moved=await classificationRecord(page);
  for(const id of ids) {
    assert.equal(moved.assets.find(a=>a.id===id).group,target);
    assert.deepEqual(moved.assets.find(a=>a.id===id).versions,before.assets.find(a=>a.id===id).versions);
  }
  await page.reload();
  await button(page,/^变更/).click();
  await button(page,'撤销归类').click();
  await page.locator('[data-announcement]').filter({hasText:/已撤销 2 项/}).waitFor({state:'attached'});
  const restored=await classificationRecord(page);
  ids.forEach(id=>assert.equal(restored.assets.find(a=>a.id===id).group,before.assets.find(a=>a.id===id).group));
  assert.equal(await button(page,'撤销归类').count(),0);
  await button(page,'星图').click();
  await button(page,'整理分类').click();
  await page.locator('#gw-class-query').fill('本周学习');
  await page.locator('.gw-class-list button').filter({hasText:'本周学习'}).click();
  await button(page,'编辑分类').click();
  await button(page,'归档空分类').click();
  await page.getByRole('heading',{name:'分类目录',exact:true}).waitFor();
  await page.getByText('已归档分类 · 1',{exact:true}).click();
  await button(page,'恢复').click();
  await page.getByRole('heading',{name:'本周学习',exact:true}).waitFor();
  assert.deepEqual(errors,[]);
});

test('大量分类可分页到达，手机能编辑图标，新分类贯通素材与目录导入', {skip:baseline}, async t=>{
  const {page,errors}=await open(t,{viewport:{width:390,height:844}});
  const added=await page.evaluate(async()=>{
    const {saveClassification}=await import('./taxonomy.mjs');
    const {openWorkspace}=await import('./workspace.mjs');
    const store=await openWorkspace(),record=await store.read();
    const ids=Array.from({length:16},(_,i)=>saveClassification(record.workspace,{label:'自选专题 '+(i+1),parent:'',symbol:'armillary'}).id);
    await store.write(record.workspace,record.revision);
    return ids;
  });
  await page.reload();
  const paging=page.getByRole('navigation',{name:'星图分组浏览'});
  await paging.waitFor();
  const reached=new Set();
  while(true) {
    const ids=await page.locator('.gw-node[data-action="browse-node"]:not(.is-focus)').evaluateAll(nodes=>nodes.map(n=>n.dataset.node));
    ids.forEach(id=>reached.add(id));
    const next=paging.getByRole('button',{name:'下一组',exact:true});
    if(await next.isDisabled())break;
    await next.click();
  }
  for(const id of added)assert.ok(reached.has(id),id);
  const previousPage=await paging.innerText();
  await page.locator(`.gw-node[data-node='${added.at(-1)}']`).click();
  await page.locator(`.gw-node.is-focus[data-node='${added.at(-1)}']`).click();
  await page.getByRole('heading',{name:'我的技能库',exact:true}).waitFor();
  assert.equal(await paging.innerText(),previousPage);
  await page.locator(`.gw-node[data-node='${added.at(-1)}']`).click();
  await button(page,'新增下级').click();
  await page.locator('#gw-class-name').fill('来自视频的整理流程');
  const ornament=page.locator('input[name="classification-symbol"][value="astrolabe"]');
  if(!await ornament.isVisible())await page.getByText('其他造型',{exact:true}).click();
  await ornament.check();
  await page.screenshot({path:join(artifacts,'classification-editor-390.png'),fullPage:true});
  const leaf=await createClassThroughUI(page,'来自视频的整理流程');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await button(page,'素材提取').click();
  await button(page,'载入示例字幕').click();
  await page.getByRole('textbox',{name:'名称',exact:true}).fill('新专题的文献筛选提示词');
  await page.getByLabel('归入分类').selectOption(leaf);
  await button(page,'确认保存').click();
  await page.getByRole('heading',{name:'新专题的文献筛选提示词',exact:true}).waitFor();
  await page.getByText('调整分类和标签',{exact:true}).click();
  assert.equal(await page.getByLabel('所属分类').inputValue(),leaf);
  await button(page,'管理分类').click();
  await button(page,'在星图查看').click();
  await button(page,'新增下级').click();
  const empty=await createClassThroughUI(page,'目录导入');
  await button(page,'在星图查看').click();
  await button(page,'导入目录').click();
  assert.equal(await page.locator('#gw-folder-group').inputValue(),empty);
  assert.match(await page.locator(`#gw-folder-group option[value='${leaf}']`).innerText(),/自选专题 16.*来自视频/);
  await page.setViewportSize({width:320,height:640});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(errors,[]);
});

test('从另一个空分类进入导入页时，复用预览按当前显示的分类入库', {skip:baseline}, async t=>{
  const {page,errors}=await open(t);
  await button(page,'整理分类').click();
  await button(page,'新建分类').click();
  const destination=await createClassThroughUI(page,'新的导入专题');
  await button(page,'在星图查看').click();
  await button(page,'导入目录').click();
  await page.locator('#gw-folder-group').selectOption('papers');
  await page.getByLabel('来源名称（可选）').fill('跨页面预览');
  await page.locator('[data-file="directory"]').setInputFiles(join(materialFixtures,'project-a','workbench'));
  await page.getByText('预览已就绪',{exact:true}).waitFor();
  await button(page,'星图').click();
  await page.getByRole('heading',{name:'新的导入专题',exact:true}).waitFor();
  await button(page,'导入目录').click();
  assert.equal(await page.locator('#gw-folder-group').inputValue(),destination);
  await button(page,'确认导入').click();
  await page.getByText(/已导入 · 新增 2/).first().waitFor();
  const workspace=await classificationRecord(page);
  const imported=workspace.assets.filter(a=>a.source.label==='跨页面预览');
  assert.equal(imported.length,2);
  assert.ok(imported.every(a=>a.group===destination),'入库目标应与当前显示一致');
  assert.deepEqual(errors,[]);
});

test('分类目录恢复失败和变更页失效撤销都有可见的纠正原因', {skip:baseline}, async t=>{
  const {page,errors}=await open(t);
  await button(page,'整理分类').click();
  await button(page,'新建分类').click();
  const parent=await createClassThroughUI(page,'专题父');
  await button(page,'新增下级').click();
  await createClassThroughUI(page,'专题子');
  await button(page,'编辑分类').click();await button(page,'归档空分类').click();
  await button(page,'编辑分类').click();await button(page,'归档空分类').click();
  await page.getByText('已归档分类 · 2',{exact:true}).click();
  await page.locator('.gw-class-archive li').filter({hasText:'专题子'}).getByRole('button',{name:'恢复',exact:true}).click();
  await page.getByRole('alert').filter({hasText:/请先恢复上级分类/}).waitFor();
  await page.locator('.gw-class-archive li').filter({hasText:'专题父'}).getByRole('button',{name:'恢复',exact:true}).click();
  await page.getByRole('heading',{name:'专题父',exact:true}).waitFor();
  await button(page,'整理资产').click();
  const checkbox=page.locator('[data-class-asset]').first();
  const assetId=await checkbox.getAttribute('data-class-asset');
  await checkbox.check();await button(page,'移动 1 项').click();
  await page.locator('.gw-class-notice').filter({hasText:'已将 1 项'}).waitFor();
  await button(page,'完成').click();
  await page.locator(`[data-action="open-asset"][data-value='${assetId}']`).click();
  await page.getByText('调整分类和标签',{exact:true}).click();
  await page.getByLabel('所属分类').selectOption('imports');
  await button(page,'应用分类').click();
  await button(page,/^变更/).click();
  await button(page,'撤销归类').click();
  await page.getByRole('alert').filter({hasText:/部分资产的分类已经改变/}).waitFor();
  assert.equal((await classificationRecord(page)).assets.find(a=>a.id===assetId).group,'imports');
  assert.deepEqual(errors,[]);
});


test('默认目录色签可预览和保存，明确选择的天文造型刷新后保留', {skip:baseline},async t=>{
  const {page,errors}=await open(t);
  const row=page.locator('.gw-panel [data-action="browse-node"][data-value="software"]');
  assert.match(await row.locator('img').getAttribute('src'),/folder-a8b6ff-icon\.png\?v=[a-f0-9]{12}$/);
  await row.click();await button(page,'整理分类').click();await button(page,'编辑分类').click();
  await page.getByLabel('星区颜色 冰青',{exact:true}).check();
  assert.match(await page.locator('.gw-class-default-symbol img').getAttribute('src'),/folder-90e9ed-icon\.png/);
  await button(page,'保存更改').click();
  const savedColor=page.locator('.gw-class-heading img[src*="folder-90e9ed-icon.png"]');
  await savedColor.waitFor();
  assert.match(await savedColor.getAttribute('src'),/folder-90e9ed-icon\.png/);
  await button(page,'编辑分类').click();await page.getByText('其他造型',{exact:true}).click();
  await page.locator('[name="classification-symbol"][value="orion"]').check();
  await button(page,'保存更改').click();
  await page.locator('.gw-class-heading [data-symbol="orion"]').waitFor();
  await page.reload();
  await page.getByRole('heading',{name:'我的技能库',exact:true}).waitFor();
  const restored=page.locator('.gw-panel [data-action="browse-node"][data-value="software"]');
  assert.equal(await restored.locator('[data-symbol="orion"]').count(),1);
  const w=await classificationRecord(page);
  assert.equal(w.taxonomy.find(n=>n.id==='software').iconPinned,true);
  assert.deepEqual(errors,[]);
});

test('星图中的立体图标避开路径导航，较矮桌面仍能逐级展开', {skip:baseline},async t=>{
  const {page,errors}=await open(t, {graphics:true,viewport:{width:1280,height:720}});
  await page.locator('.gw-panel [data-value="software"]').click();
  await page.locator('.gw-panel [data-value="requirements"]').click();
  await page.screenshot({path:join(artifacts,'icons-breadcrumb-regression.png')});
  const overlaps=await page.evaluate(()=>{
    const path=document.querySelector('.gw-crumbs').getBoundingClientRect();
    return [...document.querySelectorAll('.gw-node:not(.is-leaving) .gw-node-marker')].filter(el=>{
      const b=el.getBoundingClientRect();return b.top<path.bottom+6&&b.bottom>path.top&&b.left<path.right&&b.right>path.left;
    }).map(el=>el.closest('button').getAttribute('aria-label'));
  });
  assert.deepEqual(overlaps,[]);
  await page.locator('.gw-panel [data-value="brainstorming"]').click();
  await page.getByRole('heading',{name:'需求澄清',exact:true}).waitFor();
  assert.deepEqual(errors,[]);
});

test('手机长路径下七个下级目录保留独立位置且都可点击', {skip:baseline},async t=>{
  const {page,errors}=await open(t, {graphics:true,viewport:{width:360,height:844}});
  const fixture=await page.evaluate(async()=>{
    const {openWorkspace}=await import('./workspace.mjs'),{saveClassification}=await import('./taxonomy.mjs');
    const db=await openWorkspace(),r=await db.read(),parents=[];
    let parent='';
    for(const label of ['多模态机器人视觉导航与复杂场景的个人工作流程专题','长文档视频教程与实机验证资料的分类管理和整理','从参考材料提取到可复用技能的完整方法与运行记录','跨项目长期维护与多人协作的完整知识档案分类']){
      const n=saveClassification(r.workspace,{label,parent});parents.push(n.id);parent=n.id;
    }
    const children=Array.from({length:7},(_,i)=>saveClassification(r.workspace,{label:'观测专题 '+(i+1),parent}).id);
    await db.write(r.workspace,r.revision);return {parents,children};
  });
  await page.reload();await page.getByRole('heading',{name:'我的技能库',exact:true}).waitFor();
  for(const id of fixture.parents)await page.locator(`.gw-panel [data-action="browse-node"][data-value="${id}"]`).click();
  await page.locator('.gw-stage').scrollIntoViewIfNeeded();
  await page.screenshot({path:join(artifacts,'icons-long-path-360.png')});
  const overlap=await page.evaluate(()=>{
    const nodes=[...document.querySelectorAll('.gw-node:not(.is-leaving)')].map(el=>({id:el.dataset.node,b:el.querySelector('.gw-node-marker').getBoundingClientRect()}));
    const collisions=[];
    nodes.forEach((a,i)=>nodes.slice(i+1).forEach(c=>{if(a.b.left<c.b.right+2&&a.b.right>c.b.left-2&&a.b.top<c.b.bottom+2&&a.b.bottom>c.b.top-2)collisions.push([a.id,c.id]);}));
    return collisions;
  });
  assert.deepEqual(overlap,[]);
  for(const [i,id]of fixture.children.entries()){
    await page.locator(`.gw-node[data-node="${id}"]`).click();
    await page.getByRole('heading',{name:'观测专题 '+(i+1),exact:true}).waitFor();
    await page.locator(`.gw-node.is-focus[data-node="${id}"]`).click();
    await page.locator(`.gw-node.is-focus[data-node="${fixture.parents.at(-1)}"]`).waitFor();
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(errors,[]);
});

test('星系主体由三维密度形成，不含发光照片或尘埃照片面片', {skip:baseline},async t=>{
  const {page,errors}=await open(t);
  const result=await page.evaluate(async()=>{
    const {createCosmicVolume}=await import('./cosmic-structure.mjs');
    let seed=763;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const galaxy=createCosmicVolume(random,800,true);galaxy.setResolution(1371);await galaxy.ready;
    let photoPlanes=0,volumes=0,deepTextures=0;
    galaxy.group.traverse(o=>{
      if(o.isMesh&&o.geometry.type==='PlaneGeometry')photoPlanes++;
      for(const u of Object.values(o.material?.uniforms||{}))if(u.value?.isData3DTexture){deepTextures++;if(u.value.image.depth>8)volumes++;}
    });
    const quality=galaxy.group.userData.quality,resolutions=galaxy.group.children.filter(o=>o.isPoints).map(o=>o.material.uniforms.resolution.value);galaxy.dispose?.();return {photoPlanes,volumes,deepTextures,quality,resolutions};
  });
  assert.equal(result.photoPlanes,0,'Dominant light and dust must not be photograph planes');
  assert.ok(result.volumes>0,'Expected actual 3D density texture');
  assert.equal(result.quality,'worker','Expensive density generation must leave the UI thread');
  assert.ok(result.resolutions.length>=4&&result.resolutions.every(r=>r===1371),'Late stars inherit the latest viewport resolution');
  assert.deepEqual(errors,[]);
});


test('星系观察在缓存页面恢复后仍可切换视角', {skip:baseline,timeout:40000},async t=>{
  const context=await browser.newContext({...renderOptions,viewport:{width:960,height:800},reducedMotion:'reduce'});
  t.after(()=>context.close());const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/galaxy-lab.html');
  await page.locator('body[data-structure="complete"]').waitFor({timeout:20000});
  const previous=await page.locator('canvas').getAttribute('data-frames');
  await page.evaluate(()=>{
    window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
  });
  await page.waitForFunction(n=>Number(document.querySelector('canvas').dataset.frames)>n,Number(previous));
  const restored=Number(await page.locator('canvas').getAttribute('data-frames'));
  await button(page,'侧面').click();
  await page.waitForFunction(n=>document.body.dataset.view==='edge-on'&&Number(document.querySelector('canvas').dataset.frames)>n,restored);
  assert.equal(await page.locator('canvas').getAttribute('data-quality'),'worker');
  assert.deepEqual(errors,[]);
});

test('参考照片加载失败仍生成可观察的三维星系', {skip:baseline,timeout:40000},async t=>{
  const context=await browser.newContext({...renderOptions,viewport:{width:390,height:844},reducedMotion:'reduce'});
  t.after(()=>context.close());const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/assets/cosmos/m101-optical.jpg',route=>route.abort());
  await page.goto(origin+'/galaxy-lab.html');
  await page.locator('body[data-structure="complete"]').waitFor({timeout:20000});
  assert.equal(await page.locator('canvas').getAttribute('data-source'),'procedural');
  assert.equal(await page.locator('canvas').getAttribute('data-quality'),'worker');
  assert.equal(await page.locator('canvas').getAttribute('data-volume'),'128,48,128');
  assert.ok(Number(await page.locator('canvas').getAttribute('data-stars'))>30000);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await button(page,'侧面').click();await button(page,'尘埃遮挡').click();
  assert.equal(await page.locator('body').getAttribute('data-dust'),'false');
  assert.deepEqual(errors,[]);
});

test('银河以多尺度粒子为发光主体，保留真正的三维尘埃而无连续发光盒', {skip:baseline,timeout:40000},async t=>{
  const {page,errors}=await open(t);
  const result=await page.evaluate(async()=>{
    const {createCosmicVolume}=await import('./cosmic-structure.mjs');let n=771;
    const galaxy=createCosmicVolume(()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296),1000,true);
    await galaxy.ready;const result={points:0,glowingSurfaces:0,layers:[],minY:Infinity,maxY:-Infinity};
    galaxy.group.traverse(o=>{
      if(o.isMesh&&o.material?.fragmentShader?.includes('radiance'))result.glowingSurfaces++;
      if(o.isPoints){result.points+=o.geometry.attributes.position.count;result.layers.push(o.name);
        const p=o.geometry.attributes.position.array;for(let i=1;i<p.length;i+=3){result.minY=Math.min(result.minY,p[i]);result.maxY=Math.max(result.maxY,p[i]);}}
    });galaxy.dispose();return result;
  });
  assert.equal(result.glowingSurfaces,0,'The star-cloud must be made from actual particles, not a glowing continuous surface');
  assert.ok(result.points>=100000&&result.points<=180000,'Compact star budget must be visible and bounded');
  assert.ok(result.minY<-4&&result.maxY>4,'Stellar populations need physical vertical depth');
  assert.deepEqual(errors,[]);
});

test('沉浸星图可以逐级浏览并用 Escape 回到工作台', {skip:baseline},async t=>{
  const {page,errors}=await open(t, {graphics:true,viewport:{width:1440,height:900}});
  await button(page,'沉浸星图').click();
  await page.locator('#galaxy-workbench[data-presentation="true"]').waitFor();
  assert.equal(await page.locator('.gw-panel').isVisible(),false);
  await page.getByRole('button',{name:'软件工程，21',exact:true}).click();
  await page.getByRole('button',{name:'需求与设计，5',exact:true}).click();
  await page.keyboard.press('Escape');
  await page.getByRole('heading',{name:'需求与设计',exact:true}).waitFor();
  assert.equal(await page.locator('.gw-panel').isVisible(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(errors,[]);
});

test('展示链接直接按 Escape 可退出，分组的全部列表会展开工作台', {skip:baseline},async t=>{
 const {page,errors}=await open(t,{viewport:{width:1440,height:900}});
 await page.goto(origin+'/?view=galaxy');await page.locator('#galaxy-workbench[data-presentation="true"]').waitFor();
 await page.keyboard.press('Escape');await page.getByRole('heading',{name:'我的技能库',exact:true}).waitFor();
 await page.evaluate(async()=>{
   const {openWorkspace}=await import('./workspace.mjs'),{saveClassification}=await import('./taxonomy.mjs');
   const db=await openWorkspace(),r=await db.read();for(let n=0;n<5;n++)saveClassification(r.workspace,{label:'额外工作流 '+n,parent:'software'});await db.write(r.workspace,r.revision);
 });
 await page.reload();await page.getByRole('button',{name:'返回工作台',exact:true}).waitFor();
 await page.getByRole('button',{name:'软件工程，21',exact:true}).click();
 await button(page,'全部列表').click();await page.getByRole('heading',{name:'软件工程',exact:true}).waitFor();
 assert.equal(await page.locator('.gw-panel').isVisible(),true);assert.deepEqual(errors,[]);
});

test('真实导入的 Prompt 包显示参考清单，刷新后仍能找回', {skip:baseline},async t=>{
 const {page,errors}=await open(t);await button(page,'导入目录').click();await page.getByLabel('目录内容').selectOption('Prompt');
 await page.locator('[data-file="directory"]').setInputFiles(join(materialFixtures,'packaged-prompts'));
 await page.getByText('预览已就绪',{exact:true}).waitFor();assert.match(await page.locator('.gw-panel').innerText(),/新增 1/);
 await button(page,'确认导入').click();await page.getByText(/已导入 · 新增 1/).first().waitFor();
 await page.locator('#gw-query').fill('深空参考镜头');await page.locator('[data-search-results]').getByRole('button',{name:/深空参考镜头/}).click();
 await page.getByText('包内参考与文件 · 2',{exact:true}).click();assert.match(await page.locator('.gw-package-files').innerText(),/references\/拍摄说明.txt/);
 await page.reload();await page.locator('#gw-query').fill('深空参考镜头');await page.locator('[data-search-results]').getByRole('button',{name:/深空参考镜头/}).click();
 await page.getByText('包内参考与文件 · 2',{exact:true}).click();assert.equal(await page.locator('.gw-package-files li').count(),2);assert.deepEqual(errors,[]);
});

test('星云缩小时未分辨粒子按投影面积衰减，避免窄屏叠成白块', {skip:baseline,timeout:40000},async t=>{
 const {page,errors}=await open(t);const result=await page.evaluate(async()=>{
   const THREE=await import('./vendor/three/three.module.js'),{createVolumeOptics,createStellarField}=await import('./galaxy-volume.mjs');
   const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});renderer.setSize(64,64);renderer.setClearColor(0,1);
   const scene=new THREE.Scene(),group=new THREE.Group(),camera=new THREE.PerspectiveCamera(40,1,.1,100);camera.position.z=10;scene.add(group);
   const optics=createVolumeOptics(group,{data:new Uint8Array(8*8*8*4),dimensions:[8,8,8]});
   const field=createStellarField([0,0,0],[1,1,1],[.04],[.8],100,optics);group.add(field);
   function light(scale){group.scale.setScalar(scale);renderer.render(scene,camera);const gl=renderer.getContext(),p=new Uint8Array(64*64*4);gl.readPixels(0,0,64,64,gl.RGBA,gl.UNSIGNED_BYTE,p);let total=0;for(let i=0;i<p.length;i+=4)total+=p[i]+p[i+1]+p[i+2];return total;}
   const full=light(1),small=light(.4);field.geometry.dispose();field.material.dispose();optics.dispose();renderer.dispose();return {full,small};
 });assert.ok(result.full>0);assert.ok(result.small>0&&result.small<result.full*.35,JSON.stringify(result));assert.deepEqual(errors,[]);
});

test('在空白星图拖动或点击后 Escape 仍可返回工作台', {skip:baseline},async t=>{
 const {page,errors}=await open(t);await button(page,'沉浸星图').click();
 await page.locator('.gw-stage').click({position:{x:12,y:12}});await page.keyboard.press('Escape');
 assert.equal(await page.locator('#galaxy-workbench').getAttribute('data-presentation'),'false');
 await page.getByRole('heading',{name:'我的技能库',exact:true}).waitFor();assert.deepEqual(errors,[]);
});

test('沉浸入口可以滚动阅读图鉴，从展览直接进入任务路线', { skip: baseline }, async t => {
  const { page, errors } = await open(t, { reducedMotion: 'no-preference' });
  await page.goto(origin + '/?view=galaxy');
  await page.getByRole('heading', { name: 'Galaxy Eternal', exact: true }).waitFor();
  const section = page.getByRole('heading', { name: 'ARMILLARY', exact: true });
  await section.scrollIntoViewIfNeeded();
  await page.locator('.gw-exhibit-heading[data-visible="true"]').filter({ has: section }).waitFor();
  const figure = page.locator('.gw-exhibit-armillary > figure');
  await figure.scrollIntoViewIfNeeded();
  await page.locator('.gw-exhibit-armillary > figure[data-visible="true"]').waitFor();
  assert.equal(await figure.locator("img").evaluate(image => image.decode().then(() => image.naturalWidth)), 480);
  const workflow = page.getByRole('heading', { name: 'WORKFLOWS', exact: true });
  await workflow.scrollIntoViewIfNeeded();
  await button(page, '规划一条任务路线').click();
  assert.equal(await page.locator('.gw-exhibit').isVisible(), false);
  assert.equal(await page.locator('.gw-panel').isVisible(), true);
  await page.locator('#gw-task').waitFor();
  assert.deepEqual(errors, []);
});


test("天文器具按钮使用本地图标，素材页可直达收藏并以实际位置在星图上导航", {skip:baseline}, async t => {
  const {page,errors} = await open(t);
  const navIcons = new Map([
    ["map","galaxy-ring"],["route","compass-route"],["extract","lens-extract"],
    ["search","spyglass-search"],["bookmark","bookmark-star"],["import","reliquary-import"],["history","hourglass-history"],
  ]);
  for (const [role,name] of navIcons) {
    const icon = page.locator(`.gw-header [data-icon="${role}"] img, .gw-search [data-icon="${role}"] img`);
    assert.ok((await icon.getAttribute("src")).includes(name + "-icon.png"));
    assert.equal(await icon.evaluate(image => image.decode().then(() => image.naturalWidth)),112);
  }
  await button(page,"变更").click();
  const backup = page.locator('.gw-panel [data-action="backup-workspace"] img');
  assert.ok((await backup.getAttribute("src")).includes("vault-export-icon.png"));
  await button(page,"素材提取").click();
  await button(page,"收藏夹").click();
  await page.getByRole("heading",{name:"已收藏",exact:true}).waitFor();
  assert.equal(await button(page,"收藏夹").getAttribute("aria-pressed"),"true");
  await button(page,"收藏夹").click();
  await page.getByRole("heading",{name:"我的技能库",exact:true}).waitFor({timeout:3000});
  assert.equal(await button(page,"收藏夹").getAttribute("aria-pressed"),"false");

  const nodes = page.locator(".gw-marks .gw-node:not(.is-leaving)");
  const points = await nodes.evaluateAll(buttons => buttons.map(button => {
    const r=button.querySelector(".gw-node-marker").getBoundingClientRect();
    return {id:button.dataset.node,x:r.left+r.width/2,y:r.top+r.height/2};
  }));
  const start=points.reduce((left,point)=>point.x<left.x?point:left);
  const target=points.filter(point=>point.x>start.x)
    .sort((a,b)=>a.x+2*Math.abs(a.y-start.y)-b.x-2*Math.abs(b.y-start.y))[0];
  await page.locator(`.gw-marks .gw-node[data-node="${start.id}"]`).focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.evaluate(() => document.activeElement.dataset.node),target.id);
  assert.deepEqual(errors,[]);
});
