import { searchAssets } from './library.mjs';
import { classificationAssets, classificationColors, classificationLineage, indexTaxonomy, searchClassifications } from './taxonomy.mjs';
import { action, assetSymbol, escapeHTML as esc, glyph } from './ui.mjs';
import { versionOf } from './workspace.mjs';
import { astronomySymbols } from './artifact-kinds.mjs';

const colorNames={'#a8b6ff':'霜蓝','#90e9ed':'冰青','#e59ee8':'浅紫','#ffd39b':'暖金','#a0e0ad':'青绿','#c4cedd':'月白','#bca4ff':'丁香紫'};

export function classificationOptions(workspace,selected='',exclude='') {
  const index=indexTaxonomy(workspace);
  const missing=selected&&!index.nodes.has(selected)?'<option value="" selected disabled>原分类已归档，请重新选择</option>':'';
  return missing+index.flat.filter(n=>!classificationLineage(index,n.id).some(p=>p.id===exclude)).map(n=>
    `<option value="${esc(n.id)}"${n.id===selected?' selected':''}>${esc(classificationLineage(index,n.id).map(p=>p.label).join(' / '))}</option>`).join('');
}

export function classificationMatches(workspace,query,limit=5) {
  const rows=searchClassifications(workspace,query);
  if(!rows.length) return '';
  return `<section class="gw-class-matches" aria-label="分类匹配"><div class="gw-section-line"><h3>分类</h3><span>${rows.length} 项匹配</span></div>
    <ul class="gw-list" data-search-results>${rows.slice(0,limit).map(n=>`<li><button type="button" data-action="open-classification-map" data-value="${esc(n.id)}">
      <span class="gw-item-label">${glyph(n.symbol,n.color)}${esc(n.label)}</span><span class="gw-item-icon">${n.count}</span><small>${esc(n.path)}</small></button></li>`).join('')}</ul>
      ${rows.length>limit?action('查看全部分类匹配','search-classifications','','gw-quiet'):''}</section>`;
}

function editor(state,index) {
  const f=state.taxonomy.form;
  const n=index.nodes.get(f.id);
  const siblings=n?(n.parent?index.nodes.get(n.parent).children:index.roots):[];
  const at=siblings.findIndex(s=>s.id===n?.id);
  return `<div class="gw-class-editor" data-classification-editor>
    <div class="gw-section-line"><h3>${f.id?'编辑分类':'新建分类'}</h3><div class="gw-actions">${action('取消','cancel-classification','','gw-quiet')}${action(f.id?'保存':'创建','save-classification','','gw-primary gw-class-quick-save',state.busy)}</div></div>
    <label class="gw-field">分类名称<input class="gw-input" id="gw-class-name" value="${esc(f.label)}" maxlength="60" autocomplete="off" placeholder="如：机器人与空间智能"${state.taxonomy.error?' aria-invalid="true" aria-describedby="gw-class-error"':''}></label>
    <label class="gw-field">上级分类<select class="gw-input" id="gw-class-parent"${f.id==='imports'?' disabled':''}>
      <option value="">全部星区 · 一级分类</option>${classificationOptions(state.workspace,f.parent,f.id)}</select></label>
    <label class="gw-field">用途简介 <span class="gw-optional">可选</span><textarea class="gw-input" id="gw-class-description" rows="2" maxlength="240" placeholder="这个分类收录什么、何时会用到">${esc(f.description)}</textarea></label>
    <fieldset class="gw-class-symbols"><legend>目录造型</legend>
      <div class="gw-class-default-symbol"><label><input type="radio" name="classification-symbol" value="folder"${f.symbol==='folder'?' checked':''}>${glyph('folder',f.color)}<span>统一文件夹</span></label><p>各级目录沿用同一造型，以色签区分星区。</p></div>
      <details class="gw-class-ornaments"${f.symbol!=='folder'?' open':''}><summary>其他造型</summary><div>${astronomySymbols.map(([symbol,label])=>
        `<label><input type="radio" name="classification-symbol" value="${symbol}"${symbol===f.symbol?' checked':''}>${glyph(symbol)}<span>${label}</span></label>`).join('')}</div></details>
    </fieldset>
    <fieldset class="gw-class-colors"><legend>星区颜色</legend><div>${[...new Set([...classificationColors,f.color])].map(color=>
      `<label style="--swatch:${color}"><input type="radio" name="classification-color" value="${color}" aria-label="星区颜色 ${colorNames[color]||color}" title="${colorNames[color]||color}"${color===f.color?' checked':''}><span></span></label>`).join('')}</div></fieldset>
    ${state.taxonomy.error?`<p id="gw-class-error" class="gw-alert" role="alert">${esc(state.taxonomy.error)}</p>`:''}
    <div class="gw-actions">${action(f.id?'保存更改':'创建分类','save-classification','','gw-primary',state.busy)}</div>
    ${n?`<div class="gw-class-editor-end"><div class="gw-actions">${action('上移','shift-classification',-1,'gw-quiet',at===0)}${action('下移','shift-classification',1,'gw-quiet',at===siblings.length-1)}
    ${action('归档空分类','archive-classification',n.id,'gw-quiet',n.id==='imports'||n.count>0||n.children.length>0)}</div>
    <p class="gw-muted">${n.count||n.children.length?'移出资产与下级后可归档。':'归档后可在分类目录中恢复。'}</p></div>`:''}
  </div>`;
}

