import * as THREE from "./vendor/three/three.module.js";
import { buildCelestialParts } from "./celestial-shapes.mjs";

const surfaces = {
  obsidian: "#131925", gold: "#d4af6a", titanium: "#c8ced8", ice: "#a5b8d0", platinum: "#d7dce5",
  amber: "#ffb85c", pale: "#ffe6b2", blue: "#bce6ff", white: "#eef6ff",
  cyan: "#38e8ff", rose: "#ff7eb3", violet: "#b8a1ff",
};
const crystals = new Set(["amber", "pale", "blue", "white", "cyan", "rose", "violet"]);
const surfaceName = key => key.endsWith("Glass") ? key.slice(0, -5) : key;

function surfaceColor(key, accent) {
  return new THREE.Color(surfaces[surfaceName(key)] || accent);
}

function physicalSurface(key, accent, detail) {
  const color = surfaceColor(key, accent);
  if (key.endsWith("Glass")) {
    return new THREE.MeshPhysicalMaterial({
      color: color.clone().lerp(new THREE.Color("#edf5ff"), .25), metalness: 0,
      roughness: .12, transmission: .60, thickness: .34,
      ior: 1.46, clearcoat: .35, emissive: color, emissiveIntensity: .025,
    });
  }
  if (key === "obsidian") {
    return new THREE.MeshStandardMaterial({
      color, metalness: .25, roughness: .18, emissive: "#263049", emissiveIntensity: .11,
    });
  }
  if (crystals.has(key)) {
    return new THREE.MeshStandardMaterial({
      color: color.clone().multiplyScalar(.55), metalness: .18, roughness: .14,
      emissive: color, emissiveIntensity: 1.32,
    });
  }
  const metal = new THREE.MeshStandardMaterial({
    color, metalness: .88, roughness: key === "platinum" ? .32 : .22,
    emissive: color, emissiveIntensity: .08,
  });
  if (detail) metal.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 satinPosition;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nsatinPosition = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 satinPosition;")
      .replace("#include <roughnessmap_fragment>", `
        #include <roughnessmap_fragment>
        float brushAngle = satinPosition.y * 780.0 + satinPosition.z * 37.0;
        float brush = sin(brushAngle) * (1.0 - smoothstep(.9, 3.0, fwidth(brushAngle)));
        roughnessFactor = clamp(roughnessFactor + brush * .048, .06, 1.0);
      `);
  };
  return metal;
}

function geometryOf(position, normal) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  return geometry;
}

