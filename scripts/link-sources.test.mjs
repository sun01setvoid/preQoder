import assert from "node:assert/strict";
import {test} from "node:test";
import {readSourceLink} from "./link-sources.mjs";
import {prepareLinkMaterial} from "../galaxy-workbench-v4/link-material.mjs";

const douyinId = "7470752747139222793";
const biliId = "BV1ys411472E";
const biliPage = "https://www.bilibili.com/video/" + biliId;
const biliShort = "https://b23.tv/example";
const douyinShort = "https://v.douyin.com/example";
const douyinPage = "https://www.douyin.com/video/" + douyinId;
const douyinShare = "https://www.iesdouyin.com/share/video/" + douyinId + "/";
const biliCaption = "https://aisubtitle.hdslb.com/public.json";
const douyinCaption = "https://v3-dy-o.douyinvod.com/caption.json";
const biliAudio = "https://upos-sz.bilivideo.com/audio.m4s";
const biliPicture = "https://upos-sz.bilivideo.com/video-avc.m4s";
const douyinDownload = "https://v3-dy-o.douyinvod.com/creator-download.mp4";
const media = Buffer.concat([Buffer.from([0, 0, 0, 20]), Buffer.from("ftypisom00000000")]);

function response(url, body, contentType = "text/html; charset=utf-8") {
  return {url: new URL(url), body: Buffer.from(body), contentType};
}

function json(url, body) {
  return response(url, JSON.stringify(body), "application/json");
}

function fakeRead(route) {
  const calls = [];
  return {
    calls,
    read(value, options = {}) {
      const url = new URL(value);
      calls.push({url, ...options});
      return route(url, options);
    },
  };
}

function biliMetadata(fields) {
  return {
    code: 0,
    data: {
      bvid: biliId,
      cid: 123,
      state: 0,
      duration: 100,
      title: "课程原题",
      owner: {name: "发布者"},
      desc: "这是发布者写的作品简介。",
      pages: [{page: 1, cid: 123, part: "第一讲"}, {page: 2, cid: 456, part: "第二讲"}],
      rights: {download: 1},
      ...fields,
    },
  };
}

function douyinState(itemList) {
  const data = {loaderData: {video_layout: null, "video_(id)/page": {
    itemId: douyinId,
    ...(itemList && {videoInfoRes: {item_list: itemList}}),
  }}};
  return '<meta charset="utf-8"><title>在抖音记录美好生活 - 抖音</title>' +
    '<script>window._ROUTER_DATA = ' + JSON.stringify(data) + ';</script>';
}

function douyinItem(fields) {
  return {
    aweme_id: douyinId,
    desc: "公开视频发布者自己写的内容。",
    author: {nickname: "抖音作者"},
    status: {is_private: false},
    ...fields,
  };
}

test("reads the actual public article with paragraphs and suppresses page chrome", async () => {
  const finalUrl = "https://example.org/notes";
  const html = '<!doctype html><title>公开笔记</title><meta name="author" content="作者">' +
    '<meta name="description" content="宣传标语"><nav>导航噪音</nav><article>' +
    '<h1>观察笔记</h1><p>本次测量了公开数据 &amp; 信号变化，并且记录了足够多的具体信息。</p>' +
    '<p>第二段记录了从对照测量到验证结果的流程。</p><script>隐藏脚本</script>' +
    '<aside>相关推荐</aside><p hidden>隐藏文字</p></article><footer>页脚噪音</footer>';
  const {read} = fakeRead(() => response(finalUrl, html));
  const result = await readSourceLink(new URL("https://example.org/redirect"), {read});
  assert.equal(result.url, finalUrl);
  assert.equal(result.platform, "网页");
  assert.equal(result.type, "web");
  assert.equal(result.evidence, "article");
  assert.equal(result.author, "作者");
  assert.match(result.text, /公开数据 & 信号变化[^\n]*\n+第二段/);
  assert.doesNotMatch(result.text, /宣传标语|导航噪音|隐藏脚本|隐藏文字|相关推荐|页脚噪音/);
});