export function classificationSelection(state,index=indexTaxonomy(state.workspace)) {
  let assets=classificationAssets(index,state.taxonomy.scope);
  if(state.taxonomy.assetQuery.trim()) assets=searchAssets(assets,state.taxonomy.assetQuery).map(r=>r.asset);
  return assets;
}

function bulkEditor(state,index) {
  const t=state.taxonomy;
  const matches=classificationSelection(state,index);
  const chosen=t.selection.size;
  return `<div class="gw-class-bulk" data-classification-bulk>
    <div class="gw-section-line"><h3>整理资产</h3>${action('完成','close-classification-bulk','','gw-quiet')}</div>
    <div class="gw-class-scope"><label class="gw-field">从哪里选择<select id="gw-class-scope" class="gw-input"><option value="">全部资产</option>${classificationOptions(state.workspace,t.scope)}</select></label>
      <label class="gw-field">筛选资产<input id="gw-class-asset-query" class="gw-input" value="${esc(t.assetQuery)}" placeholder="名称、用途或来源" autocomplete="off"></label></div>
    <div data-classification-selection><div class="gw-selection-line"><label><input type="checkbox" data-class-select-all aria-label="选择全部 ${matches.length} 项匹配资产"${matches.length&&matches.every(a=>t.selection.has(a.id))?' checked':''}${!matches.length?' disabled':''}>全部匹配 <span>${matches.length}</span></label><span data-class-selection-count>已选 ${chosen} 项</span></div>
    <ul class="gw-class-assets" aria-label="待归类资产">${matches.slice(0,t.limit).map(a=>`<li><label><input type="checkbox" data-class-asset="${esc(a.id)}"${t.selection.has(a.id)?' checked':''}>
      ${glyph(assetSymbol(a.kind))}<span><strong>${esc(versionOf(a).title)}</strong><small>${esc(classificationLineage(index,a.group).map(n=>n.label).join(' / '))} · ${esc(a.source.label)}</small></span></label></li>`).join('')}</ul>
    ${!matches.length?'<p class="gw-muted gw-class-empty">没有匹配资产。换个词，或选择其他分类。</p>':''}
    ${matches.length>t.limit?action('显示更多资产','more-classification-assets','','gw-quiet'):''}</div>
    <div class="gw-class-move"><label class="gw-field">移动到<select id="gw-class-target" class="gw-input"><option value="">请选择目标分类</option>${classificationOptions(state.workspace,t.target)}</select></label>
      ${t.error?`<p class="gw-alert" role="alert">${esc(t.error)}</p>`:''}${t.notice?`<div class="gw-class-notice" role="status"><span>${esc(t.notice)}</span>${t.lastMoveId?action('撤销','undo-classification-move',t.lastMoveId,'gw-quiet'):''}</div>`:''}
      ${action(`移动 ${chosen} 项`,'move-classified-assets','','gw-primary',!chosen||!t.target||state.busy)}</div>
  </div>`;
}

