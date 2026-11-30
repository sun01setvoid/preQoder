export const bytesPerMiB = 1024 * 1024;
export const defaultMaterialLimitMiB = 16;
export const maxMaterialLimitMiB = 32;
export const maxVideoPictures = 48;
const encoder = new TextEncoder();

export function validMaterialLimit(value) {
  return Number.isInteger(value) && value >= 1 && value <= maxMaterialLimitMiB;
}

export function validMaterialPreview(value) {
  return typeof value === "string" && value.length <= 2 * bytesPerMiB && /^data:image\/(?:webp|png);base64,[a-zA-Z0-9+/]+=*$/.test(value);
}

export function validVideoPictures(value) {
  return Array.isArray(value) && value.length <= maxVideoPictures &&
    new Set(value.map(frame=>frame?.start)).size === value.length &&
    value.every(frame=>Number.isFinite(frame?.start) && frame.start >= 0 && frame.start <= 600 &&
      validMaterialPreview(frame.preview) && frame.preview.length <= 240 * 1024);
}

export function materialURL(value) {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
}

const credentialKeys = new Set(["apikey","accesstoken","accesskey","accesskeyid","authtoken","authorization",
  "bearer","clientsecret","credential","jwt","password","privatekey","refreshtoken","session","sessionid",
  "signature","sig","token","xamzcredential","xamzsecuritytoken","xamzsignature","xgoogcredential","xgoogsignature"]);

export function hasLinkCredentials(url) {
  return Boolean(url.username || url.password || [...url.searchParams.keys()].some(key=>
    credentialKeys.has(key.toLowerCase().replace(/[-_]/g,""))));
}

function materialBytes(material) {
  return encoder.encode(material.text).length + encoder.encode(material.url || "").length +
    encoder.encode(material.sourceInfo?.originalUrl || "").length + (material.preview?.length || 0) +
    (material.pictures?.reduce((total,frame)=>total + frame.preview.length,0) || 0);
}

export function storageBudget(workspace) {
  const limit = workspace.materialLimitMiB ?? defaultMaterialLimitMiB;
  const used = workspace.materials.reduce((total, item) => total + materialBytes(item), 0);
  return { limit, used, available: Math.max(0, limit * bytesPerMiB - used) };
}

function samePictures(left = [],right = []) {
  return left.length === right.length && left.every((frame,index)=>frame.start === right[index].start && frame.preview === right[index].preview);
}

function sameMaterial(left, right) {
  return left.type === right.type && (left.type === "pending" ? left.url === right.url :
    left.text === right.text && left.name === right.name && left.url === right.url && left.mediaName === right.mediaName &&
      left.preview === right.preview && left.sourceInfo?.originalUrl === right.sourceInfo?.originalUrl &&
      left.sourceInfo?.evidence === right.sourceInfo?.evidence && samePictures(left.pictures,right.pictures));
}

export function storeMaterials(workspace, materials) {
  let { available } = storageBudget(workspace);
  return materials.map(material => {
    const existing = workspace.materials.find(prior => sameMaterial(prior, material));
    if (existing) return { status: "existing", material: existing };
    const size = materialBytes(material);
    if (size > available) return { status: "full" };
    const saved = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), ...material };
    workspace.materials.unshift(saved);
    available -= size;
    return { status: "added", material: saved };
  });
}

export function storeMaterial(workspace, material) {
  const [result] = storeMaterials(workspace, [material]);
  if (result.status === "full") throw new Error("资料箱达到原文容量上限，请在资料箱调整上限后重试。");
  return result.material;
}
