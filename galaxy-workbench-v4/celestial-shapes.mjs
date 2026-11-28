import * as THREE from "./vendor/three/three.module.js";

const fullTurn = Math.PI * 2;
const v = position => new THREE.Vector3(...position);

function crystal(parts, axis, size, color, position = [0, 0, 0], shell = true) {
  const jacketed = shell && parts.detail;
  const gem = new THREE.OctahedronGeometry(1);
  const coreScale = jacketed ? .79 : 1;
  gem.scale(size[0] * coreScale, size[1] * (jacketed ? .86 : 1), size[2] * coreScale);
  parts.add(axis, gem, color, position, [0, Math.PI / 4, 0]);
  if (jacketed) {
    const jacket = new THREE.OctahedronGeometry(1);
    jacket.scale(size[0] * 1.10, size[1] * 1.08, size[2] * 1.10);
    parts.add(axis, jacket, color + "Glass", position, [0, Math.PI / 4, 0]);
  }
}

function band(parts, axis, radius, width, surface, arc = fullTurn, start = 0) {
  const band = new THREE.TorusGeometry(radius, width, parts.detail ? 10 : 6, parts.detail ? 88 : 40, arc);
  band.scale(1, 1, .61);
  band.rotateZ(start);
  parts.add(axis, band, surface);
}

function ring(parts, radius, surface, tilt, spin, core, segments = []) {
  const rotor = parts.assembly(tilt, (body, time) => {
    body.rotation.z = tilt[2] + spin * time;
  });
  const arcs = segments.length ? segments : [[0, fullTurn]];
  for (const [start, span] of arcs) {
    band(parts, rotor, radius, .041, "obsidian", span, start);
    band(parts, rotor, radius + .014, .033, surface, span, start);
    if (parts.detail) {
      band(parts, rotor, radius - .032, .009, surface, span, start);
      const count = Math.floor(span / fullTurn * 32);
      for (let i = 0; i < count; i++) {
        const a = start + (i + .5) / count * span;
        parts.add(rotor, new THREE.BoxGeometry(.027, i % 4 ? .021 : .042, .012), core,
          [Math.cos(a) * radius, Math.sin(a) * radius, .018], [0, 0, a]);
      }
    }
  }
  return rotor;
}

function anchor(parts, assembly, radius, angle, surface) {
  const p = [radius * Math.cos(angle), radius * Math.sin(angle), 0];
  parts.add(assembly, new THREE.BoxGeometry(.15, .127, .097), "obsidian", p, [0, 0, angle]);
  crystal(parts, assembly, [.075, .083, .071], surface, [p[0], p[1], .024], false);
}

function armillary(parts, depth, accent) {
  const metal = depth === 1 ? "gold" : depth === 2 ? "titanium" : "ice";
  const light = depth === 1 ? "amber" : depth === 2 ? "pale" : "blue";
  const core = parts.assembly([0, .19, .13], (body, time, energy) => {
    body.rotation.y = .19 + time * .19;
    body.scale.setScalar(1 + .035 * energy);
    if (depth >= 4) body.position.y = .033 * Math.sin(time * .86);
  });
  const size = depth === 1 ? .33 : depth === 2 ? .27 : depth === 3 ? .20 : .135;
  crystal(parts, core, [size * .94, size, size * .94], light);
  if (depth >= 4) {
    const arc = ring(parts, .84, metal, [.14, -.17, .22], .048, "ice",
      [[.33, Math.PI - .66], [Math.PI + .33, Math.PI - .66]]);
    const angles = depth === 4 ? [1.57, 4.71] : [.77, 2.37, 3.91, 5.51];
    for (const angle of angles) anchor(parts, arc, .84, angle, light);
    return;
  }
  const outer = ring(parts, .91, metal, [.04, -.26, .03], .16, "ice");
  for (const angle of [.17, Math.PI + .17]) anchor(parts, outer, .91, angle, depth === 3 ? light : accent);
  if (depth < 3) {
    ring(parts, .76, metal, [.72, .79, -.68], -.25, "pale");
    parts.rod(parts.fixed, [-.55, -.36, -.27], [.55, .36, .27], .027, "obsidian");
  }
  if (depth === 1) ring(parts, .65, metal, [-.64, -.87, -.72], .31, "pale");
}