test("keeps an HTML Prompt's code block and following explanation distinct", async () => {
  const url = new URL("https://example.org/prompt");
  const html = '<title>可复用写作方法</title><article>' +
    '<p>这份文档介绍一种可用于多种报告的写作方法。</p>' +
    '<h2>提示词</h2><pre>你是编辑。\n\n# 格式\n按章节输出。</pre>' +
    '<h2>原理</h2><p>这段解释属于下一节，不属于提示词。</p></article>';
  const {read} = fakeRead(() => response(url, html));
  const result = prepareLinkMaterial(await readSourceLink(url, {read}));
  const draft = result.candidates.find(candidate => candidate.id === "prompt");
  assert.equal(draft.label, "原文中的 Prompt");
  assert.equal(draft.draft.body, "你是编辑。\n\n# 格式\n按章节输出。");
});

test("a verification shell and a marked paywall are unavailable", async () => {
  const samples = [
    '<title>Just a moment...</title><main>Checking your browser before accessing this website.</main>',
    '<script type="application/ld+json">{"@graph":[{"@type":"Article","isAccessibleForFree":false}]}</script>' +
      '<main><h1>文章标题</h1><p>这是付费墙后的一段文字，不应提取。</p></main>',
  ];
  for (const html of samples) {
    const url = new URL("https://example.org/article");
    const {read} = fakeRead(() => response(url, html));
    const result = await readSourceLink(url, {read});
    assert.equal(result.evidence, "unavailable");
    assert.equal(result.text, "");
    assert.ok(result.notice);
  }
});

test("caps public text to valid UTF-8 at 120 KiB", async () => {
  const url = new URL("https://example.org/notes.txt");
  const {read} = fakeRead(() => response(url, "篇𐐀".repeat(30000), "text/plain; charset=utf-8"));
  const result = await readSourceLink(url, {read});
  assert.equal(result.evidence, "article");
  assert.ok(Buffer.byteLength(result.text, "utf8") <= 120 * 1024);
  assert.doesNotMatch(result.text, /\uFFFD/);
  assert.match(result.notice, /截/);
});

test("keeps B 站 short-link page selection and prefers timed public captions", async () => {
  const {read, calls} = fakeRead(url => {
    if (url.host === "b23.tv") return response(biliPage + "?p=2&tracking=1", "");
    if (url.pathname === "/x/web-interface/view") return json(url, biliMetadata());
    if (url.pathname === "/x/player/v2") {
      assert.equal(url.searchParams.get("cid"), "456");
      return json(url, {code: 0, data: {subtitle: {subtitles: [{lan: "zh-CN", subtitle_url: "//aisubtitle.hdslb.com/public.json"}]}}});
    }
    if (url.pathname === "/x/player/playurl") {
      assert.equal(url.searchParams.get("cid"), "456");
      return json(url, {code: 0, data: {dash: {video: [{codecs: "avc1.64001F", baseUrl: biliPicture}]}}});
    }
    if (url.href === biliCaption) return json(url, {body: [{from: 1.125, to: 3.75, content: "分 P 的原始字幕"}]});
    assert.fail("unexpected request " + url.href);
  });
  const result = await readSourceLink(new URL(biliShort), {
    read, transcribe() {assert.fail("caption path must skip transcription");},
  });
  assert.equal(result.url, biliPage + "?p=2");
  assert.equal(result.platform, "B 站");
  assert.match(result.title, /第二讲/);
  assert.equal(result.evidence, "subtitles");
  assert.equal(result.canReadPicture, true);
  assert.match(result.text, /^WEBVTT\n\n00:00:01\.125 --> 00:00:03\.750\n分 P 的原始字幕/);
  assert.ok(calls.find(call => call.url.host === "b23.tv").allowHosts.includes("bilibili.com"));
  assert.ok(calls.find(call => call.url.href === biliCaption).allowHosts.includes("hdslb.com"));
});

