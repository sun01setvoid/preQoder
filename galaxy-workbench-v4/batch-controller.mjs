import { bytesPerMiB, maxMaterialLimitMiB, storageBudget, storeMaterials, validMaterialLimit } from "./material-storage.mjs";
import { maxBatchFiles, readBatchItem } from "./materials.mjs";
import { rememberEvent } from "./workspace.mjs";

export function createBatchActions(state, { commit, panel, renderPanel }) {
  const refresh = () => { if (state.mode === "shelf") renderPanel(); };

  async function readBatch(files) {
    if (!files.length) return;
    const batch = { total: files.length, items: [], status: "reading", current: "", report: "" };
    state.batch = batch;
    if (files.length > maxBatchFiles) {
      batch.status = "error";
      batch.report = `一次可选择最多 ${maxBatchFiles} 份材料。请分批添加。`;
      refresh();
      return;
    }
    for (const [index, file] of files.entries()) {
      batch.current = file.name;
      refresh();
      try {
        const materials = await readBatchItem(file);
        if (state.batch !== batch) return;
        batch.items.push({ index, name: file.name, materials, selected: true });
      } catch (error) {
        if (state.batch !== batch) return;
        batch.items.push({ index, name: file.name, error: error.message || "无法读取文件，请确认文件可正常打开。" });
      }
    }
    batch.status = "ready";
    refresh();
  }

  function cancelBatch() {
    state.batch = null;
    refresh();
  }

  async function saveBatch() {
    const batch = state.batch;
    if (batch?.status !== "ready") return;
    const selected = batch.items.filter(item => item.selected);
    if (!selected.length) return;
    await commit(workspace => {
      const results = storeMaterials(workspace, selected.flatMap(item => item.materials));
      const added = results.filter(result => result.status === "added").length;
      const existing = results.filter(result => result.status === "existing").length;
      const full = results.length - added - existing;
      if (added) rememberEvent(workspace, "批量保存原文", `新增 ${added} 项，可从资料箱继续整理`);
      return {
        report: `新增 ${added} 项 · 已有 ${existing} 项 · 容量不足 ${full} 项`,
        results,
      };
    }, summary => summary.report, summary => {
      let offset = 0;
      for (const item of selected) {
        const results = summary.results.slice(offset, offset + item.materials.length);
        item.results = results;
        item.materials = item.materials.filter((_, index) => results[index].status === "full");
        item.selected = item.materials.length > 0;
        offset += results.length;
      }
      batch.report = summary.report;
      batch.status = batch.items.some(item => item.materials?.length) ? "ready" : "saved";
      refresh();
    });
  }

  async function saveLimit() {
    const value = panel.querySelector("#gw-material-limit")?.valueAsNumber;
    const { used } = storageBudget(state.workspace);
    if (!validMaterialLimit(value) || value * bytesPerMiB < used) {
      state.materialBudgetError = !validMaterialLimit(value) ? `请输入 1–${maxMaterialLimitMiB} MiB 之间的整数。` : "上限低于目前使用量。";
      refresh();
      return;
    }
    state.materialBudgetError = "";
    await commit(workspace => { workspace.materialLimitMiB = value; }, `原文容量上限已设为 ${value} MiB`);
  }

  return { readBatch, cancelBatch, saveBatch, saveLimit };
}