function homing(parts) {
  ring(parts, .79, "platinum", [.05, -.14, 0], .018, "ice");
  const inward = parts.assembly([0, 0, 0], (body, time) => {
    body.scale.setScalar(1 - .072 * (.5 + .5 * Math.sin(time * 1.7)));
  });
  const triangle = [[0, -.14], [-.11, .10], [.11, .10]];
  for (let i = 0; i < 4; i++) {
    const a = i * fullTurn / 4 + Math.PI / 4;
    const radial = [-Math.sin(a), Math.cos(a)];
    const p = [radial[0] * .58, radial[1] * .58, .055];
    parts.solid(inward, triangle, .075, .012, "gold", p, [0, 0, a]);
    parts.solid(inward, [[0, -.08], [-.045, .04], [.045, .04]], .022, .004, "white",
      [p[0], p[1], .103], [0, 0, a]);
  }
}

function astralCore(parts) {
  const glow = parts.assembly([0, .22, 0], (body, time, energy) => {
    body.rotation.y = .22 + time * .12;
    body.scale.setScalar(1 + energy * .025);
  });
  crystal(parts, glow, [.36, .83, .36], "cyan");
  const wings = parts.assembly([0, .17, 0], (body, time) => { body.rotation.y = .17 + time * .27; });
  // A front piece and two on the far side leave daylight between wing and crystal.
  for (let i = 0; i < 3; i++) {
    const phase = i * fullTurn / 3;
    const outline = [[.42, -.58], [.62, -.42], [.67, .10], [.57, .52], [.41, .65], [.46, .10]];
    parts.solid(wings, outline, .043, .012, "titanium", [0, 0, 0], [0, phase, 0]);
    const [s, c] = [Math.sin(phase), Math.cos(phase)];
    parts.rod(wings, [.55 * c, -.27, -.55 * s], [.55 * c, .24, -.55 * s], .017, "gold");
  }
  for (const sign of [-1, 1]) {
    const y = sign * .76;
    parts.add(parts.fixed, new THREE.TorusGeometry(.18, .04, 8, 28), "gold", [0, y, 0], [Math.PI / 2, 0, 0]);
    parts.add(parts.fixed, new THREE.CylinderGeometry(.095, .11, .065, 12), "obsidian", [0, y + .067 * sign, 0]);
    crystal(parts, parts.fixed, [.068, .09, .068], "ice", [0, y + .116 * sign, 0], false);
  }
}

function astralStylus(parts) {
  const pose = -38 * Math.PI / 180;
  const pen = parts.assembly([0, 0, pose]);
  parts.add(pen, new THREE.CylinderGeometry(.153, .108, .90, 6), "obsidian", [0, -.03, 0]);
  parts.add(pen, new THREE.CylinderGeometry(.169, .146, .10, 8), "gold", [0, .44, 0]);
  parts.add(pen, new THREE.CylinderGeometry(.113, .027, .33, 6), "titanium", [0, -.61, 0]);
  parts.add(pen, new THREE.CylinderGeometry(.105, .084, .038, 8), "gold", [0, -.46, 0]);
  for (let j = 0; j < 3; j++) {
    const a = j * fullTurn / 3 + .1;
    const x = Math.cos(a), z = Math.sin(a);
    parts.rod(pen, [x * .119, -.38, z * .119], [x * .149, .34, z * .149], .023, "rose");
    parts.curve(pen, [[0, .47, 0], [x * .31, .6, z * .31], [x * .24, .86, z * .24], [0, 1.04, 0]], .027, "gold");
    if (parts.detail) parts.curve(pen, [[0, .49, 0], [x * .10, .67, z * .1], [x * .14, .80, z * .14], [0, 1.04, 0]], .012, "pale");
  }
  crystal(parts, pen, [.10, .20, .10], "rose", [0, .62, 0]);
  const tip = parts.assembly([0, 0, pose], (body, time) => {
    body.position.set(-.016 * Math.sin(time * 1.45), .025 * Math.sin(time * 1.45), 0);
  });
  crystal(parts, tip, [.091, .127, .091], "rose", [0, -.99, 0], false);
  parts.add(tip, new THREE.TorusGeometry(.146, .014, 6, 32), "gold", [0, -.99, 0], [Math.PI / 2, 0, 0]);
}