function combine(parts) {
  const maxVertices = parts.reduce((sum, part) => sum + part.attributes.position.count, 0);
  const elements = parts.reduce((sum, part) => sum + (part.index?.count ?? part.attributes.position.count), 0);
  const position = new Float32Array(maxVertices * 3), normal = new Float32Array(maxVertices * 3);
  const indices = maxVertices >= 65536 ? new Uint32Array(elements) : new Uint16Array(elements);
  let vertices = 0, offset = 0;
  for (const part of parts) {
    const pos = part.attributes.position.array, norm = part.attributes.normal.array;
    const index = part.index?.array;
    if (!index) {
      position.set(pos, vertices * 3);
      normal.set(norm, vertices * 3);
      for (let i = 0; i < part.attributes.position.count; i++) indices[offset++] = vertices++;
    } else {
      // Keep triangle order and copy only vertices used by the original mesh.
      const mapped = new Uint32Array(part.attributes.position.count);
      for (const vertex of index) {
        if (!mapped[vertex]) {
          const src = vertex * 3, dst = vertices * 3;
          for (let axis = 0; axis < 3; axis++) {
            position[dst + axis] = pos[src + axis];
            normal[dst + axis] = norm[src + axis];
          }
          mapped[vertex] = ++vertices;
        }
        indices[offset++] = mapped[vertex] - 1;
      }
    }
    part.dispose();
  }
  const geometry = geometryOf(position.subarray(0, vertices * 3), normal.subarray(0, vertices * 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  return geometry;
}

class CelestialParts {
  constructor(detail) {
    this.detail = detail;
    this.group = new THREE.Group();
    this.assemblies = [];
    this.transform = new THREE.Matrix4();
    this.rotation = new THREE.Quaternion();
    this.euler = new THREE.Euler();
    this.translation = new THREE.Vector3();
    this.unitScale = new THREE.Vector3(1, 1, 1);
    this.fixed = this.assembly();
  }

  assembly(tilt = [0, 0, 0], move) {
    const group = new THREE.Group();
    group.rotation.set(...tilt);
    this.group.add(group);
    this.assemblies.push({ group, move, parts: new Map() });
    return group;
  }

  add(group, geometry, surface, position = [0, 0, 0], rotation = [0, 0, 0]) {
    const world = this.transform.compose(
      this.translation.fromArray(position), this.rotation.setFromEuler(this.euler.set(...rotation)), this.unitScale,
    );
    geometry.applyMatrix4(world);
    const collection = this.assemblies.find(entry => entry.group === group).parts;
    if (!collection.has(surface)) collection.set(surface, []);
    collection.get(surface).push(geometry);
  }

  rod(group, a, b, radius, surface) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const axis = end.clone().sub(start);
    const shape = new THREE.CylinderGeometry(radius, radius, axis.length(), this.detail ? 10 : 6);
    shape.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()));
    this.add(group, shape, surface, start.lerp(end, .5).toArray());
  }

  curve(group, positions, radius, surface) {
    const path = new THREE.CatmullRomCurve3(positions.map(position => new THREE.Vector3(...position)));
    const tube = new THREE.TubeGeometry(path, this.detail ? 42 : 22, radius, this.detail ? 9 : 6);
    this.add(group, tube, surface);
    return path;
  }

  solid(group, outline, depth, bevel, surface, position, rotation) {
    const path = new THREE.Shape();
    outline.forEach(([x, y], i) => i ? path.lineTo(x, y) : path.moveTo(x, y));
    path.closePath();
    const mesh = new THREE.ExtrudeGeometry(path, {
      depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel * .75,
      bevelSegments: this.detail ? 3 : 1, steps: 1,
    });
    mesh.translate(0, 0, -depth / 2);
    this.add(group, mesh, surface, position, rotation);
  }
}

function sampleSurface(meshes, detail, seed) {
  const faces = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let totalArea = 0;
  for (const [key, mesh] of meshes) {

    const dark = key === "obsidian";
    const usesAccent = !Object.hasOwn(surfaces, surfaceName(key));
    const tint = dark ? new THREE.Color("#95b0d2") : surfaceColor(key, "#c4cedd").lerp(new THREE.Color("#eef6ff"), .22);
    const pos = mesh.geometry.attributes.position.array, normal = mesh.geometry.attributes.normal.array;
    const index = mesh.geometry.index.array;
    for (let i = 0; i < index.length; i += 3) {
      const ia = index[i] * 3, ib = index[i + 1] * 3, ic = index[i + 2] * 3;
      a.fromArray(pos, ia);
      const area = b.fromArray(pos, ib).sub(a).cross(c.fromArray(pos, ic).sub(a)).length() * .5;
      if (area < 1e-7) continue;
      totalArea += area;
      faces.push({ ia, ib, ic, pos, normal, tint, dark, usesAccent, end: totalArea });
    }
  }
  if (!faces.length) return null;
  const count = Math.min(detail ? 960 : 390, Math.max(15, Math.ceil(totalArea * (detail ? 340 : 125))));
  const positions = new Float32Array(count * 3), normals = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3), spark = new Float32Array(count);
  const accentPoints = new Uint8Array(count);
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  let face = 0;
  for (let point = 0; point < count; point++) {
    const target = (point + random()) / count * totalArea;
    while (faces[face].end < target) face++;
    const { ia, ib, ic, pos, normal, tint, dark, usesAccent } = faces[face];
    const s = Math.sqrt(random()), t = random(), w0 = 1 - s, w1 = s * (1 - t), w2 = s * t;
    const loose = random(), lift = .009 + loose ** 9 * .077;
    const dest = point * 3;
    for (let dim = 0; dim < 3; dim++) {
      const a = ia + dim, b = ib + dim, c = ic + dim;
      const axis = normal[a] * w0 + normal[b] * w1 + normal[c] * w2;
      normals[dest + dim] = axis;
      positions[dest + dim] = pos[a] * w0 + pos[b] * w1 + pos[c] * w2 + axis * lift;
    }
    tint.toArray(colors, dest);
    accentPoints[point] = Number(usesAccent);
    spark[point] = dark ? random() * .39 : .27 + random() * .73;
  }
  const geometry = geometryOf(positions, normals);
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("spark", new THREE.BufferAttribute(spark, 1));
  geometry.setAttribute("accentPoint", new THREE.BufferAttribute(accentPoints, 1));
  return geometry;
}

