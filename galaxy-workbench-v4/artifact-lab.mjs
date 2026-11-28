import * as THREE from "./vendor/three/three.module.js";
import { installArtifactLighting } from "./astral-artifacts.mjs";
import { createCelestialArtifact } from "./celestial-model.mjs";
import { celestialArtifacts } from "./celestial-kinds.mjs";
import { artifactVersions } from "./artifact-versions.mjs";

const canvas = document.querySelector("canvas");
const stage = canvas.parentElement;
const sampleList = document.querySelector(".lab-specimens");
const poster = stage.querySelector("img");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const sample = new URLSearchParams(location.search).get("model");
let selected = celestialArtifacts.find(model => model.id === sample) || celestialArtifacts[0];
let mode = "mixed", monochrome = false, paused = false;
let yaw = -.24, pitch = 0, pointer, frame = 0, visible = true;
let renderer, scene, camera, lighting, artifact;
let clock = .8, lastDraw = 0, stopped = false, sizeKey = "";

function imagePath(id, compact = false) {
  const key = compact ? id + "-icon" : id;
  return "./assets/artifacts/" + key + ".png?v=" + artifactVersions[key];
}

sampleList.innerHTML = celestialArtifacts.map(({ id, name, role }) =>
  `<button type="button" data-model="${id}" aria-label="${role} · ${name}" aria-pressed="false">
    <img src="${imagePath(id, true)}" width="112" height="112" alt="" loading="lazy" decoding="async">
    <span>${role}</span><strong>${name}</strong>
  </button>`).join("");

function request() {
  if (!frame && !stopped && renderer && visible && !document.hidden) frame = requestAnimationFrame(draw);
}

function draw(timestamp) {
  frame = 0;
  if (!artifact || !visible || document.hidden) return;
  const { width, height } = stage.getBoundingClientRect();
  if (!width || !height) return;
  const ratio = Math.min(devicePixelRatio, 1.5);
  const sizing = [width, height, ratio].join(":");
  if (sizing !== sizeKey) {
    sizeKey = sizing;
    const shortSide = Math.min(width, height);
    const halfWidth = 1.32 * width / shortSide, halfHeight = 1.32 * height / shortSide;
    camera.left = -halfWidth;
    camera.right = halfWidth;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
  }
  const moving = !reduced.matches && !paused;
  if (moving && lastDraw) clock += Math.min(.065, (timestamp - lastDraw) / 1000);
  lastDraw = timestamp;
  artifact.pose({ yaw, pitch, time: clock, pixelRatio: renderer.getPixelRatio() * 1.45, focus: .4 });
  renderer.render(scene, camera);
  stage.dataset.ready = "true";
  if (moving) request();
}

function show(model) {
  selected = model;
  document.querySelector("#lab-model-name").textContent = model.name;
  document.querySelector("#lab-model-english").textContent = model.english;
  document.querySelector("#lab-model-role").textContent = model.role;
  document.querySelector("#lab-model-detail").textContent = model.detail;
  document.querySelectorAll("[data-model]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.model === model.id)));
  poster.src = imagePath(model.id);
  stage.dataset.model = model.id;
  yaw = model.id === "celestial-reliquary" ? -.39 : -.24;
  pitch = 0;
  if (!renderer) return;
  if (artifact) { scene.remove(artifact.group); artifact.dispose(); }
  artifact = createCelestialArtifact(model.id, { detail: true });
  artifact.setMode(mode);
  artifact.setMonochrome(monochrome);
  scene.add(artifact.group);
  request();
}

function stopGraphics() {
  cancelAnimationFrame(frame);
  frame = 0;
  stopped = true;
  renderer = null;
  stage.dataset.ready = "false";
  document.querySelectorAll("[data-graphics]").forEach(button => { button.disabled = true; });
}

try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  scene = new THREE.Scene();
  lighting = installArtifactLighting(scene, renderer);
  camera = new THREE.OrthographicCamera(-2, 2, 1.32, -1.32, .1, 80);
  camera.position.set(0, 2.7, 8.8);
  camera.lookAt(0, 0, 0);
} catch { stopGraphics(); }

const resize = new ResizeObserver(request);
resize.observe(stage);
const viewport = new IntersectionObserver(entries => {
  visible = entries[0].isIntersecting;
  if (visible) request();
  else { cancelAnimationFrame(frame); frame = 0; lastDraw = 0; }
});
viewport.observe(stage);
document.addEventListener("visibilitychange", request);
reduced.addEventListener("change", request);
canvas.addEventListener("webglcontextlost", event => {
  event.preventDefault();
  artifact?.dispose();
  lighting?.dispose();
  renderer?.dispose();
  stopGraphics();
});

sampleList.addEventListener("click", event => {
  const button = event.target.closest("[data-model]");
  if (!button) return;
  const model = celestialArtifacts.find(item => item.id === button.dataset.model);
  if (model && model !== selected) show(model);
});

document.querySelectorAll("[data-display]").forEach(button => button.addEventListener("click", () => {
  mode = button.dataset.display;
  artifact?.setMode(mode);
  document.querySelectorAll("[data-display]").forEach(item => item.setAttribute("aria-pressed", String(item === button)));
  request();
}));

document.querySelector("#lab-turn").addEventListener("click", () => { yaw += Math.PI / 3; request(); });
document.querySelector("#lab-pause").addEventListener("click", event => {
  paused = !paused;
  event.currentTarget.setAttribute("aria-pressed", String(paused));
  event.currentTarget.textContent = paused ? "继续微动效" : "暂停微动效";
  request();
});
document.querySelector("#lab-mono").addEventListener("click", event => {
  monochrome = !monochrome;
  document.body.classList.toggle("lab-monochrome", monochrome);
  event.currentTarget.setAttribute("aria-pressed", String(monochrome));
  artifact?.setMonochrome(monochrome);
  request();
});

document.querySelectorAll("[data-size]").forEach(button => button.addEventListener("click", () => {
  sampleList.style.setProperty("--specimen-size", button.dataset.size + "px");
  document.querySelectorAll("[data-size]").forEach(item => item.setAttribute("aria-pressed", String(item === button)));
}));

canvas.addEventListener("pointerdown", event => {
  if (event.button !== 0) return;
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw, pitch };
  canvas.setPointerCapture(pointer.id);
});
canvas.addEventListener("pointermove", event => {
  if (pointer?.id !== event.pointerId) return;
  yaw = pointer.yaw + (event.clientX - pointer.x) * .012;
  pitch = THREE.MathUtils.clamp(pointer.pitch + (event.clientY - pointer.y) * .009, -1.48, 1.48);
  request();
});
for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
  canvas.addEventListener(event, () => { pointer = null; });
}
window.addEventListener("pagehide", event => {
  cancelAnimationFrame(frame);
  frame = 0;
  if (event.persisted) return;
  stopped = true;
  resize.disconnect();
  viewport.disconnect();
  artifact?.dispose();
  lighting?.dispose();
  renderer?.dispose();
});
window.addEventListener("pageshow", event => { if (event.persisted) request(); });
show(selected);