export function renderTaxonomy(state,tree) {
  const t=state.taxonomy;
  const index=tree.taxonomy;
  const node=index.nodes.get(t.nodeId);
  const path=classificationLineage(index,t.nodeId);
  const name=node?.label||'分类目录';
  const children=node?.children||index.roots;
  const rows=t.query.trim()?searchClassifications(state.workspace,t.query):children;
  const ancestors=[{id:'',label:'全部分类'},...path.slice(0,-1)];
  const archived=index.archived;
  return `<nav class="gw-class-trail" aria-label="分类目录位置">${ancestors.map(n=>action(n.label,'browse-classification',n.id,'gw-quiet')).join(glyph('chevron-right'))}</nav>
    <div class="gw-class-heading">${glyph(node?.symbol||'folder',node?.color)}<div><h2 tabindex="-1">${esc(name)}</h2><p>${node?`${node.count} 项资产 · ${children.length} 个下级`:`${index.roots.length} 个星区 · ${index.flat.length} 个分类`}</p></div></div>
    ${node?.description?`<p class="gw-muted gw-class-description">${esc(node.description)}</p>`:''}
    ${t.notice&&!t.bulk?`<div class="gw-class-notice" role="status"><span>${esc(t.notice)}</span>${t.lastMoveId?action('撤销','undo-classification-move',t.lastMoveId,'gw-quiet'):''}</div>`:''}
    ${t.form?editor(state,index):t.bulk?bulkEditor(state,index):`
      <div class="gw-actions gw-class-tools">${action(node?'新增下级':'新建分类','new-classification',t.nodeId,'gw-primary')}${node?action('编辑分类','edit-classification',node.id):''}
      ${action('整理资产','open-classification-bulk',t.nodeId)}${node?action('在星图查看','open-classification-map',node.id,'gw-quiet'):''}</div>
      <label class="gw-field gw-class-search">查找分类<input id="gw-class-query" class="gw-input" value="${esc(t.query)}" placeholder="按名称、路径或用途搜索" autocomplete="off"></label>
      <div data-classification-results><div class="gw-section-line"><h3>${t.query?'分类匹配':node?'下级分类':'我的星区'}</h3><span>${rows.length} 项</span></div>
      <ul class="gw-class-list">${rows.slice(0,t.limit).map(n=>`<li><button type="button" data-action="browse-classification" data-value="${esc(n.id)}">${glyph(n.symbol,n.color)}
      <span><strong>${esc(n.label)}</strong><small>${esc(n.path||n.description||`${n.children.length} 个下级` )}</small></span><span class="gw-class-count">${n.count}<small>资产</small></span>${glyph('chevron-right')}</button></li>`).join('')}</ul>
      ${rows.length>t.limit?action('显示更多分类','more-classifications','','gw-quiet'):''}
      ${!rows.length?`<div class="gw-class-empty">${glyph(t.query?'search':node?.symbol||'folder',node?.color)}<h3>${t.query?'没有找到这个分类':'分类可以从这里生长'}</h3><p>${t.query?'换个名称或路径，或新建一个分类。':'新增下级细分用途，也可以把库里的资产移到这里。'}</p>${!t.query&&node?action('从库中选择资产','open-classification-bulk',node.id):''}</div>`:''}</div>
      ${node?.assets.length?`<div class="gw-section-line"><h3>直接收录</h3><span>${node.assets.length} 项</span></div><ul class="gw-list">${node.assets.slice(0,4).map(a=>`<li><button type="button" data-action="open-asset" data-value="${esc(a.id)}"><span class="gw-item-label">${glyph(assetSymbol(a.kind))}${esc(versionOf(a).title)}</span><span class="gw-item-icon">${a.kind}</span></button></li>`).join('')}</ul>${node.assets.length>4?action('在星图查看全部资产','open-classification-map',node.id,'gw-quiet'):''}`:''}
    `}
    ${!t.form&&!t.bulk&&archived.length?`<details class="gw-class-archive" data-keep="archived-classifications"><summary>已归档分类 · ${archived.length}</summary><ul>${archived.map(n=>`<li><span>${esc(n.label)}</span>${action('恢复','restore-classification',n.id,'gw-quiet')}</li>`).join('')}</ul></details>`:''}`;
}