function cloudMaterial(accent) {
  return new THREE.ShaderMaterial({
    name: "celestial-surface-particles",
    uniforms: {
      pixelRatio: { value: 1 }, clock: { value: 0 }, strength: { value: 1 },
      accentTint: { value: new THREE.Color(accent).lerp(new THREE.Color("#eef6ff"), .22) },
      spread: { value: 0 }, monochrome: { value: 0 }, pointOnly: { value: 0 },
    },
    vertexColors: true, transparent: true, depthTest: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: true,
    vertexShader: `
      attribute float spark, accentPoint;
      uniform float pixelRatio, clock, spread, pointOnly;
      uniform vec3 accentTint;
      varying vec3 hue;
      varying float brightness;
      void main() {
        vec3 n = normalize(normalMatrix * normal);
        float flicker = .87 + .13 * sin(clock * 1.35 + spark * 22.0);
        brightness = (.36 + .64 * spark) * flicker * (.75 + .25 * abs(n.z));
        hue = accentPoint > .5 ? accentTint : color;
        vec3 p = position * (1.0 + spread * (.16 + .24 * spark)) + normal * spread * .15;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(pixelRatio * (.85 + 1.60 * pow(spark, 4.0) + pointOnly * .22), 1.0, 5.8);
      }`,
    fragmentShader: `
      uniform float strength, monochrome, pointOnly;
      varying vec3 hue;
      varying float brightness;
      void main() {
        float d = length(gl_PointCoord - .5);
        if (d > .505) discard;
        float disk = mix(.40, 1.0 - smoothstep(.12, .5, d), .82);
        float light = disk * brightness * strength * mix(.62, 1.0, pointOnly);
        if (light < .013) discard;
        vec3 color = mix(hue, vec3(.85), monochrome);
        gl_FragColor = vec4(color, light);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function buildGeometry(symbol, detail) {
  const parts = new CelestialParts(detail);
  buildCelestialParts(parts, symbol, "accent");
  const solids = [];
  const assemblies = parts.assemblies.map(({ group, move, parts }, index) => {
    const meshes = [];
    for (const [key, shapes] of parts) {
      const mesh = new THREE.Mesh(combine(shapes), null);
      group.add(mesh);
      solids.push(mesh);
      meshes.push([key, mesh]);
    }
    const cloud = sampleSurface(meshes, detail, 89271 + index * 1601);
    if (cloud) group.add(new THREE.Points(cloud, null));
    return { group, move, surfaces: meshes.map(([key, mesh]) => [key, mesh.geometry]), cloud };
  });

  parts.group.updateMatrixWorld(true);
  const center = new THREE.Box3().setFromObject(parts.group).getCenter(new THREE.Vector3());
  let radius = 0;
  const position = new THREE.Vector3();
  for (const mesh of solids) {
    const values = mesh.geometry.attributes.position.array;
    for (let i = 0; i < values.length; i += 3) {
      const distance = position.fromArray(values, i).applyMatrix4(mesh.matrixWorld).distanceToSquared(center);
      radius = Math.max(radius, distance);
    }
  }
  const size = 1 / Math.max(.001, Math.sqrt(radius));
  parts.group.position.copy(center).multiplyScalar(-size);
  parts.group.scale.setScalar(size);
  return {
    group: parts.group, assemblies,
    dispose() {
      for (const { surfaces, cloud } of assemblies) {
        for (const [, geometry] of surfaces) geometry.dispose();
        cloud?.dispose();
      }
    },
  };
}

// Only immutable vertex buffers are shared. Every marker owns its pose and materials.
export function createCelestialGeometryCache() {
  const templates = new Map();
  return {
    get(symbol, detail) {
      const key = symbol + (detail ? "/near" : "/far");
      if (!templates.has(key)) templates.set(key, buildGeometry(symbol, detail));
      return templates.get(key);
    },
    dispose() {
      for (const template of templates.values()) template.dispose();
      templates.clear();
    },
  };
}

// The solid assembly and its surface dots share the same transform at every angle.
export function createCelestialArtifact(symbol, { accent = "#c4cedd", detail = false, geometryCache } = {}) {
  const geometry = geometryCache ? geometryCache.get(symbol, detail) : buildGeometry(symbol, detail);
  const group = new THREE.Group();
  const body = geometry.group.clone(false);
  group.add(body);
  group.name = symbol;
  const materials = new Map();
  const solids = [], clouds = [], sharedSolids = [];
  const points = cloudMaterial(accent);
  const assemblies = geometry.assemblies.map(({ group: prototype, surfaces: parts, cloud, move }) => {
    const assembly = prototype.clone(false);
    assembly.rotation.copy(prototype.rotation);
    body.add(assembly);
    for (const [key, geometry] of parts) {
      if (!materials.has(key)) materials.set(key, physicalSurface(key, accent, detail));
      const mesh = new THREE.Mesh(geometry, materials.get(key));
      assembly.add(mesh);
      solids.push(mesh);
      if (Object.hasOwn(surfaces, key) && !mesh.material.transmission) sharedSolids.push(mesh);
    }
    if (cloud) {
      const dots = new THREE.Points(cloud, points);
      dots.renderOrder = 12;
      dots.frustumCulled = false;
      assembly.add(dots);
      clouds.push(dots);
    }
    return { group: assembly, move };
  });
  group.userData.points = clouds.reduce((sum, cloud) => sum + cloud.geometry.attributes.position.count, 0);
  const colors = [...materials.values()].map(material => [material, material.color.clone(), material.emissive.clone()]);
  const neutral = new THREE.Color("#c8c8c8");
  let lastOpacity = 1;

  return {
    group, sharedSolids,
    setMode(mode) {
      solids.forEach(mesh => { mesh.visible = mode !== "cloud"; });
      clouds.forEach(cloud => { cloud.visible = mode !== "solid"; });
      points.uniforms.pointOnly.value = Number(mode === "cloud");
    },
    setMonochrome(enabled) {
      points.uniforms.monochrome.value = Number(enabled);
      for (const [material, color, emissive] of colors) {
        material.color.copy(enabled ? neutral : color);
        material.emissive.copy(enabled ? neutral : emissive);
      }
    },
    pose({ yaw = 0, pitch = 0, time = 0, opacity = 1, spread = 0, pixelRatio = 1, focus = 0, still = false } = {}) {
      group.rotation.set(pitch, yaw, 0);
      const energy = .5 + .5 * Math.sin(time * 1.5);
      if (!still) for (const entry of assemblies) entry.move?.(entry.group, time, energy);
      points.uniforms.pixelRatio.value = pixelRatio;
      points.uniforms.clock.value = time;
      points.uniforms.spread.value = spread;
      points.uniforms.strength.value = opacity * (.8 + .27 * focus);
      if (opacity !== lastOpacity) {
        for (const material of materials.values()) {
          if (material.transparent !== (opacity < .995)) {
            material.transparent = opacity < .995;
            material.needsUpdate = true;
          }
          material.opacity = opacity;
          material.depthWrite = opacity >= .995;
        }
        lastOpacity = opacity;
      }
    },
    dispose() {
      if (!geometryCache) geometry.dispose();
      materials.forEach(material => material.dispose());
      points.dispose();
    },
  };
}