const boxCorners = [
  [-.43, -.65], [.43, -.65], [.65, -.43], [.65, .43],
  [.43, .65], [-.43, .65], [-.65, .43], [-.65, -.43],
];

function reliquary(parts) {
  const corners = y => boxCorners.map(([x, z]) => [x, y, z]);
  const high = corners(.49), low = corners(-.49);
  for (const shelf of [low, high]) {
    shelf.forEach((corner, i) => {
      parts.rod(parts.fixed, corner, shelf[(i + 1) % shelf.length], .036, "gold");
      parts.add(parts.fixed, new THREE.BoxGeometry(.151, .122, .152), "obsidian", corner, [0, Math.PI / 4, 0]);
    });
  }
  for (const i of [0, 2, 4, 6]) {
    parts.rod(parts.fixed, low[i], high[i], .034, "gold");
    for (const edge of [low[i], high[i]]) crystal(parts, parts.fixed, [.063, .062, .062], "amber", edge, false);
  }
  for (const [i, y] of [-.29, 0, .29].entries()) {
    const layer = parts.assembly([0, .2 + i * .15, 0], (body, time) => {
      body.position.y = .037 * Math.sin(time * 1.12 + i * 1.55);
    });
    const plate = new THREE.CylinderGeometry(.36 - i * .052, .32 - i * .052, .071, 8);
    parts.add(layer, plate, i === 1 ? "amber" : "rose", [0, y, 0]);
    if (parts.detail) {
      const edge = new THREE.TorusGeometry(.34 - i * .052, .008, 6, 40);
      parts.add(layer, edge, "gold", [0, y, 0], [Math.PI / 2, 0, 0]);
    }
  }
  parts.rod(parts.fixed, high[0], high[4], .025, "titanium");
  parts.add(parts.fixed, new THREE.TorusGeometry(.19, .036, 8, 32), "gold", [0, .56, 0], [Math.PI / 2, 0, 0]);
  crystal(parts, parts.fixed, [.11, .14, .11], "rose", [0, .59, 0], false);
}

function conduit(parts) {
  const stars = [[-.75, -.12, .13], [0, .32, -.18], [.78, .12, .24]];
  const track = parts.curve(parts.fixed, [
    stars[0], [-.43, .16, .06], stars[1], [.37, .31, .06], stars[2],
  ], .033, "gold");
  parts.curve(parts.fixed, [[-.83,-.31,.10],[-.43,-.52,-.07],[.07,-.49,-.18],[.52,-.29,-.03],[.83,-.12,.10]], .016, "gold");
  for (const [index, star] of stars.entries()) {
    const sizes = [.23, .28, .19], size = sizes[index];
    crystal(parts, parts.fixed, [size * .94, size * 1.13, size], ["cyan", "amber", "violet"][index], star);
  }
  const pulse = parts.assembly([0, 0, 0], (body, time) => track.getPointAt((time * .24) % 1, body.position));
  pulse.position.copy(v(stars[0]));
  crystal(parts, pulse, [.068, .082, .068], "white", [0, 0, 0], false);
}

export function buildCelestialParts(parts, symbol, accent) {
  switch (symbol) {
    case "armillary-1": armillary(parts, 1, accent); break;
    case "armillary-2": armillary(parts, 2, accent); break;
    case "armillary-3": armillary(parts, 3, accent); break;
    case "star-arc-4": armillary(parts, 4, accent); break;
    case "star-arc-5": armillary(parts, 5, accent); break;
    case "homing-nexus": homing(parts); break;
    case "astral-core": astralCore(parts); break;
    case "astral-stylus": astralStylus(parts); break;
    case "celestial-reliquary": reliquary(parts); break;
    case "constellation-conduit": conduit(parts); break;
  }
}
