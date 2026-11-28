export const locationRoot = "location@root";

export function indexLocations(workspace) {
  const nodes = new Map();
  const assetParents = new Map();
  const addNode = (id, label, symbol, parent) => {
    if (nodes.has(id)) return nodes.get(id);
    const node = { id, label, symbol, parent: parent?.id || "", folders: [], assets: [], count: 0 };
    nodes.set(id, node);
    if (parent) parent.folders.push(node);
    return node;
  };
  const root = addNode(locationRoot, "全部来源", "archive");
  const directories = new Map(workspace.directories.map(directory => [directory.id, directory]));
  const snapshot = { id: "location@snapshot", label: "E:/skills 快照", symbol: "folder" };
  const materials = { id: "location@materials", label: "素材生成", symbol: "source" };
  for (const asset of workspace.assets) {
    const source = asset.source;
    const disk = source.type === "directory" && directories.get(source.directoryId);
    const origin = disk ? { id: "location@directory:" + disk.id, label: disk.label, symbol: "folder" } :
      source.type === "material" ? materials : snapshot;
    let parent = addNode(origin.id, origin.label, origin.symbol, root);
    root.count++;
    parent.count++;
    if (source.type !== "material") {
      const folders = source.path.split("/").filter(Boolean).slice(0, -1);
      const keys = [origin.id];
      for (const name of folders) {
        keys.push(name);
        parent = addNode("location@folder:" + JSON.stringify(keys), name, "folder", parent);
        parent.count++;
      }
    }
    parent.assets.push(asset);
    assetParents.set(asset.id, parent.id);
  }
  for (const node of nodes.values()) {
    node.folders.sort((first, second) => first.label.localeCompare(second.label, "zh-CN", { numeric: true }));
  }
  return { nodes, assetParents };
}

export function locationLineage(index, id) {
  const output = [];
  for (let node = index.nodes.get(id); node; node = index.nodes.get(node.parent)) output.unshift(node);
  return output;
}
