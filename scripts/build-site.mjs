import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, lstat, mkdir, readFile, readdir, realpath, stat, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { categories, groups } from "../galaxy-workbench-v4/catalog.mjs";
import { demoArticle, showcaseAssets } from "./showcase-catalog.mjs";
import { entryPages, refreshAssetVersions } from "./refresh-assets.mjs";

const modulePath = fileURLToPath(import.meta.url);
const project = resolve(dirname(modulePath),"..");
const app = join(project,"galaxy-workbench-v4");
const assetSource = /^(?:assets\/(?:artifacts\/|cosmos\/|fonts\/|galaxy(?:-mark)?\.(?:svg|webp)$)|vendor\/(?:mediabunny|ocr|paddleocr|pdfjs|three)\/)/;
const forbiddenFilename = /(?:^|\/)(?:\.|(?:secrets?|credentials?)\.)|(?:\.key|\.p12|\.pfx|\.pem)$/i;
const credentialPattern = /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----|(?<![A-Za-z0-9_+/-])(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{58,}|sk-(?:proj|svcacct)-[A-Za-z0-9_-]{34,}|AIza[A-Za-z0-9_-]{35}|(?:AKIA|ASIA)[A-Z0-9]{16})(?![A-Za-z0-9_+/-])/;
const workstationPattern = /E:[/\\]skills|E 盘技能库快照|E:[/\\]develop_self/i;

function inspectContent(bytes, path) {
  const text = bytes.toString("utf8");
  if (credentialPattern.test(text) || workstationPattern.test(text)) {
    throw new Error("发布审计发现凭证格式或本机路径，请检查文件 "+path);
  }
}

async function addBrowserPolicy(path) {
  const html = await readFile(path,"utf8");
  const importMap = html.match(/<script type="importmap" data-release-modules>([\s\S]*?)<\/script>/)?.[1];
  if (!importMap) throw new Error("缺少入口模块映射");
  const scriptHash = createHash("sha256").update(importMap).digest("base64");
  const policy = [
    "default-src 'self'", "script-src 'self' 'sha256-"+scriptHash+"' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "media-src 'self' blob:",
    "font-src 'self'", "worker-src 'self' blob:", "connect-src 'self' blob: data:",
    "object-src 'none'", "base-uri 'none'", "form-action 'none'",
  ].join("; ");
  await writeFile(path,html.replace(/(<meta charset="utf-8"\s*\/?>)/i,
    '$1\n  <meta http-equiv="Content-Security-Policy" content="'+policy+'">\n  <meta name="referrer" content="no-referrer">'));
}

export async function buildSite({destination,profile="demo"}) {
  if (!["demo","server"].includes(profile)) throw new Error("发布模式应为 demo 或 server");
  const target = resolve(destination);
  await mkdir(target,{recursive:true});
  if ((await readdir(target)).length) throw new Error("请为发布物选择一个空目录");
  const checkedIn = execFileSync("git",["ls-files","-z","--","galaxy-workbench-v4"],{cwd:project,encoding:"utf8"})
    .split("\0").filter(Boolean).map(name=>name.slice("galaxy-workbench-v4/".length));
  const paths = checkedIn.filter(name=>(/^[a-z][a-z0-9-]*\.(?:mjs|css)$/.test(name) || entryPages.includes(name)) &&
    !["catalog.mjs","release-profile.mjs"].includes(name));
  paths.push(...checkedIn.filter(path=>assetSource.test(path) && !forbiddenFilename.test(path)));
  const appRoot = await realpath(app);
  for (const path of paths) {
    const original = join(app,path);
    const resolvedPath = relative(appRoot,await realpath(original));
    if (!(await lstat(original)).isFile() || isAbsolute(resolvedPath) || resolvedPath===".." || resolvedPath.startsWith(".."+sep)) {
      throw new Error("发布只接受运行时目录内的普通文件："+path);
    }
    const targetFile = join(target,path);
    await mkdir(dirname(targetFile),{recursive:true});
    await copyFile(original,targetFile);
  }
  const exportData = (name,data) => "export const "+name+" = "+JSON.stringify(data,null,2)+";\n";
  await writeFile(join(target,"catalog.mjs"),exportData("categories",categories)+exportData("groups",groups)+exportData("seedAssets",showcaseAssets));
  await writeFile(join(target,"release-profile.mjs"),exportData("siteProfile",profile)+
    'export const showcaseLink = new URL("./demo-example.md", import.meta.url).href;\n');
  if (profile === "demo") await writeFile(join(target,"demo-example.md"),demoArticle);
  await refreshAssetVersions(target);
  for (const page of entryPages) await addBrowserPolicy(join(target,page));
  const files = [...new Set([...paths,"catalog.mjs","release-profile.mjs",...(profile==="demo"?["demo-example.md"]:[])])];
  let bytes = 0;
  for (const path of files) {
    const file = join(target,path);
    const size = (await stat(file)).size;
    if (size > 25*1024*1024) throw new Error("单个发布资源超过 25 MiB："+path);
    inspectContent(await readFile(file),path);
    bytes += size;
  }
  return { profile, files:files.length, bytes, destination:target };
}

if (resolve(process.argv[1] || "") === modulePath) {
  const {values} = parseArgs({options:{out:{type:"string",default:"dist"},profile:{type:"string",default:"demo"}}});
  buildSite({destination:values.out,profile:values.profile}).then(report=>console.log(JSON.stringify(report)))
    .catch(error=>{console.error(error.message);process.exitCode=1;});
}
