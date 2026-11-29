import { createCelestialGeometryCache } from "./celestial-model.mjs";
import { artifactDepthScale } from "./celestial-kinds.mjs";
import { installArtifactLighting } from "./astral-artifacts.mjs";
import * as THREE from "./vendor/three/three.module.js";
import { iconMarkup as icon } from "./icons.mjs";
import { createCosmicVolume, createStellarMarker } from "./cosmic-structure.mjs";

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



// Identical opaque surfaces share a draw call. Tinted, fading, and refractive
// surfaces keep their own material and render order.
function createSolidBatches(scene) {
  const batches = new Map();
  function release(batch) {
    scene.remove(batch);
    batch.material.dispose();
    batch.dispose();
  }
  return {
    update(records) {
      const surfaces = new Map();
      for (const record of records.values()) {
        if (!record.group.visible) continue;
        for (const mesh of record.sharedSolids) {
          mesh.visible = true;
          if (mesh.material.transparent || mesh.material.opacity !== 1) continue;
          if (!surfaces.has(mesh.geometry)) surfaces.set(mesh.geometry, []);
          surfaces.get(mesh.geometry).push(mesh);
        }
      }
      for (const batch of batches.values()) batch.visible = false;
      for (const [geometry, meshes] of surfaces) {
        if (meshes.length < 2) continue;
        let batch = batches.get(geometry);
        if (!batch || batch.instanceMatrix.count < meshes.length) {
          if (batch) release(batch);
          const original = meshes[0].material;
          const material = original.clone();
          material.onBeforeCompile = original.onBeforeCompile;
          batch = new THREE.InstancedMesh(geometry, material, Math.ceil(meshes.length / 8) * 8);
          batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          batch.frustumCulled = false;
          scene.add(batch);
          batches.set(geometry, batch);
        }
        batch.visible = true;
        batch.count = meshes.length;
        for (const [index, mesh] of meshes.entries()) {
          mesh.updateWorldMatrix(true, false);
          batch.setMatrixAt(index, mesh.matrixWorld);
          mesh.visible = false;
        }
        batch.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      for (const batch of batches.values()) release(batch);
      batches.clear();
    },
  };
}

function showFallbackNote(stage) {
  if (stage.querySelector(".gw-space-note")) return;
  const note = document.createElement("p");
  note.className = "gw-space-note";
  note.setAttribute("role", "status");
  note.textContent = "当前设备不支持 3D，已切换为平面星图";
  stage.append(note);
}

export function createSpaceScene(stage) {
  const workbench = stage.closest("#galaxy-workbench");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = document.createElement("canvas");
  canvas.className = "gw-space";
  canvas.setAttribute("aria-hidden", "true");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  } catch {
    stage.dataset.space = "fallback";
    showFallbackNote(stage);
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
  cosmos.ready.then(info => {
    if(disposed||info.cancelled)return;
    stage.dataset.structure = "complete";
    stage.dataset.galaxyMedium = "particles";
    stage.dataset.stellarPoints = String(info.points);
    update();
  }).catch(() => {if(!disposed){stage.dataset.structure = "partial";update();}});

  const geometryCache = createCelestialGeometryCache();
  const solidBatches = createSolidBatches(scene);
  const records = new Map();
  const motions = new Map();
  const rayPoint = new THREE.Vector3(), direction = new THREE.Vector3(), projected = new THREE.Vector3();
  const viewPoint = new THREE.Vector3(), markerScale = new THREE.Vector3();
  let width = 0, height = 0, visible = true, paused = false, disposed = false;
  let frame = 0, lastTime = 0, count = 0, travel = 0, zoom = 1, visualTime = 0;
  let openingTime = 0, openingLength = 0;
  let pointerX = 0, pointerY = 0, cameraX = 0, cameraY = 0, cameraDepth = 66, yaw = 0, pitch = 0;
  let inputX = 0, inputY = 0, pointerPending = false;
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

  function setOpacity(element, opacity) {
    const value = String(Math.round(opacity * 1000) / 1000);
    if (element.style.opacity !== value) element.style.opacity = value;
  }

  function placeLabels(layout, time) {
    const occupied = [];
    const priority = ({ focus, leaving, hovered }) => (focus ? 5 : 0) + (hovered ? 4 : 0) - (leaving ? 10 : 0);
    for (const entry of layout.sort((a, b) => priority(b) - priority(a))) {
      const { motion, parts, labelBounds, leaving, shiftX, shiftY, focus, hovered } = entry;
      if (!labelBounds.length) continue;
      const box = {
        left: Math.min(...labelBounds.map(rect => rect.left)) + shiftX,
        right: Math.max(...labelBounds.map(rect => rect.right)) + shiftX,
        top: Math.min(...labelBounds.map(rect => rect.top)) + shiftY,
        bottom: Math.max(...labelBounds.map(rect => rect.bottom)) + shiftY,
      };
      const blocked = occupied.some(other =>
        box.left < other.right + 5 && box.right > other.left - 5 &&
        box.top < other.bottom + 4 && box.bottom > other.top - 4);
      let alpha = 0;
      // The focused / hovered node always shows its name, even if its label
      // overlaps another node's; it claims the space first (see priority).
      if ((!blocked || focus || hovered) && motion.alpha > .006) {
        motion.labelStarted ??= time;
        alpha = reduced.matches ? 1 : Math.min(1, Math.max(0, (time - motion.labelStarted) / 100));
        if (leaving) alpha *= Math.max(0, 1 - (time - motion.fadeStarted) / 75);
        if (alpha > 0 || !leaving) occupied.push(box);
      } else motion.labelStarted = null;
      for (const part of parts) setOpacity(part, alpha);
    }
  }

  function draw(time) {
    frame = 0;
    if (disposed || !visible || document.hidden) return;
    const moving = !reduced.matches && !paused;
    const openingActive = openingLength > 0 && time - openingTime < openingLength;
    const interacting = drag || openingActive || time < pendingUntil;
    const interval = interacting ? 0 : width < 500 ? 31 : 15;
    if (moving && time - lastTime < interval) { request(); return; }
    const delta = Math.min(.08, Math.max(0, (time - lastTime) / 1000));
    lastTime = time;
    if (moving) visualTime += delta;
    const opening = moving && openingLength ? Math.max(0, 1 - (time - openingTime) / openingLength) ** 3 : 0;
    size();
    if (!width || !height) return;
    if (pointerPending) {
      pointerPending = false;
      const box = stage.getBoundingClientRect();
      pointerX = (inputX - box.x) / box.width * 2 - 1;
      pointerY = (inputY - box.y) / box.height * 2 - 1;
    }
    const frameStep = delta * 60;
    const pointerEase = 1 - .925 ** frameStep;
    const viewEase = moving ? 1 - .82 ** frameStep : 1;
    if (!paused) {
      cameraX += ((reduced.matches ? 0 : pointerX) - cameraX) * pointerEase;
      cameraY += ((reduced.matches ? 0 : pointerY) - cameraY) * pointerEase;
    }
    const targetDepth = 66 / zoom - Math.min(travel, 3) * 2.5;
    cameraDepth += (targetDepth - cameraDepth) * viewEase;
    camera.position.set(cameraX * 3.4 - opening * 3, 22 + cameraY * 2 + opening * 3.2, cameraDepth + opening * 12);
    camera.lookAt(0, 0, -1);
    camera.updateMatrixWorld();
    visualPitch += (pitch - visualPitch) * viewEase;
    galaxy.position.y = workbench.dataset.presentation === "true" && width > 900 ? -3.2 : 0;
    galaxy.rotation.x = .28 + visualPitch + opening * .20;
    galaxy.rotation.z = -.20;
    galaxy.rotation.y = yaw + opening * .12;
    const bounds = canvas.getBoundingClientRect();
    const pathBottom=stage.parentElement.querySelector('.gw-crumbs').getBoundingClientRect().bottom;
    const contentTop=Math.max(3,pathBottom-bounds.top+10);
    const buttons = [...stage.querySelectorAll(".gw-node")];
    const live = new Set(buttons);
    for (const [button, record] of records) {
      if (!live.has(button)) {
        scene.remove(record.group);
        record.dispose();
        records.delete(button);
        motions.delete(button);
      }
    }
    // Apply the motion to every node, then measure the entire layout together.
    for (const button of buttons) {
      const motion = motionFor(button);
      sample(motion, time);
      const x = motion.x.toFixed(3), y = motion.y.toFixed(3);
      if (button.style.getPropertyValue("--x") !== x) button.style.setProperty("--x", x);
      if (button.style.getPropertyValue("--y") !== y) button.style.setProperty("--y", y);
      const targetAlpha = button.classList.contains("is-leaving") ? 0 : 1;
      if (motion.toAlpha !== targetAlpha) {
        motion.fromAlpha = motion.alpha; motion.toAlpha = targetAlpha; motion.fadeStarted = time;
      }
      const fade = reduced.matches ? 1 : Math.min(1, Math.max(0, (time - motion.fadeStarted) / 140));
      motion.alpha = motion.fromAlpha + (motion.toAlpha - motion.fromAlpha) * (1 - (1 - fade) ** 2);
      setOpacity(button, motion.alpha);
    }

    const layout = buttons.map(button => {
      const parts = [...button.querySelectorAll(".gw-node-label, .gw-node-count")];
      return {
        button, parts, motion: motions.get(button),
        mark: button.firstElementChild.getBoundingClientRect(),
        buttonBounds: button.getBoundingClientRect(),
        labelBounds: parts.map(part => part.getBoundingClientRect()),
        focus: button.classList.contains("is-focus"),
        leaving: button.classList.contains("is-leaving"),
        hovered: button.matches(":hover, :focus-visible"),
      };
    });
    const linkBounds = stage.querySelector(".gw-links").getBoundingClientRect();
    const anchors = new Map();
    for (const [index, entry] of layout.entries()) {
      const { button, motion, mark, buttonBounds, focus, hovered } = entry;
      const depthScale = artifactDepthScale(Number(button.dataset.artifactDepth) || 0);
      const detail = mark.width * .76 * depthScale >= 64;
      let record = records.get(button);
      const oldOffsetX = record?.offsetX || 0, oldOffsetY = record?.offsetY || 0;
      if (record && (record.symbol !== button.dataset.artifact ||
          record.accent !== (button.dataset.accent || "#c4cedd") || record.detail !== detail)) {
        scene.remove(record.group);
        record.dispose();
        records.delete(button);
        record = null;
      }
      if (!record) {
        record = createStellarMarker(button, { detail, start: time, geometryCache });
        scene.add(record.group);
        records.set(button, record);
      }
      record.group.visible = motion.alpha > .006;
      const x = mark.x - bounds.x + mark.width / 2 - oldOffsetX;
      const y = mark.y - bounds.y + mark.height / 2 - oldOffsetY;
      rayPoint.set(x / width * 2 - 1, 1 - y / height * 2, .5).unproject(referenceCamera);
      direction.copy(rayPoint).sub(referenceCamera.position).normalize();
      const depth = focus ? 3.5 : -5 + (index % 4) * 3;
      const distance = (depth - referenceCamera.position.z) / direction.z;
      record.group.position.copy(referenceCamera.position).addScaledVector(direction, distance);
      projected.copy(record.group.position).project(camera);
      const desiredX = (projected.x + 1) * width / 2 - x;
      const desiredY = (1 - projected.y) * height / 2 - y;
      const left = buttonBounds.x - bounds.x - oldOffsetX;
      const top = buttonBounds.y - bounds.y - oldOffsetY;
      const offsetX = Number(THREE.MathUtils.clamp(desiredX, Math.max(-24, 3 - left), Math.min(24, width - left - buttonBounds.width - 3)).toFixed(2));
      const offsetY = Number(THREE.MathUtils.clamp(desiredY, Math.max(-18, contentTop - top), Math.min(18, height - top - buttonBounds.height - 3)).toFixed(2));
      const translation = `${offsetX}px ${offsetY}px`;
      if (button.style.translate !== translation) button.style.translate = translation;
      record.offsetX = offsetX; record.offsetY = offsetY;
      entry.shiftX = offsetX - oldOffsetX;
      entry.shiftY = offsetY - oldOffsetY;
      anchors.set(button, {
        x: mark.left + mark.width / 2 + entry.shiftX - linkBounds.left,
        y: mark.top + mark.height / 2 + entry.shiftY - linkBounds.top,
      });
      // Keep labels inside the canvas when the selected camera gets close.
      // Meshes and labels share the same projected anchor, including this bound.
      if (Math.abs(desiredX - offsetX) > .1 || Math.abs(desiredY - offsetY) > .1) {
        rayPoint.set((x + offsetX) / width * 2 - 1, 1 - (y + offsetY) / height * 2, .5).unproject(camera);
        direction.copy(rayPoint).sub(camera.position).normalize();
        record.group.position.copy(camera.position).addScaledVector(direction, (depth - camera.position.z) / direction.z);
      }
      const distanceToCamera = -viewPoint.copy(record.group.position).applyMatrix4(camera.matrixWorldInverse).z;
      const iconDiameter = mark.width * .76 * depthScale * (moving && hovered ? 1.065 : 1);
      const targetScale = iconDiameter * distanceToCamera / (height * camera.projectionMatrix.elements[5]);
      const legacyScale = (focus ? 1.1 : .72) * (height < 500 ? 2.0 : 1.7);
      markerScale.setScalar(record.celestial ? targetScale : legacyScale * depthScale);
      record.group.scale.lerp(markerScale, moving ? 1 - .78 ** frameStep : 1);
      record.setAppearance({
        alpha: motion.alpha, hovered, focus, cameraX, cameraY, moving,
        time: visualTime, now: time, frameStep, pixelRatio: renderer.getPixelRatio(),
      });
    }
    placeLabels(layout, time);
    solidBatches.update(records);
    renderer.render(scene, camera);
    canvas.dataset.meshes = String(renderer.info.render.calls);
    canvas.dataset.triangles = String(renderer.info.render.triangles);
    drawConnections?.(anchors);
    canvas.dataset.frames = String(++count);
    canvas.dataset.objects = String(records.size);
    canvas.dataset.iconPoints = String([...records.values()].reduce((sum, record) => sum + record.points, 0));
    canvas.dataset.camera = camera.position.toArray().map(value => value.toFixed(2)).join(",");
    const firstFrame = stage.dataset.space !== "ready";
    if (firstFrame) stage.dataset.space = "ready";
    if (firstFrame || moving || time < pendingUntil) request();
  }

  function request() {
    if (!frame && !disposed && visible && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function update(options = {}) {
    travel = options.travel ?? travel;
    pendingUntil = performance.now() + (reduced.matches ? 0 : 650);
    request();
  }

  stage.addEventListener("galaxy-opening", event => {
    if (reduced.matches || paused) return;
    openingTime = performance.now();
    openingLength = event.detail.duration;
    request();
  });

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
      const viewName = ["倾斜视角", "俯视星系", "侧视星系"][presetView];
      button.title = viewName;
      button.setAttribute("aria-label", `当前：${viewName}，点击切换视角`);
    }
    else if (action === "in") zoom = Math.min(1.35, zoom + .12);
    else if (action === "out") zoom = Math.max(.8, zoom - .12);
    else if (action === "reset") { zoom = 1; pointerPending = false; yaw = pitch = pointerX = pointerY = 0; presetView = 0; stage.dataset.cosmicView = "oblique"; const viewButton = controls.querySelector('[data-space-action="view"]'); viewButton.title = "倾斜视角"; viewButton.setAttribute("aria-label", "切换星系视角");  }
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
    inputX = event.clientX;
    inputY = event.clientY;
    pointerPending = true;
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
  const finishDrag = () => {
    if (!drag) return;
    drag = null;
    delete stage.dataset.dragging;
    update();
  };
  stage.addEventListener("pointerup", finishDrag);
  stage.addEventListener("pointercancel", finishDrag);
  stage.addEventListener("pointerleave", () => {
    pointerPending = false;
    pointerX = pointerY = 0;
    request();
  });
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
    showFallbackNote(stage);
    for (const button of records.keys()) {
      button.style.removeProperty("translate"); button.style.removeProperty("opacity");
    }
    drawConnections?.();
    cosmos.dispose();farStars.geometry.dispose();farStars.material.dispose();
    for(const record of records.values())record.dispose?.();records.clear();motions.clear();
    solidBatches.dispose();
    geometryCache.dispose();
    artifactLighting.dispose();
    controls.remove(); cancelAnimationFrame(frame); viewport.disconnect(); observer.disconnect();
  });
  update();
  return { update, move, setConnections(painter) { drawConnections = painter; } };
}
