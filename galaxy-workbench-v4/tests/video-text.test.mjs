import assert from "node:assert/strict";
import { test } from "node:test";
import { readVideoText, videoSampleTimes } from "../video-text.mjs";

test("短视频的采样覆盖开头、中段和结尾", () => {
  const duration = 1.37;
  const times = videoSampleTimes(duration);
  assert.equal(times.length, 3);
  assert.ok(times[0] < 0.15);
  assert.ok(times[1] > 0.5 && times[1] < 0.9);
  assert.ok(times[2] > 1.22 && times[2] < duration);
});

test("采样时间为严格位于视频内的不重复毫秒值", () => {
  for (const duration of [0.0009, 0.0021, 0.016, 0.31, 4.001, 93.047, 600]) {
    const times = videoSampleTimes(duration);
    assert.equal(new Set(times).size, times.length);
    assert.ok(times.length >= 1 && times.length <= 18);
    assert.ok(times.every(time => time >= 0 && time < duration && time === Number(time.toFixed(3))));
    assert.deepEqual(times, times.toSorted((left, right) => left - right));
  }
});

test("指定时间优先采样并保留长视频首尾", () => {
  const baseline = videoSampleTimes(600);
  const times = videoSampleTimes(600, 153.6143);
  assert.equal(baseline.length, 18);
  assert.equal(times.length, 18);
  assert.equal(times[0], 153.614);
  assert.ok(times.includes(baseline[0]));
  assert.ok(times.includes(baseline.at(-1)));
  assert.equal(new Set(times).size, times.length);

  const focusedAtExistingTime = videoSampleTimes(600, baseline[8]);
  assert.equal(focusedAtExistingTime[0], baseline[8]);
  assert.equal(focusedAtExistingTime.length, 18);
});

test("采样拒绝无效时长和越界的指定时间", () => {
  for (const duration of [0, -1, Infinity, NaN, 600.001]) {
    assert.throws(() => videoSampleTimes(duration), /时长|10 分钟/);
  }
  for (const focusTime of [-0.1, 12, Infinity, NaN, "2"]) {
    assert.throws(() => videoSampleTimes(12, focusTime), /指定时间/);
  }
  assert.equal(videoSampleTimes(12, 0)[0], 0);
});

test("读取前拒绝空文件、超过容量的视频和已取消的请求", async () => {
  await assert.rejects(readVideoText(new Blob()), /视频文件/);
  const mebibyte = new Blob([new Uint8Array(1024 * 1024)]);
  const large = new Blob([...Array(512).fill(mebibyte), "1"]);
  await assert.rejects(readVideoText(large), /512 MiB/);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(readVideoText(new Blob(["video"]), { signal: controller.signal }), { name: "AbortError" });
});

test("精读只采用同一画面中的可比文本，水印即使更长也不覆盖提示词", async () => {
  const { preservesOcrLayout } = await import("../video-text.mjs");
  const first = "直播间关注博主，继续观看教程。\n你的任务是从电商评价提取所需的信息。";
  assert.equal(preservesOcrLayout(first, "直播间关注博主，继续观看教程。\n平台保留所有对应的服务版权和用户信息。"),false);
  assert.equal(preservesOcrLayout(first, "直播问关注博主，继续观看教程。\n你的任务是从电商评价中提取所需的信息。"),true);
});

test("精读不能让结构相同但内容相异的表格替换原图证据", async () => {
  const { preservesOcrLayout } = await import("../video-text.mjs");
  const first = "| 产品 | 部门 | 评价摘要 |\n| --- | --- | --- |\n| 熊猫毛域玩具 | 客服部 | 希望有更大的选择 |\n| 台灯 | 运输部 | 提前一天送达 |";
  const good = first.replace("毛域","毛绒").replace("提前一天送达","提前一天送达。");
  const wrong = "| 日期 | 作者 | 字幕标题 |\n| --- | --- | --- |\n| 12月 | 王先生 | 请签收发票 |\n| 10月 | 吴女士 | 及时关注课程 |";
  assert.equal(preservesOcrLayout(first,good),true);
  assert.equal(preservesOcrLayout(first,wrong),false);
  assert.equal(preservesOcrLayout(first,good.split("\n").slice(0,-1).join("\n")),false);
});

test("同帧的大表格不能掩盖丢失的 Prompt", async () => {
  const { preservesOcrLayout } = await import("../video-text.mjs");
  const prompt = "Return the most consequential findings as plain language, with no incorrect or fictional assumptions.";
  const rows = Array.from({length:12}, (_,index) => "| Station " + index + " | reported unknown wind speed, closed due to weather conditions |");
  const table = ["| Station | Weather |", "| --- | --- |", ...rows].join("\n");
  assert.equal(preservesOcrLayout("Prompt: " + prompt + "\n" + table,table,[prompt]),false);
});
