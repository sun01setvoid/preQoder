import assert from "node:assert/strict";
import { test } from "node:test";
import { scanDecodedFrames } from "../video-frame-scan.mjs";

test("a decoder error returned by the Worker permits the browser seek fallback", async t => {
  const prior = globalThis.Worker;
  let terminated = false;
  globalThis.Worker = class {
    postMessage() {
      queueMicrotask(()=>this.onmessage({data:{type:"error",message:"decoder fault"}}));
    }
    terminate() { terminated = true; }
  };
  t.after(()=>{
    if (prior === undefined) delete globalThis.Worker;
    else globalThis.Worker = prior;
  });
  assert.equal(await scanDecodedFrames(new Blob(["mock"]),2),null);
  assert.ok(terminated);
});
