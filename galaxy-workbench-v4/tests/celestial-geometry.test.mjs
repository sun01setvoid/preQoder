import assert from "node:assert/strict";
import { test } from "node:test";
import * as model from "../celestial-model.mjs";

test("directory markers share exact solid and particle buffers with independent pose and tint", () => {
  const shared = model.createCelestialGeometryCache();
  const options = { detail: true, geometryCache: shared };
  const a = model.createCelestialArtifact("armillary-1", { ...options, accent: "#ffb85c" });
  const b = model.createCelestialArtifact("armillary-1", { ...options, accent: "#38e8ff" });
  const extract = artifact => {
    const objects = [];
    artifact.group.traverse(object => { if (object.geometry) objects.push(object); });
    return objects;
  };
  const left = extract(a), right = extract(b);
  assert.ok(left.length > 1 && left.some(object => object.isPoints));
  assert.equal(a.group.userData.points, b.group.userData.points);
  assert.deepEqual(left.map(object => object.geometry.id), right.map(object => object.geometry.id));
  for (let i = 0; i < left.length; i++) {
    assert.notEqual(left[i], right[i]);
    assert.notEqual(left[i].material, right[i].material);
  }
  const leftTint = left.find(object => object.isPoints).material.uniforms.accentTint.value;
  const rightTint = right.find(object => object.isPoints).material.uniforms.accentTint.value;
  assert.notDeepEqual(leftTint.toArray(), rightTint.toArray());
  a.pose({ yaw: .6, time: 2, opacity: .5 });
  b.pose({ yaw: -.3, time: 4, opacity: 1 });
  assert.equal(a.group.rotation.y, .6);
  assert.equal(b.group.rotation.y, -.3);
  assert.equal(left.find(object => object.isMesh).material.opacity, .5);
  assert.equal(right.find(object => object.isMesh).material.opacity, 1);

  const geometries = new Set(left.map(object => object.geometry));
  let released = 0;
  for (const geometry of geometries) geometry.addEventListener("dispose", () => { released++; });
  a.dispose();
  b.dispose();
  assert.equal(released, 0, "one marker cannot destroy shared buffers");
  shared.dispose();
  assert.equal(released, geometries.size);
  shared.dispose();
  assert.equal(released, geometries.size);
});
