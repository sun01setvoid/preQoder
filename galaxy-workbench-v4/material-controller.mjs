import { indexTaxonomy } from "./taxonomy.mjs";
import { renderPictureText } from "./source-view.mjs";
import { fetchLinkPicture, fetchLinkPreview, prepareLinkMaterial, selectOcrReviewFrames } from "./link-material.mjs";
import { addVideoPictures, pictureForRow } from "./video-material.mjs";
import { composeDraft, evidencePageSize, inspectMaterial, makeAssetFromDraft, materialReference, readMaterialFile } from "./materials.mjs";
import { storeMaterial } from "./material-storage.mjs";
import { appendVersion, describeRevision, rememberEvent, versionOf } from "./workspace.mjs";

export const emptyMaterial = target => ({
  input: "", name: "", analysis: null, draft: null, video: null, preview: "", sourceUrl: "", error: "", draftError: "",
  allRows: false, filter: "", page: 0, point: null, target, returnTask: "", returnStep: "", parent: null, reading: "", locked: false,
  sourceInfo: null, linkPreview: null, pictures: [], pictureTime: "", pictureLine: null,
});

function supplementalSource(source) {
  if (!source) return null;
  const { pictureNotice, ...info } = source;
  return {...info,evidence:"supplemental",notice:"已使用手动补充的正文或字幕。"};
}

export function materialFollowsRoute(state) {
  return Boolean(state.route && (state.material.target?.task === state.route.task || state.material.returnTask === state.route.task));
}

