import assert from "node:assert/strict";
import { once } from "node:events";
import { request } from "node:http";
import { test } from "node:test";
import { isPublicAddress, publicSourceURL } from "./link-api.mjs";
import { createWorkbenchServer } from "./serve.mjs";

test("link previews constrain initial URLs and every address used for outbound requests", () => {
  for (const address of ["0.0.0.0", "10.0.0.2", "127.0.0.1", "100.64.0.1", "169.254.169.254", "192.168.1.1", "224.0.0.1", "::1", "::ffff:127.0.0.1", "fc00::1", "2001:db8::1", "2002:7f00:1::1"]) {
    assert.equal(isPublicAddress(address), false, address);
  }
  assert.equal(isPublicAddress("1.1.1.1"), true);
  assert.equal(isPublicAddress("2606:4700:4700::1111"), true);
  for (const url of ["file:///private/text", "http://127.1/item", "http://[::1]/x", "http://localhost", "https://x.lan/", "https://user:token@example.com/", "https://example.com:444/"]) {
    assert.throws(() => publicSourceURL(url), undefined, url);
  }
  assert.equal(publicSourceURL("https://example.com/a#chapter").href, "https://example.com/a");
  assert.throws(() => publicSourceURL("https://notbilibili.com/watch", ["bilibili.com"]));
});

test("same-origin JSON link preview reads publicly addressed sources without mutating workspace", async t => {
  const reads = [];
  const server = await createWorkbenchServer({
    readLink: async url => {
      reads.push(url.href);
      return { url: url.href, platform: "网页", type: "web", title: "Example", author: "", evidence: "article", text: "使用示例", notice: "" };
    },
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = "http://127.0.0.1:" + server.address().port;
  const path = origin + "/api/link-preview";
  const submit = (url, headers={}) => fetch(path, {
    method: "POST", headers: {"Content-Type": "application/json", Origin: origin, ...headers},
    body: JSON.stringify({url}),
  });
  assert.equal((await fetch(path)).status, 405);
  assert.equal((await submit("https://example.com", {Origin: "https://outside.example"})).status, 403);
  const wrongHost = await new Promise((resolve,reject) => {
    const probe = request(path,{method:"POST",headers:{Host:"remote.example","Content-Type":"application/json"}},response => {
      response.resume();
      resolve(response.statusCode);
    });
    probe.on("error",reject);
    probe.end(JSON.stringify({url:"https://example.com"}));
  });
  assert.equal(wrongHost,403);
  assert.equal((await submit("http://127.0.0.1/")).status, 403);
  assert.equal((await submit("https://example.com", {"Content-Type":"text/plain"})).status, 415);
  assert.equal((await submit("a".repeat(9000))).status, 413);
  assert.deepEqual(reads, []);
  const response = await submit("https://example.com/tutorial#chapter");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal((await response.json()).text, "使用示例");
  assert.deepEqual(reads, ["https://example.com/tutorial"]);
});

test("picture link preview returns bounded, uncached video bytes to the same origin", async t => {
  const media = Buffer.from("000000146674797069736f6d0000000069736f6d", "hex");
  const reads = [];
  const server = await createWorkbenchServer({
    readLink: async (url, {mode}) => {
      reads.push({url: url.href, mode});
      if (url.pathname === "/html") return {body: Buffer.from("<html>verification</html>"), contentType: "video/mp4"};
      if (url.pathname === "/large") return {body: Buffer.alloc(32 * 1024 * 1024 + 1), contentType: "video/mp4"};
      return {body: media, contentType: "application/octet-stream"};
    },
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = "http://127.0.0.1:" + server.address().port;
  const submit = (url, headers = {}) => fetch(origin + "/api/link-preview", {
    method: "POST", headers: {"Content-Type": "application/json", Origin: origin, ...headers},
    body: JSON.stringify({url, mode: "picture"}),
  });
  const video = "https://www.bilibili.com/video/BV1ys411472E/?p=2";
  assert.equal((await submit(video, {Origin: "https://outside.example"})).status, 403);
  assert.equal((await submit("http://127.0.0.1/")).status, 403);
  assert.deepEqual(reads, []);

  const preview = await submit(video);
  assert.deepEqual(reads, [{url: video, mode: "picture"}]);
  assert.equal(preview.status, 200);
  assert.equal(preview.headers.get("content-type"), "video/mp4");
  assert.equal(preview.headers.get("cache-control"), "no-store");
  assert.equal(preview.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(Buffer.from(await preview.arrayBuffer()), media);

  for (const [path, status] of [["html", 502], ["large", 413]]) {
    const error = await submit("https://www.bilibili.com/" + path);
    assert.equal(error.status, status);
    assert.match(error.headers.get("content-type"), /^application\/json/);
    assert.ok((await error.json()).error);
  }
});