test("transcribes only when B 站 marks the publication downloadable", async () => {
  for (const permission of [1, 0, undefined]) {
    let transcribed = false;
    const {read, calls} = fakeRead(url => {
      if (url.pathname === "/x/web-interface/view") return json(url, biliMetadata({rights: {download: permission}}));
      if (url.pathname === "/x/player/v2") return json(url, {code: 0, data: {subtitle: {subtitles: []}}});
      if (url.pathname === "/x/player/playurl") {
        assert.equal(url.searchParams.get("cid"), "123");
        return json(url, {code: 0, data: {dash: {audio: [{bandwidth: 92000, baseUrl: biliAudio}]}}});
      }
      if (url.href === biliAudio) return response(url, media, "audio/mp4");
      assert.fail("unexpected request " + url.href);
    });
    const result = await readSourceLink(new URL(biliPage), {
      read,
      async transcribe(bytes) {
        transcribed = true;
        assert.deepEqual(bytes, media);
        return [{start: 0.5, end: 2, text: "本机转录实际语音"}];
      },
    });
    assert.equal(transcribed, permission === 1);
    if (permission === 1) {
      assert.equal(result.evidence, "transcript");
      assert.match(result.text, /00:00:00\.500 --> 00:00:02\.000\n本机转录实际语音/);
      const mediaCall = calls.find(call => call.url.href === biliAudio);
      assert.ok(mediaCall.maxBytes <= 32 * 1024 * 1024);
      assert.ok(mediaCall.allowHosts.includes("bilivideo.com"));
    } else {
      assert.equal(result.evidence, "description");
      assert.equal(result.text, "这是发布者写的作品简介。");
      assert.match(result.notice, /简介/);
      assert.ok(!calls.some(call => call.url.pathname === "/x/player/playurl"));
    }
  }
});

test("does not fetch captions or media for a restricted B 站 publication", async () => {
  const {read, calls} = fakeRead(url => json(url, biliMetadata({is_upower_exclusive: true})));
  const result = await readSourceLink(new URL(biliPage), {read, transcribe() {assert.fail("restricted media");}});
  assert.equal(result.evidence, "unavailable");
  assert.equal(result.text, "");
  assert.equal(calls.length, 1);
  assert.match(result.notice, /限|专享/);
});

test("does not substitute Part 1 if the B 站 page index does not exist", async () => {
  const {read, calls} = fakeRead(url => json(url, biliMetadata()));
  const result = await readSourceLink(new URL(biliPage + "?p=3"), {read});
  assert.equal(result.evidence, "unavailable");
  assert.equal(result.text, "");
  assert.equal(calls.length, 1);
});

test("reads timed subtitles for the matching work from a public Douyin share page", async () => {
  const captioned = douyinItem({video: {cla_info: {caption_infos: [{lang: "zh-Hans", url: douyinCaption}]}}});
  const {read, calls} = fakeRead(url => {
    if (url.href === douyinShort) {
      return response(douyinShare, douyinState([{aweme_id: "999", desc: "另一个作品"}, captioned]));
    }
    if (url.href === douyinCaption) {
      return json(url, {utterances: [{start_time: 1000, end_time: 2230, text: "发布到公开分享页的字幕"}]});
    }
    assert.fail("unexpected request " + url.href);
  });
  const result = await readSourceLink(new URL(douyinShort), {read});
  assert.equal(result.url, douyinPage);
  assert.equal(result.platform, "抖音");
  assert.equal(result.author, "抖音作者");
  assert.equal(result.evidence, "subtitles");
  assert.match(result.text, /^WEBVTT\n\n00:00:01\.000 --> 00:00:02\.230\n发布到公开分享页的字幕/);
  assert.ok(calls[0].allowHosts.includes("iesdouyin.com"));
  assert.ok(calls[1].allowHosts.includes("douyinvod.com"));
});

test("a Douyin verification page stops before trying another share entry", async () => {
  const {read, calls} = fakeRead(url => response(url, "<title>安全验证</title><form id='challenge-form'></form>"));
  const result = await readSourceLink(new URL(douyinPage), {read});
  assert.equal(result.evidence, "unavailable");
  assert.equal(calls.length, 1);
  assert.match(result.notice, /登录|权限/);
});

test("a Douyin JavaScript shell gives unavailable without importing generic site text", async () => {
  const {read} = fakeRead(url => response(url, douyinState()));
  const result = await readSourceLink(new URL(douyinShare), {read});
  assert.equal(result.url, douyinPage);
  assert.equal(result.evidence, "unavailable");
  assert.equal(result.text, "");
  assert.doesNotMatch(result.title, /美好生活/);
});

test("keeps only the Douyin description when no download grant is published", async () => {
  const item = douyinItem({video: {play_addr: {url_list: [douyinDownload]}}});
  const {read, calls} = fakeRead(url => response(url, douyinState([item])));
  const result = await readSourceLink(new URL(douyinShare), {read, transcribe() {assert.fail("unsanctioned media");}});
  assert.equal(result.evidence, "description");
  assert.equal(result.text, item.desc);
  assert.equal(result.canReadPicture, undefined);
  assert.match(result.notice, /简介/);
  assert.equal(calls.length, 1);
});

