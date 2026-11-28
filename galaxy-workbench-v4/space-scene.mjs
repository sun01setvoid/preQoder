import { installArtifactLighting } from "./astral-artifacts.mjs";
import * as THREE from "./vendor/three/three.module.js";
import { iconMarkup as icon } from "./icons.mjs";
import { createCosmicVolume, createStellarMarkers } from "./cosmic-structure.mjs";

const seed = () => {
  let value = 76141;
  return () => ((value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 4294967296);
};

const pointVertex = `
  attribute float pointSize;
  attribute float strength;
  varying vec3 vColor;
  varying float vStrength;
  uniform float resolutionScale;
  void main() {
    vColor = color;
    vStrength = strength;
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewPosition;
    gl_PointSize = clamp(pointSize * resolutionScale / -viewPosition.z, 1.0, 68.0);
  }`;

const pointFragment = `
  varying vec3 vColor;
  varying float vStrength;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float r = length(p);
    float halo = exp(-r * r * 22.0);
    float core = exp(-r * r * 270.0);
    float alpha = (halo * 0.32 + core * 0.90) * vStrength;
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(vColor, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function starField(random, count, galaxy, resolutionScale) {
  const positions = [], colors = [], sizes = [], strengths = [];
  const warm = new THREE.Color("#ffdab0"), ice = new THREE.Color("#7cbbff"), white = new THREE.Color("#e4eeff");
  for (let index = 0; index < count; index++) {
    let radius;
    if (galaxy) {
      radius = Math.pow(random(), 1.05) * 31;
      const arm = (index % 4) * Math.PI / 2;
      const angle = arm + radius * .21 + (random() + random() - 1) * (.34 + radius * .008);
      positions.push(Math.cos(angle) * radius, (random() + random() - 1) * (.45 + radius * .045), Math.sin(angle) * radius);
    } else {
      radius = random() * 70;
      positions.push((random() - .5) * 150, (random() - .5) * 100, -radius - 15);
    }
    const color = galaxy ? warm.clone().lerp(ice, Math.min(1, radius / 18)).lerp(white, random() * .38) : white.clone().lerp(ice, random() * .8);
    colors.push(color.r, color.g, color.b);
    sizes.push(galaxy ? .025 + random() ** 12 * .8 : .065 + random() ** 10 * 1.1);
    strengths.push(galaxy ? .12 + random() * .47 : .25 + random() * .55);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("pointSize", new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute("strength", new THREE.Float32BufferAttribute(strengths, 1));
  const material = new THREE.ShaderMaterial({ vertexShader: pointVertex, fragmentShader: pointFragment,
    uniforms: { resolutionScale: { value: resolutionScale } }, vertexColors: true,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  return new THREE.Points(geometry, material);
}



export function createSpaceScene(stage) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = document.createElement("canvas");
  canvas.className = "gw-space";
  canvas.setAttribute("aria-hidden", "true");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  } catch {
    stage.dataset.space = "fallback";
    return { update() {} };
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.setClearColor(0x020306, 1);
  stage.prepend(canvas);

  const scene = new THREE.Scene();
  const artifactLighting = installArtifactLighting(scene, renderer);
  const camera = new THREE.PerspectiveCamera(40, 1, .1, 200);
  const referenceCamera = new THREE.PerspectiveCamera(40, 1, .1, 200);
  referenceCamera.position.set(0, 22, 66);
  referenceCamera.lookAt(0, 0, -1);
  referenceCamera.updateMatrixWorld();
  const galaxy = new THREE.Group();
  const random = seed();
  const cosmos = createCosmicVolume(random, stage.clientHeight * 1.5, stage.clientWidth < 600);
  const farStars = starField(random, 1100, false, stage.clientHeight * 1.4);
  galaxy.add(cosmos.group);
  galaxy.position.set(0, 0, 0);
  galaxy.rotation.set(.28, 0, -.20);
  scene.add(galaxy, farStars);
  const makeMarker = createStellarMarkers();
  cosmos.ready.then(info => {
    if(disposed||info.cancelled)return;
    stage.dataset.structure = "complete";
    stage.dataset.galaxyMedium = "particles";
    stage.dataset.stellarPoints = String(info.points);
    update();
  }).catch(() => {if(!disposed){stage.dataset.structure = "partial";update();}});

  const records = new Map();
  const motions = new Map();
  const rayPoint = new THREE.Vector3(), direction = new THREE.Vector3(), projected = new THREE.Vector3();
  let width = 0, height = 0, visible = true, paused = false, disposed = false;
  let frame = 0, lastTime = 0, count = 0, travel = 0, zoom = 1;
  let pointerX = 0, pointerY = 0, cameraX = 0, cameraY = 0, cameraDepth = 66, yaw = 0, pitch = 0;
  let drag = null, pendingUntil = 0, presetView = 0, visualPitch = 0;
  let drawConnections = null;

  function motionFor(button, point) {
    let motion = motions.get(button);
    if (!motion) {
      const x = point?.x ?? (Number.parseFloat(button.style.getPropertyValue("--x")) || 0);
      const y = point?.y ?? (Number.parseFloat(button.style.getPropertyValue("--y")) || 0);
      motion = { x, y, fromX: x, fromY: y, toX: x, toY: y, started: performance.now(),
        alpha: 1, fromAlpha: 1, toAlpha: 1, fadeStarted: performance.now() };
      motions.set(button, motion);
      button.style.setProperty("--x", x); button.style.setProperty("--y", y);
    }
    return motion;
  }

  function sample(motion, time) {
    const fraction = reduced.matches ? 1 : Math.min(1, Math.max(0, (time - motion.started) / 360));
    const ease = 1 - (1 - fraction) ** 4;
    motion.x = motion.fromX + (motion.toX - motion.fromX) * ease;
    motion.y = motion.fromY + (motion.toY - motion.fromY) * ease;
  }

  function move(button, point) {
    const motion = motionFor(button, point);
    if (motion.toX === point.x && motion.toY === point.y) return;
    const now = performance.now();
    sample(motion, now);
    motion.fromX = motion.x; motion.fromY = motion.y;
    motion.toX = point.x; motion.toY = point.y; motion.started = now;
    if (reduced.matches) {
      sample(motion, now);
      button.style.setProperty("--x", motion.x); button.style.setProperty("--y", motion.y);
    }
    update();
  }

  function ornament(button) {
    const record = makeMarker(button);
    scene.add(record.group);
    return record;
  }

  function size() {
    const safeWidth = stage.querySelector(".gw-marks").clientWidth;
    if (width === stage.clientWidth && height === stage.clientHeight && Number(canvas.dataset.safeWidth)===safeWidth) return;
    canvas.dataset.safeWidth=String(safeWidth);
    width = stage.clientWidth;
    height = stage.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    referenceCamera.aspect = width / height;
    referenceCamera.updateProjectionMatrix();
    const offset = (width - safeWidth) / 2;
    camera.setViewOffset(width, height, offset, 0, width, height);
    referenceCamera.setViewOffset(width, height, offset, 0, width, height);
    galaxy.scale.setScalar(Math.min(1, safeWidth / (height * 1.3)));
    farStars.material.uniforms.resolutionScale.value = height * renderer.getPixelRatio() * 1.4;
    cosmos.setResolution(height * renderer.getPixelRatio() * 1.5);
  }

  function placeLabels(buttons, time) {
    const occupied = [];
    const priority = button => (button.classList.contains("is-focus") ? 5 : 0) - (button.classList.contains("is-leaving") ? 10 : 0);
    for (const button of [...buttons].sort((a, b) => priority(b) - priority(a))) {
      const motion = motions.get(button);
      const parts = [...button.querySelectorAll(".gw-node-label, .gw-node-count")];
      const boxes = parts.map(part => part.getBoundingClientRect());
      if (!motion || !boxes.length) continue;
      const box = { left: Math.min(...boxes.map(b => b.left)), right: Math.max(...boxes.map(b => b.right)),
        top: Math.min(...boxes.map(b => b.top)), bottom: Math.max(...boxes.map(b => b.bottom)) };
      const blocked = occupied.some(other => box.left < other.right + 5 && box.right > other.left - 5 && box.top < other.bottom + 4 && box.bottom > other.top - 4);
      let alpha = 0;
      if (!blocked && motion.alpha > .006) {
        if (motion.labelStarted == null) motion.labelStarted = time;
        alpha = reduced.matches ? 1 : Math.min(1, Math.max(0, (time - motion.labelStarted) / 100));
        if (button.classList.contains("is-leaving")) alpha *= Math.max(0, 1 - (time - motion.fadeStarted) / 75);
        if (alpha > 0 || !button.classList.contains("is-leaving")) occupied.push(box);
      } else motion.labelStarted = null;
      for (const part of parts) part.style.opacity = alpha.toFixed(3);
    }
  }

  function draw(time) {
    frame = 0;
    if (disposed || !visible || document.hidden) return;
    const moving = !reduced.matches && !paused;
    const interval = width < 500 ? 31 : 15;
    if (moving && time - lastTime < interval) { request(); return; }
    const delta = Math.min(.08, Math.max(0, (time - lastTime) / 1000));
    lastTime = time;
    size();
    if (!width || !height) return;
    if (!paused) {
      cameraX += ((reduced.matches ? 0 : pointerX) - cameraX) * .075;
      cameraY += ((reduced.matches ? 0 : pointerY) - cameraY) * .075;
    }
    const targetDepth = 66 / zoom - Math.min(travel, 3) * 2.5;
    cameraDepth += (targetDepth - cameraDepth) * (moving ? .18 : 1);
    camera.position.set(cameraX * 3.4, 22 + cameraY * 2, cameraDepth);
    camera.lookAt(0, 0, -1);
    camera.updateMatrixWorld();
    visualPitch += (pitch - visualPitch) * (moving ? .18 : 1);
    galaxy.rotation.x = .28 + visualPitch;
    galaxy.rotation.z = -.20;
    galaxy.rotation.y = yaw;
    const bounds = canvas.getBoundingClientRect();
    const pathBottom=stage.parentElement.querySelector('.gw-crumbs').getBoundingClientRect().bottom;
    const contentTop=Math.max(3,pathBottom-bounds.top+10);
    const buttons = [...stage.querySelectorAll(".gw-node")];
    const live = new Set(buttons);
    for (const [button, record] of records) {
      if (!live.has(button)) {
        scene.remove(record.group);
        if (record.dispose) record.dispose();
        else { record.material.dispose(); record.orbitMaterial.dispose(); }
        records.delete(button);
        motions.delete(button);
      }
    }
    for (const [index, button] of buttons.entries()) {
      const motion = motionFor(button);
      sample(motion, time);
      button.style.setProperty("--x", motion.x.toFixed(3));
      button.style.setProperty("--y", motion.y.toFixed(3));
      const targetAlpha = button.classList.contains("is-leaving") ? 0 : 1;
      if (motion.toAlpha !== targetAlpha) {
        motion.fromAlpha = motion.alpha; motion.toAlpha = targetAlpha; motion.fadeStarted = time;
      }
      const fade = reduced.matches ? 1 : Math.min(1, Math.max(0, (time - motion.fadeStarted) / 140));
      motion.alpha = motion.fromAlpha + (motion.toAlpha - motion.fromAlpha) * (1 - (1 - fade) ** 2);
      button.style.opacity = motion.alpha.toFixed(3);
      const symbol = button.querySelector("[data-symbol]")?.dataset.symbol;
      let record = records.get(button);
      if (record && (record.symbol !== symbol || record.accent !== (button.dataset.accent||''))) {
        scene.remove(record.group);
        if (record.dispose) record.dispose();
        else { record.material.dispose(); record.orbitMaterial.dispose(); }
        records.delete(button); record = null;
      }
      if (!record) { record = ornament(button); records.set(button, record); }
      record.group.visible = motion.alpha > .006;
      record.material.opacity = motion.alpha;
      const color = button.classList.contains("is-evidence") || button.classList.contains("is-draft") ? "#ffe0b1" : symbol?.includes("prompt") ? "#e2e8ff" : "#e8e5dd";
      if (color && color !== record.color) {
        record.material.color.set(color); record.material.emissive.set(color);
        record.orbitMaterial.color.set(color); record.color = color;
      }
      const mark = button.firstElementChild.getBoundingClientRect();
      const x = mark.x - bounds.x + mark.width / 2 - record.offsetX;
      const y = mark.y - bounds.y + mark.height / 2 - record.offsetY;
      rayPoint.set(x / width * 2 - 1, 1 - y / height * 2, .5).unproject(referenceCamera);
      direction.copy(rayPoint).sub(referenceCamera.position).normalize();
      const depth = button.classList.contains("is-focus") ? 3.5 : -5 + (index % 4) * 3;
      const distance = (depth - referenceCamera.position.z) / direction.z;
      record.group.position.copy(referenceCamera.position).addScaledVector(direction, distance);
      projected.copy(record.group.position).project(camera);
      const buttonBounds = button.getBoundingClientRect();
      const desiredX = (projected.x + 1) * width / 2 - x;
      const desiredY = (1 - projected.y) * height / 2 - y;
      const left = buttonBounds.x - bounds.x - record.offsetX;
      const top = buttonBounds.y - bounds.y - record.offsetY;
      const offsetX = THREE.MathUtils.clamp(desiredX, Math.max(-24, 3 - left), Math.min(24, width - left - buttonBounds.width - 3));
      const offsetY = THREE.MathUtils.clamp(desiredY, Math.max(-18, contentTop - top), Math.min(18, height - top - buttonBounds.height - 3));
      button.style.translate = `${offsetX.toFixed(2)}px ${offsetY.toFixed(2)}px`;
      record.offsetX = offsetX; record.offsetY = offsetY;
      // Keep labels inside the canvas when the selected camera gets close.
      // Meshes and labels share the same projected anchor, including this bound.
      if (Math.abs(desiredX - offsetX) > .1 || Math.abs(desiredY - offsetY) > .1) {
        rayPoint.set((x + offsetX) / width * 2 - 1, 1 - (y + offsetY) / height * 2, .5).unproject(camera);
        direction.copy(rayPoint).sub(camera.position).normalize();
        record.group.position.copy(camera.position).addScaledVector(direction, (depth - camera.position.z) / direction.z);
      }
      const focus = button.classList.contains("is-focus");
      const hovered = button.matches(":hover, :focus-visible");
      const targetScale = (focus ? 1.1 : .72) * (hovered ? 1.12 : 1) * (height < 500 ? 2.0 : 1.7);
      record.group.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), moving ? .15 : 1);
      record.group.rotation.set(0, 0, 0);
      record.ring.quaternion.copy(camera.quaternion);
      record.material.emissiveIntensity = hovered ? .32 : focus ? .15 : .045;
      record.orbitMaterial.opacity = (hovered || focus ? .22 : 0) * motion.alpha;
      record.setAppearance?.(motion.alpha, hovered, focus, cameraX, cameraY, reduced.matches);
    }
    placeLabels(buttons, time);
    renderer.render(scene, camera);
    canvas.dataset.meshes = String(renderer.info.render.calls);
    canvas.dataset.triangles = String(renderer.info.render.triangles);
    drawConnections?.();
    canvas.dataset.frames = String(++count);
    canvas.dataset.objects = String(records.size);
    canvas.dataset.camera = camera.position.toArray().map(value => value.toFixed(2)).join(",");
    stage.dataset.space = "ready";
    if (moving || time < pendingUntil) request();
  }

  function request() {
    if (!frame && !disposed && visible && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function update(options = {}) {
    travel = options.travel ?? travel;
    pendingUntil = performance.now() + (reduced.matches ? 0 : 650);
    request();
  }

  const controls = document.createElement("div");
  controls.className = "gw-space-controls";
  controls.setAttribute("role", "group"); controls.setAttribute("aria-label", "星图视角");
  controls.innerHTML = [["view", "切换星系视角"], ["in", "拉近星系"], ["out", "拉远星系"], ["reset", "复位视角"], ["pause", "暂停星空动效"]]
    .map(([name, label]) => `<button type="button" data-space-action="${name}" aria-label="${label}" title="${label}">${icon(name)}</button>`).join("");
  stage.parentElement.querySelector(".gw-legend").append(controls);
  controls.addEventListener("click", event => {
    const button = event.target.closest("[data-space-action]");
    if (!button) return;
    const action = button.dataset.spaceAction;
    if (action === "view") {
      presetView = (presetView + 1) % 3;
      pitch = [0, .99, -.60][presetView];
      yaw = 0;
      stage.dataset.cosmicView = ["oblique", "face-on", "edge-on"][presetView];
      button.title = ["倾斜视角", "俯视星系", "侧视星系"][presetView];
    }
    else if (action === "in") zoom = Math.min(1.35, zoom + .12);
    else if (action === "out") zoom = Math.max(.8, zoom - .12);
    else if (action === "reset") { zoom = 1; yaw = pitch = pointerX = pointerY = 0; presetView = 0; stage.dataset.cosmicView = "oblique"; controls.querySelector('[data-space-action="view"]').title = "倾斜视角";  }
    else {
      paused = !paused;
      button.setAttribute("aria-label", paused ? "继续星空动效" : "暂停星空动效");
      button.title = paused ? "继续星空动效" : "暂停星空动效";
      button.innerHTML = icon(paused ? "play" : "pause");
    }
    stage.dataset.spacePaused = String(paused);
    update();
  });
  stage.addEventListener("pointermove", event => {
    if (reduced.matches || paused) return;
    const box = stage.getBoundingClientRect();
    pointerX = (event.clientX - box.x) / box.width * 2 - 1;
    pointerY = (event.clientY - box.y) / box.height * 2 - 1;
    if (drag && drag.id === event.pointerId) {
      yaw = drag.yaw + (event.clientX - drag.x) * .006;
      pitch = THREE.MathUtils.clamp(drag.pitch + (event.clientY - drag.y) * .003, -.52, .72);
    }
    request();
  });
  stage.addEventListener("pointerdown", event => {
    if (event.target.closest("button") || event.button !== 0 || reduced.matches || paused) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw, pitch };
    stage.setPointerCapture(event.pointerId);
    stage.dataset.dragging = "true";
  });
  const finishDrag = () => { drag = null; delete stage.dataset.dragging; };
  stage.addEventListener("pointerup", finishDrag);
  stage.addEventListener("pointercancel", finishDrag);
  stage.addEventListener("pointerleave", () => { pointerX = pointerY = 0; request(); });
  stage.addEventListener("focusin", () => update());
  stage.addEventListener("pointerover", () => update());
  document.addEventListener("visibilitychange", request);
  reduced.addEventListener("change", () => update());
  const viewport = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; if (visible) update(); });
  viewport.observe(stage);
  const observer = new MutationObserver(() => update());
  observer.observe(stage.querySelector(".gw-marks"), { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "data-node"] });
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault(); disposed = true; stage.dataset.space = "fallback";
    for (const button of records.keys()) {
      button.style.removeProperty("translate"); button.style.removeProperty("opacity");
    }
    drawConnections?.();
    cosmos.dispose();farStars.geometry.dispose();farStars.material.dispose();
    for(const record of records.values())record.dispose?.();records.clear();motions.clear();
    artifactLighting.dispose();
    controls.remove(); cancelAnimationFrame(frame); viewport.disconnect(); observer.disconnect();
  });
  update();
  return { update, move, setConnections(painter) { drawConnections = painter; } };
}
