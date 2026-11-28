import { archiveClassification, classificationLineage, indexTaxonomy, moveClassifiedAssets, restoreClassification, saveClassification, shiftClassification, undoClassifiedAssets } from './taxonomy.mjs';
import { classificationSelection, renderTaxonomy } from './taxonomy-view.mjs';
import { rememberEvent } from './workspace.mjs';
import { iconMarkup } from './icons.mjs';

export const emptyTaxonomyView=()=>({nodeId:'',query:'',form:null,error:'',notice:'',bulk:false,assetQuery:'',scope:'',target:'',selection:new Set(),limit:20,lastMoveId:''});

export function createTaxonomyActions(state,hooks) {
  const {activate,render,renderPanel,commit,getTree,navigateMap,panel}=hooks;
  const current=()=>getTree().taxonomy;
  const t=()=>state.taxonomy;
  const focus=selector=>panel.querySelector(selector)?.focus({preventScroll:true});
  const syncPath=id=>{state.trail=classificationLineage(current(),id).map(n=>n.id);state.location='';state.selected=null;state.graphPage=0;};
  function browse(id='') {
    if(id&&!current().nodes.has(id)) id='';
    state.actionError='';
    Object.assign(t(),{nodeId:id,query:'',form:null,bulk:false,error:'',notice:'',limit:20});
    syncPath(id);
    activate('taxonomy');
  }
  function edit(id='') {
    const n=current().nodes.get(id);
    const p=n||current().nodes.get(t().nodeId);
    t().form=n?{...n}:{id:'',label:'',description:'',parent:t().nodeId,symbol:p?.symbol||'folder',color:p?.color||'#c4cedd'};
    t().error='';t().bulk=false;t().notice='';renderPanel();focus('#gw-class-name');
  }
  const invalid=message=>{
    t().error=message;
    if(state.mode!=='taxonomy'||(!t().form&&!t().bulk)) {state.actionError=message;render();}
    else renderPanel();
  };
  async function save() {
    if(!t().form) return;
    const draft={...t().form};
    await commit(w=>{
      const n=saveClassification(w,draft);
      rememberEvent(w,(draft.id?'调整分类 · ':'新建分类 · ')+n.label,n.parent?classificationLineage(indexTaxonomy(w),n.id).map(p=>p.label).join(' / '):'一级星区',{classificationId:n.id});
      return n;
    },'分类已保存',n=>{Object.assign(t(),{nodeId:n.id,form:null,error:'',notice:draft.id?'分类已更新':'分类已创建'});syncPath(n.id);render();focus('h2');},invalid);
  }
  async function move() {
    const selected=[...t().selection],target=t().target;
    await commit(w=>{
      const moves=moveClassifiedAssets(w,selected,target);
      if(!moves.length) throw new Error('所选资产已经在这个分类中。请选择其他目标。');
      const label=indexTaxonomy(w).nodes.get(target).label;
      rememberEvent(w,'归类 · '+moves.length+' 项资产','移至 '+label,{classificationId:target,classificationMoves:moves});
      return {count:moves.length,id:w.events[0].id,label};
    },r=>`已移动 ${r.count} 项资产`,r=>{t().selection.clear();t().error='';t().lastMoveId=r.id;t().notice=`已将 ${r.count} 项移至「${r.label}」`;render();},invalid);
  }
  async function undo(id) {
    await commit(w=>{
      const event=w.events.find(e=>e.id===id&&!e.classificationReverted);
      if(!event) throw new Error('这次归类已经撤销或不可用。');
      const count=undoClassifiedAssets(w,event.classificationMoves);
      event.classificationReverted=true;
      rememberEvent(w,'撤销归类 · '+count+' 项资产','恢复到移动前的分类');
      return count;
    },count=>`已撤销 ${count} 项归类`,count=>{t().notice=`已恢复 ${count} 项资产的原分类`;t().lastMoveId='';t().error='';render();},invalid);
  }
  const handlers={
    'open-taxonomy':value=>browse(value||state.selected&&getTree().assets.get(state.selected)?.group||state.trail.at(-1)||''),
    'browse-classification':browse,
    'new-classification':value=>{t().nodeId=value||'';edit();},
    'edit-classification':edit,
    'cancel-classification':()=>{t().form=null;t().error='';renderPanel();},
    'save-classification':save,
    'open-classification-map':id=>navigateMap(id),
    'search-classifications':()=>{const q=state.query;browse('');t().query=q;renderPanel();focus('#gw-class-query');},
    'more-classifications':()=>{t().limit+=20;renderPanel();},
    'shift-classification':offset=>commit(w=>shiftClassification(w,t().form.id,Number(offset)),'分类顺序已更新',()=>render(),invalid),
    'archive-classification':id=>commit(w=>{const label=current().nodes.get(id)?.label;const parent=archiveClassification(w,id);rememberEvent(w,'归档空分类 · '+label,'可在分类目录中恢复');return parent;},'分类已归档',browse,invalid),
    'restore-classification':id=>commit(w=>{const n=restoreClassification(w,id);rememberEvent(w,'恢复分类 · '+n.label,'已回到分类目录',{classificationId:n.id});return n;},'分类已恢复',n=>browse(n.id),invalid),
    'open-classification-bulk':id=>{const node=current().nodes.get(id);Object.assign(t(),{nodeId:id||'',bulk:true,form:null,scope:node?.count?id:'',target:node?.id||'',assetQuery:'',error:'',notice:'',limit:20,selection:new Set()});renderPanel();focus('#gw-class-asset-query');},
    'close-classification-bulk':()=>{t().bulk=false;t().selection.clear();t().error='';renderPanel();},
    'more-classification-assets':()=>{t().limit+=20;renderPanel();},
    'move-classified-assets':move,
    'undo-classification-move':undo,
  };
  function refreshResults(selector) {
    const template=document.createElement('template');
    template.innerHTML=renderTaxonomy(state,getTree());
    const target=panel.querySelector(selector), next=template.content.querySelector(selector);
    if(target&&next) target.replaceWith(next);
  }
  function refreshSelection() {
    const matches=classificationSelection(state), chosen=t().selection.size;
    for(const box of panel.querySelectorAll('[data-class-asset]')) box.checked=t().selection.has(box.dataset.classAsset);
    const all=panel.querySelector('[data-class-select-all]');
    if(all) {
      const count=matches.filter(a=>t().selection.has(a.id)).length;
      all.checked=matches.length>0&&count===matches.length;
      all.indeterminate=count>0&&count<matches.length;
    }
    const count=panel.querySelector('[data-class-selection-count]');
    if(count)count.textContent=`已选 ${chosen} 项`;
    const move=panel.querySelector('[data-action="move-classified-assets"]');
    if(move) {
      move.lastChild.textContent=`移动 ${chosen} 项`;
      move.disabled=!chosen||!t().target||state.busy;
    }
  }
  function input(event) {
    const el=event.target;
    const fields={'gw-class-name':'label','gw-class-description':'description','gw-class-parent':'parent'};
    if(t().form&&fields[el.id]) {t().form[fields[el.id]]=el.value;t().error='';}
    else if(el.id==='gw-class-query') {t().query=el.value;t().limit=20;refreshResults('[data-classification-results]');}
    else if(el.id==='gw-class-asset-query') {t().assetQuery=el.value;t().limit=20;refreshResults('[data-classification-selection]');refreshSelection();}
  }
  function change(event) {
    const el=event.target;
    if(t().form&&el.name==='classification-symbol') {t().form.symbol=el.value;t().form.iconPinned=true;}
    else if(t().form&&el.name==='classification-color') {
      t().form.color=el.value;
      const preview=panel.querySelector('.gw-class-default-symbol .gw-glyph');
      if(preview){preview.dataset.accent=el.value;preview.innerHTML=iconMarkup('folder',el.value);}
    }
    else if(el.id==='gw-class-parent') input(event);
    else if(el.id==='gw-class-scope') {t().scope=el.value;t().limit=20;refreshResults('[data-classification-selection]');refreshSelection();}
    else if(el.id==='gw-class-target') {t().target=el.value;refreshSelection();}
    else if(el.hasAttribute('data-class-asset')) {if(el.checked)t().selection.add(el.dataset.classAsset);else t().selection.delete(el.dataset.classAsset);refreshSelection();}
    else if(el.hasAttribute('data-class-select-all')) {for(const a of classificationSelection(state)) {if(el.checked)t().selection.add(a.id);else t().selection.delete(a.id);}refreshSelection();}
  }
  function keydown(event) {
    if(event.key==='Enter'&&!event.isComposing&&event.target.id==='gw-class-name') {event.preventDefault();save();}
  }
  return {handlers,input,change,keydown};
}