test("transcribes a permitted Douyin download address and ignores playback-only addresses", async () => {
  const item = douyinItem({
    video_control: {allow_download: true},
    video: {
      duration: 3000,
      play_addr: {url_list: ["https://v11.douyinvod.com/other.mp4"]},
      download_addr: {url_list: [douyinDownload]},
    },
  });
  const {read} = fakeRead(url => {
    if (url.href === douyinPage) return response(url, '<main id="root"></main>');
    if (url.href === douyinShare) return response(url, douyinState([item]));
    if (url.href === douyinDownload) return response(url, media, "video/mp4");
    assert.fail("unexpected request " + url.href);
  });
  const result = await readSourceLink(new URL(douyinPage), {
    read,
    async transcribe(bytes) {
      assert.deepEqual(bytes, media);
      return [{start: 0, end: 1.23, text: "实际转录"}];
    },
  });
  assert.equal(result.evidence, "transcript");
  assert.equal(result.canReadPicture, true);
  assert.match(result.text, /00:00:00\.000 --> 00:00:01\.230\n实际转录/);
});

test("fails closed on a subtitle host outside provider ownership", async () => {
  const item = douyinItem({video: {cla_info: {caption_infos: [{lang: "zh", url: "https://douyinvod.com.evil.example/caption.json"}]}}});
  const {read, calls} = fakeRead(url => response(url, douyinState([item])));
  const result = await readSourceLink(new URL(douyinShare), {read});
  assert.equal(result.evidence, "description");
  assert.equal(calls.length, 1);
});


test("stops when the B 站 player API imposes a platform access restriction", async () => {
  const {read, calls} = fakeRead(url => {
    if (url.pathname === "/x/web-interface/view") return json(url, biliMetadata());
    if (url.pathname === "/x/player/v2") return json(url, {code: -412});
    assert.fail("access restriction must end provider retrieval");
  });
  const result = await readSourceLink(new URL(biliPage), {read, transcribe() {assert.fail("restricted media");}});
  assert.equal(result.evidence, "description");
  assert.match(result.notice, /平台限制/);
  assert.equal(calls.length, 2);
});

test("keeps the original short link when a Douyin redirect has no supported video ID", async () => {
  const slidePage = "https://www.iesdouyin.com/share/slides/7634336492442408379/?tracking=third-party";
  const {read} = fakeRead(() => response(slidePage, "<title>分享图文</title>"));
  const result = await readSourceLink(new URL(douyinShort), {read});
  assert.equal(result.evidence, "unavailable");
  assert.equal(result.url, douyinShort);
});


test("preserves article step numbers from an ordered list", async () => {
  const url = new URL("https://example.org/instructions");
  const html = '<title>实验操作</title><article><p>下面是在公开实验中记录的三项具体操作过程。</p>' +
    '<ol start="3"><li>记录样本</li><li><p>校准信号</p></li><li value="8">验证结果</li></ol></article>';
  const {read} = fakeRead(() => response(url, html));
  const result = await readSourceLink(url, {read});
  assert.equal(result.evidence, "article");
  assert.match(result.text, /3\. 记录样本\n+4\. 校准信号\n+8\. 验证结果/);
});

test("picture mode fetches only an allowed H.264 representation of the requested B 站 part", async () => {
  const {read, calls} = fakeRead(url => {
    if (url.href === biliShort + "?p=2") return response(biliPage, "");
    if (url.pathname === "/x/web-interface/view") return json(url, biliMetadata());
    if (url.pathname === "/x/player/v2") return json(url, {code: 0});
    if (url.pathname === "/x/player/playurl") {
      assert.equal(url.searchParams.get("cid"), "456");
      assert.equal(url.searchParams.get("qn"), "64");
      assert.equal(url.searchParams.get("fnval"), "16");
      return json(url, {code: 0, data: {dash: {
        audio: [{baseUrl: biliAudio}],
        video: [
          {codecs: "hev1.1.6.L120.90", height: 720, baseUrl: biliPicture.replace("-avc", "-hevc")},
          {codecs: "avc1.64001F", height: 720, baseUrl: "https://bilivideo.com.evil.example/v.m4s"},
          {codecs: "avc1.64001E", height: 480, baseUrl: biliPicture},
        ],
      }}});
    }
    if (url.href === biliPicture) return response(url, media, "application/octet-stream");
    assert.fail("unexpected request " + url.href);
  });
  const picture = await readSourceLink(new URL(biliShort + "?p=2"), {
    read, mode: "picture", transcribe() { assert.fail("picture mode must skip transcription"); },
  });
  assert.deepEqual(picture, {body: media, contentType: "video/mp4"});
  assert.equal(calls.at(-1).maxBytes, 32 * 1024 * 1024);
  assert.ok(calls.at(-1).allowHosts.includes("bilivideo.com"));
  assert.equal(calls.at(-1).headers.referer, biliPage + "?p=2");
});