export function createMaterialActions(state, hooks) {
  const { panel, render, renderPanel, renderGraph, say, activate, commit, hasCurrentRoute, getStep, fillStep, navigateMap } = hooks;
  let fileOperation = 0;
  let linkRequest = null;

  function stopLinkRequest() {
    linkRequest?.abort();
    linkRequest = null;
  }

  function draftDefaults(material) {
    const current = state.workspace.assets.find(asset => asset.id === state.selected);
    return {
      related: current?.kind === "Skill" && !current.draft ? current.id : "",
      group: material.target?.stepId === "screen-abstracts" ? "papers" : current?.group || "imports",
    };
  }

  function saveDraftAsset(workspace, draft, analysis, saved) {
    if (!indexTaxonomy(workspace).nodes.has(draft.group)) throw new Error("目标分类已归档，请重新选择归入分类。");
    const asset = makeAssetFromDraft(draft, analysis, saved, draft.group);
    const fields = versionOf(asset);
    const existing = workspace.assets.find(item => item.source.type === "material" && item.kind === asset.kind && item.group === asset.group &&
      versionOf(item).title === fields.title && versionOf(item).body === fields.body &&
      versionOf(item).references.map(ref => ref.materialId + ":" + ref.line).join() === fields.references.map(ref => ref.materialId + ":" + ref.line).join());
    if (existing) return existing;
    const related = workspace.assets.find(item => item.id === draft.related && item.kind === "Skill" && !item.draft);
    workspace.assets.push(asset);
    rememberEvent(workspace, "入库 · " + fields.title, related ? "关联 " + versionOf(related).title : fields.references.length + " 段原文证据",
      { assetId: asset.id, materialId: saved.id });
    return asset;
  }

  async function draftCommit(kind) {
    const material = state.material;
    const analysis = material.analysis;
    const draft = material.draft;
    if (!analysis || analysis.kind !== "text" || material.input !== analysis.input || material.reading) return;
    material.draftError = "";
    const snapshot = structuredClone(draft);
    const confirmed = kind === "link" ? structuredClone(material.linkPreview?.candidates.filter(item => item.selected) || []) : [];
    if (kind === "link" && !confirmed.length) return;
    const target = material.target && hasCurrentRoute() && material.target.task === state.route.task ? getStep(material.target.stepId) : null;
    const url = material.sourceUrl || material.parent?.url;
    await commit(workspace => {
      const saved = storeMaterial(workspace, {
        type: "text", name: material.name || analysis.title, text: analysis.text,
        ...(url ? { url } : {}),
        ...(material.video ? { mediaName: material.video.name } : {}),
        ...(material.sourceInfo ? { sourceInfo: material.sourceInfo } : {}),
        ...(material.preview ? { preview: material.preview } : {}),
        ...(material.pictures.length ? { pictures:material.pictures } : {}),
      });
      if (material.parent) {
        const original = workspace.materials.find(item => item.id === material.parent.id);
        if (original) original.resolvedId = saved.id;
      }
      if (kind === "raw") {
        rememberEvent(workspace, "保存原文 · " + saved.name, "可从资料箱接着整理", { materialId: saved.id });
        return { material: saved };
      }
      if (kind === "link") {
        const assets = confirmed.map(({draft}) => {
          if (!draft.selected.length) throw new Error("请为「" + draft.title + "」选入至少一段原文证据。");
          return saveDraftAsset(workspace, draft, analysis, saved);
        });
        const prompt = target && assets.find(asset => asset.kind === "Prompt");
        return { asset: prompt || assets[0], attached: Boolean(prompt), count: new Set(assets.map(asset => asset.id)).size };
      }
      const related = workspace.assets.find(asset => asset.id === snapshot.related && asset.kind === "Skill" && !asset.draft);
      if (snapshot.kind === "关联资料") {
        if (!related) throw new Error("请选择要关联的 Skill");
        const selected = new Set(snapshot.selected);
        const references = analysis.rows.filter(row => selected.has(row.line)).map(row => materialReference(saved, row));
        if (!references.length) throw new Error("请先选入原文证据");
        const current = versionOf(related);
        const addition = references.filter(ref => !current.references.some(old => old.materialId === ref.materialId && old.line === ref.line));
        if (addition.length) {
          const next = appendVersion(related, { references: [...current.references, ...addition] });
          describeRevision(workspace, related.id, current.number, next.number);
        }
        rememberEvent(workspace, "关联资料 · " + saved.name, "已链接原文位置", { assetId: related.id, materialId: saved.id });
        return { asset: related, attached: false };
      }
      const result = saveDraftAsset(workspace, snapshot, analysis, saved);
      return { asset: result, attached: Boolean(target && !result.draft) };
    }, result => {
      if (result.count) return "已确认 " + result.count + " 项，可在星图查看";
      return result.attached ? "资产已保存并补齐当前步骤" : "已保存，可从星图或资料箱找回";
    }, result => {
      clearVideo();
      state.material = kind === "raw" ? { ...emptyMaterial(material.target), returnTask: material.returnTask, returnStep: material.returnStep } :
        emptyMaterial(null);
      if (result.attached) fillStep(target, result.asset, "从原文审阅后加入当前步骤。");
      else if (result.asset) navigateMap(result.asset.id);
      else activate("shelf");
    }, message => {
      material.draftError = message;
      renderPanel();
    });
  }

  function clearVideo() {
    if (state.material.video) URL.revokeObjectURL(state.material.video.url);
    state.material.video = null;
  }

  function analyzeInput(focusLine, {detectLinks = true} = {}) {
    const material = state.material;
    if (material.reading) return;
    material.error = "";
    material.draftError = "";
    try {
      const next = inspectMaterial(material.input,material.name,{detectLinks,videoEvidence:material.pictures.length > 0});
      material.analysis = { ...next, input: material.input };
      material.point = null;
      material.filter = "";
      material.page = 0;
      material.allRows = !next.selected?.length;
      if (next.kind === "text" && Number.isSafeInteger(focusLine)) {
        const index = next.rows.findIndex(row => row.line === focusLine);
        if (index >= 0) {
          material.point = focusLine;
          material.page = Math.floor(index / evidencePageSize);
          material.allRows = true;
        }
      }
      material.linkPreview = null;
      if (next.kind === "pending" && next.links.length === 1) {
        material.draft = null;
        void readLink(next.links[0].url);
        return;
      }
      material.draft = next.kind === "text" ? {
        title: next.title, body: composeDraft(next.rows, next.selected), selected: [...next.selected],
        kind: "Prompt", skillName: "", ...draftDefaults(material),
      } : null;
      say(next.kind === "text" ? "已读到原文，可以审阅草稿" : "已识别分享链接，请选择要读取的一项");
    } catch (error) {
      material.error = error.message;
      material.analysis = null;
      material.draft = null;
    }
    render();
  }

  async function readLink(url) {
    const material = state.material;
    if (material.reading) return;
    if (url !== material.parent?.url && !material.analysis?.links?.some(link => link.url === url)) return;
    const turn = ++fileOperation;
    stopLinkRequest();
    const request = new AbortController();
    linkRequest = request;
    if (url !== material.parent?.url) material.parent = null;
    Object.assign(material, {
      reading: "正在读取公开网页或视频。视频音轨转录可能需要几分钟。",
      error: "", draftError: "", sourceInfo: null, linkPreview: null, sourceUrl: url,
    });
    renderPanel();
    const current = () => turn === fileOperation && state.material === material;
    try {
      let response = await fetchLinkPreview(url, request.signal);
      if (!current()) return;
      let pictureSource = {source:response,pictures:[]};
      let video;
      if (response.type === "video" && response.canReadPicture === true) {
        reportReading(material,"正在读取视频画面。");
        try {
          const blob = await fetchLinkPicture(url,request.signal);
          pictureSource = addVideoPictures(response,await scanPictures(blob,response,material,request,current));
          video = {blob,name:response.title || "公开视频"};
        } catch (error) {
          if (!current() || request.signal.aborted) return;
          response = {...response,pictureNotice:"画面识别未完成。"+error.message};
          pictureSource = {source:response,pictures:[]};
        }
      }
      if (current()) showSourcePreview(material,{...pictureSource.source,originalUrl:url},pictureSource.pictures,video);
    } catch (error) {
      if (!current()) return;
      material.error = error.message || "链接读取失败，请重试或补充正文与字幕。";
    } finally {
      if (current()) {
        linkRequest = null;
        material.reading = "";
        if (state.mode === "source") render();
      }
    }
  }

  function reportReading(material, message) {
    material.reading = message;
    const status = panel.querySelector("[data-material-reading]");
    if (status) status.textContent = message;
  }

  async function scanPictures(blob, source, material, request, current) {
    const { readVideoText } = await import("./video-text.mjs");
    const focusTime = material.pictureTime === "" ? undefined : Number(material.pictureTime);
    const scan = await readVideoText(blob, {
      signal:request.signal,focusTime,
      reviewFrames: scan => selectOcrReviewFrames(source,scan),
      progress(completed,total,stage) {
        if (!current()) return;
        let text = "寻找画面变化 · " + Math.min(100,Math.round(completed / total * 100)) + "%";
        if (stage === "ocr-loading") text = "加载本机画面 OCR";
        if (stage === "ocr-fallback") text = "切换兼容识别 · " + completed + "/" + total;
        if (stage === "ocr") text = "识别候选画面 · " + completed + "/" + total;
        if (stage === "ocr-review") text = "精读提示词和表格 · " + completed + "/" + total;
        reportReading(material,text);
      },
    });
    return {...scan,focusTime};
  }

  function showSourcePreview(material, response, pictures, video) {
    const {source, name, analysis, candidates} = prepareLinkMaterial(response,draftDefaults(material));
    const {text,url,pictureFocus,pictureRefined,...info} = source;
    clearVideo();
    if (video) material.video = {url:URL.createObjectURL(video.blob),name:video.name};
    material.sourceInfo = info;
    material.sourceUrl = url;
    material.pictures = pictures;
    material.pictureLine = null;
    material.linkPreview = {
      candidates,active:candidates[0]?.id || "",
      raw:!candidates.length && text ? {name,text} : null,
    };
    if (analysis && candidates.length) {
      Object.assign(material,{
        name,input:analysis.text,analysis,draft:candidates[0].draft,
        locked:true,allRows:false,filter:"",page:0,point:null,preview:"",
      });
      say("识别预览已就绪 · " + candidates.length + " 项待确认");
    } else {
      material.draft = null;
      if (analysis && pictures.length) Object.assign(material,{name,input:analysis.text,analysis,locked:true,preview:"",point:null});
      else if (source.platform === "本机视频") Object.assign(material,{name,input:"",analysis:null,locked:false,preview:""});
      say("当前没有可提取的草稿，可补充正文、字幕或画面");
    }
  }

  async function readVideoFile(file) {
    const material = state.material;
    const turn = ++fileOperation;
    stopLinkRequest();
    const request = new AbortController();
    linkRequest = request;
    const attachedURL = material.parent?.url || (material.analysis?.kind === "pending" ? material.sourceUrl : "");
    const originalUrl = attachedURL ? material.sourceInfo?.originalUrl : "";
    Object.assign(material,{reading:"准备识别视频画面。",error:"",draftError:""});
    renderPanel();
    const current = () => turn === fileOperation && state.material === material;
    try {
      const source = {
        url:attachedURL,originalUrl,title:file.name.replace(/\.[^.]+$/,""),platform:"本机视频",
        type:"video",evidence:"unavailable",author:"",notice:"",text:"",
      };
      const scan = await scanPictures(file,source,material,request,current);
      if (!current()) return;
      const pictureSource = addVideoPictures(source,scan);
      showSourcePreview(material,pictureSource.source,pictureSource.pictures,{blob:file,name:file.name});
    } catch (error) {
      if (current()) material.error = error.message || "未能读取该视频。";
    } finally {
      if (current()) {
        linkRequest = null;
        material.reading = "";
        if (state.mode === "source") render();
      }
    }
  }

  function useLinkText() {
    const material = state.material;
    const raw = material.linkPreview?.raw;
    if (!raw || material.reading) return;
    Object.assign(material, {input:raw.text, name:raw.name, locked:true});
    analyzeInput(null, {detectLinks:false});
  }

  function cancelReading() {
    ++fileOperation;
    stopLinkRequest();
    state.material.reading = "";
    renderPanel();
  }

  function selectLinkDraft(id) {
    const material = state.material;
    const preview = material.linkPreview;
    const picked = preview?.candidates.find(candidate => candidate.id === id);
    if (!picked) return;
    preview.active = id;
    Object.assign(material, {draft:picked.draft, draftError:"", allRows:false, page:0, filter:"", point:null, pictureLine:null});
    renderPanel();
  }

  function toggleLinkDraft(id, selected) {
    const candidate = state.material.linkPreview?.candidates.find(item => item.id === id);
    if (!candidate) return;
    candidate.selected = selected;
    renderPanel();
  }

  const demoSubtitles = [
    "WEBVTT", "",
    "00:00:00.000 --> 00:00:03.000", "标题：EEG 论文摘要筛选", "",
    "00:00:03.000 --> 00:00:06.000", "欢迎参加文献筛选工作坊。", "",
    "00:00:09.000 --> 00:00:12.000", "我先调整一下屏幕。", "",
    "00:00:20.000 --> 00:00:29.000", "限制：只按已有摘要和用户给定的纳排标准标记。", "",
    "00:00:31.000 --> 00:00:41.000", "第一步，读每条摘要并核对研究对象、实验范式和年份。", "",
    "00:00:42.000 --> 00:00:51.000", "第二步，标记纳入、排除或待复筛，并摘录支持该判断的原句。", "",
    "00:01:11.000 --> 00:01:16.000", "输入：论文标题、摘要和事先约定的纳排标准。", "",
    "00:01:17.000 --> 00:01:22.000", "只输出 DOI、判定、理由、原文证据和待核对问题的表格。",
  ].join("\n");

  function loadMaterial(id, focusLine, stepId) {
    const saved = state.workspace.materials.find(item => item.id === id);
    if (!saved) return;
    stopLinkRequest();
    clearVideo();
    const keepsMaterial = state.mode === "shelf" || state.mode === "source";
    const target = keepsMaterial ? state.material.target : null;
    const fromRoute = state.mode === "route" && hasCurrentRoute();
    const returnTask = fromRoute ? state.route.task :
      keepsMaterial ? state.material.returnTask : "";
    const returnStep = fromRoute ? stepId || state.focusStep : keepsMaterial ? state.material.returnStep : "";
    state.material = { ...emptyMaterial(target), returnTask, returnStep };
    state.mode = "source";
    state.query = "";
    if (saved.type === "pending") {
      state.material.parent = saved;
      render();
    } else {
      state.material.input = saved.text;
      state.material.name = saved.name;
      state.material.preview = saved.preview || "";
      state.material.sourceUrl = saved.url || "";
      state.material.sourceInfo = saved.sourceInfo || null;
      state.material.pictures = saved.pictures || [];
      state.material.locked = /\.pdf$/i.test(saved.name);
      analyzeInput(focusLine, {detectLinks:false});
    }
  }

  async function savePending() {
    const analysis = state.material.analysis;
    if (analysis?.kind !== "pending" || analysis.input !== state.material.input || state.material.reading) return;
    await commit(workspace => {
      const before = workspace.materials.length;
      for (const link of analysis.links) storeMaterial(workspace, link);
      const added = workspace.materials.length - before;
      if (added) rememberEvent(workspace, "保存分享链接", `${added} 项待补原文`);
      return added;
    }, added => added ? `已保存 ${added} 项链接` : "这些链接已在资料箱", () => {
      const { target, returnTask, returnStep } = state.material;
      state.material = { ...emptyMaterial(target), returnTask, returnStep };
      activate("shelf");
    });
  }

  function showCue(value) {
    const material = state.material;
    const row = material.analysis?.rows?.find(entry => entry.line === Number(value));
    if (!row) return;
    material.point = row.line;
    const proof = panel.querySelector("[data-cue-proof]");
    if (proof) {
      proof.textContent = row.label + " · " + row.text;
      proof.hidden = false;
    }
    const figure = panel.querySelector("[data-picture-proof]");
    const frame = pictureForRow(material.pictures,row);
    if (figure && frame) {
      const rows = material.analysis.rows.filter(entry=>entry.channel === "picture" && entry.start === row.start);
      material.pictureLine = rows[0].line;
      figure.querySelector("img").src = frame.preview;
      figure.querySelector("figcaption").textContent = row.label;
      const transcript = figure.querySelector("[data-picture-text]");
      transcript.innerHTML = renderPictureText(rows);
      transcript.scrollTop = 0;
      const choice = panel.querySelector("#gw-picture-choice");
      if (choice) choice.value = String(material.pictureLine);
    }
    panel.querySelectorAll(".gw-evidence-row").forEach(item => {
      item.toggleAttribute("data-active", item.querySelector("[data-evidence-line]")?.dataset.evidenceLine === value);
    });
    renderGraph();
    const player = panel.querySelector("video");
    if (!player || row.start === null) return;
    const seek = () => {
      if (player.isConnected && row.start <= player.duration) player.currentTime = row.start;
      else if (player.isConnected) say("此时间点超出所附视频");
    };
    if (player.readyState >= 1) seek();
    else player.addEventListener("loadedmetadata", seek, { once: true });
  }

  function focusEvidence(value) {
    const material = state.material;
    const index = material.analysis?.rows?.findIndex(row => row.line === Number(value)) ?? -1;
    if (state.mode !== "source" || index < 0) return;
    const selector = `[data-action=show-evidence][data-value="${CSS.escape(value)}"]`;
    if (!panel.querySelector(selector)) {
      Object.assign(material, { allRows: true, page: Math.floor(index / evidencePageSize), filter: "" });
      renderPanel();
    }
    showCue(value);
    const button = panel.querySelector(selector);
    button?.focus({ preventScroll: true });
    button?.scrollIntoView({ block: "nearest" });
  }

  function syncMaterialInput() {
    const material = state.material;
    if (!material.analysis) return;
    const dirty = material.input !== material.analysis.input;
    const warning = panel.querySelector("[data-material-dirty]");
    if (warning) warning.hidden = !dirty;
    panel.querySelectorAll("[data-action=save-draft],[data-action=recompose-draft],[data-action=save-raw-material],[data-action=save-pending],[data-action=read-link]")
      .forEach(button => { button.disabled = dirty; });
  }

  async function readSource(file) {
    const turn = ++fileOperation;
    stopLinkRequest();
    const target = state.material;
    const attachedURL = target.analysis?.kind === "pending" || target.parent ? target.sourceUrl : "";
    const attachedSource = attachedURL ? supplementalSource(target.sourceInfo) : null;
    target.reading = `正在读取 · ${file.name}`;
    target.error = "";
    renderPanel();
    const current = () => turn === fileOperation && state.material === target;
    try {
      const { text, locked = false, preview = "" } = await readMaterialFile(file, detail => {
        if (!current()) return;
        target.reading = `正在读取 · ${file.name} · ${detail}`;
        const status = panel.querySelector("[data-material-reading]");
        if (status) status.textContent = target.reading;
      });
      if (!current()) return;
      clearVideo();
      Object.assign(target, { input: text, name: file.name, analysis: null, draft: null, point: null, error: "", locked, preview,
        sourceInfo:attachedSource, linkPreview:null, sourceUrl:attachedURL, pictures:[] });
      say("已读到 " + file.name);
    } catch (error) {
      if (!current()) return;
      target.error = error.message || "素材读取失败，请重新选择文件。";
    }
    target.reading = "";
    if (state.mode === "source") render();
  }

  function loadDemo() {
    fileOperation++;
    stopLinkRequest();
    clearVideo();
    Object.assign(state.material, { name: "EEG 摘要筛选 · 示例.vtt", input: demoSubtitles,
      reading: "", locked: false, preview: "", parent: null, sourceUrl: "", sourceInfo:null, linkPreview:null, pictures:[] });
    analyzeInput();
  }

  function editInput(value) {
    fileOperation++;
    stopLinkRequest();
    const material = state.material;
    material.input = value;
    material.sourceInfo = supplementalSource(material.sourceInfo);
    material.linkPreview = null;
    material.pictures = [];
    if (material.reading) {
      material.reading = "";
      renderPanel();
    }
    if (material.video) {
      clearVideo();
      panel.querySelector("video")?.parentElement.remove();
    }
    syncMaterialInput();
  }

  function resetInput() {
    stopLinkRequest();
    clearVideo();
    const { target, returnTask, returnStep, parent } = state.material;
    state.material = { ...emptyMaterial(target), returnTask, returnStep, parent };
    render();
    panel.querySelector("#gw-material")?.focus();
  }

  function useVideo(file) {
    if (!file.type.startsWith("video/") && !/\.(webm|mp4|mov|ogv|m4v)$/i.test(file.name)) {
      state.material.error = "请选择浏览器能播放的视频文件。";
    } else {
      clearVideo();
      state.material.error = "";
      state.material.video = { url: URL.createObjectURL(file), name: file.name };
    }
    renderPanel();
  }

  return { analyzeInput, cancelReading, clearVideo, draftCommit, editInput, focusEvidence, loadMaterial, loadDemo,
    readLink, readSource, readVideoFile, resetInput, savePending, selectLinkDraft, showCue, toggleLinkDraft, useLinkText, useVideo };
}