test("picture mode withholds media for ungranted, long, risk-gated, and DRM B 站 videos", async t => {
  const cases = [
    {name: "ungranted", view: {rights: {download: 0}}, status: 403, requests: 1},
    {name: "missing grant", view: {rights: {}}, status: 403, requests: 1},
    {name: "long part", view: {pages: [{page: 1, cid: 123, duration: 601}]}, status: 413, requests: 1},
    {name: "long playback", play: {timelength: 600100}, status: 413, requests: 3},
    {name: "risk-gated", player: {code: -412}, status: 403, requests: 2},
    {name: "DRM", play: {is_drm: true}, status: 403, requests: 3},
    {name: "DRM marker is a string", play: {is_drm: "true"}, status: 403, requests: 3},
  ];
  for (const sample of cases) await t.test(sample.name, async () => {
    const {read, calls} = fakeRead(url => {
      if (url.pathname === "/x/web-interface/view") return json(url, biliMetadata(sample.view));
      if (url.pathname === "/x/player/v2") return json(url, sample.player || {code: 0});
      if (url.pathname === "/x/player/playurl") {
        return json(url, {code: 0, data: {dash: {video: [{codecs: "avc1", baseUrl: biliPicture}]}, ...sample.play}});
      }
      assert.fail("blocked picture must skip the media request");
    });
    await assert.rejects(readSourceLink(new URL(biliPage), {read, mode: "picture"}), {status: sample.status});
    assert.equal(calls.length, sample.requests);
  });
});

test("picture mode for a permitted Douyin post uses only its declared download address", async () => {
  const webm = Buffer.from("1a45dfa3874282847765626d", "hex");
  const item = douyinItem({
    videoControl: {allowDownload: true},
    video: {duration: 4000, playAddr: {urlList: ["https://v11.douyinvod.com/play.mp4"]}, downloadAddr: {urlList: [douyinDownload]}},
  });
  const {read, calls} = fakeRead(url => {
    if (url.href === douyinShare) return response(url, douyinState([item]));
    if (url.href === douyinDownload) return response(url, webm, "video/webm");
    assert.fail("unexpected request " + url.href);
  });
  const result = await readSourceLink(new URL(douyinShare), {read, mode: "picture"});
  assert.deepEqual(result, {body: webm, contentType: "video/webm"});
  assert.deepEqual(calls.map(call => call.url.href), [douyinShare, douyinDownload]);
});

test("picture mode rejects playback-only Douyin addresses without a download request", async () => {
  const item = douyinItem({
    video_control: {allow_download: true},
    video: {play_addr: {url_list: [douyinDownload]}},
  });
  const {read, calls} = fakeRead(url => response(url, douyinState([item])));
  const preview = await readSourceLink(new URL(douyinShare), {read});
  assert.equal(preview.canReadPicture, undefined);
  await assert.rejects(readSourceLink(new URL(douyinShare), {read, mode: "picture"}), {status: 422});
  assert.deepEqual(calls.map(call => call.url.href), [douyinShare, douyinShare]);
});

test("picture mode cannot fetch a direct media link or unsupported provider path", async () => {
  for (const url of ["https://example.org/movie.mp4", biliPicture, "https://www.bilibili.com/bangumi/play/ep1", "https://www.douyin.com/user/example"]) {
    await assert.rejects(readSourceLink(new URL(url), {
      mode: "picture", read() { assert.fail("unsupported picture link must skip the request"); },
    }), {status: 422});
  }
});
