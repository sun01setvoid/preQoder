import { artifactVersions } from "./artifact-versions.mjs";
import { celestialArtifacts } from "./celestial-kinds.mjs";

function exhibitCard(model, index) {
  const { id, name, english, role, detail } = model;
  const image = "./assets/artifacts/" + id + ".png?v=" + artifactVersions[id];
  return `<figure class="gw-exhibit-card" data-reveal style="--sequence:${index}">
    <a class="gw-exhibit-picture" href="./artifact-lab.html?model=${id}" aria-label="${role} · ${name}，打开三维图鉴">
      <img src="${image}" width="480" height="480" alt="" loading="lazy" decoding="async">
      <span class="gw-exhibit-open" aria-hidden="true">三维观察</span>
    </a>
    <figcaption><span class="gw-exhibit-role">${role}</span><h3>${name}</h3><span class="gw-exhibit-name" lang="en">${english}</span><p>${detail}</p></figcaption>
  </figure>`;
}

function title(id, english, chinese, copy) {
  return `<header class="gw-exhibit-heading" data-reveal>
    <h2 id="${id}" tabindex="-1"><span class="gw-exhibit-mask"><span lang="en">${english}</span></span></h2>
    <div><p class="gw-exhibit-chinese">${chinese}</p><p>${copy}</p></div>
  </header>`;
}

function exhibitMarkup() {
  const directories = celestialArtifacts.slice(0, 6);
  const assets = celestialArtifacts.slice(6, 9);
  return `<section class="gw-exhibit-chapter" aria-labelledby="gw-armillary-title">
    ${title("gw-armillary-title", "ARMILLARY", "目录与归位", "从三重环架到开放星弧，沿星图下钻。到达中心时，向心的星枢带你回到上一层。")}
    <div class="gw-exhibit-armillary">
      ${exhibitCard(directories[0], 0)}
      <div class="gw-exhibit-levels">${directories.slice(1).map((item, index) => exhibitCard(item, index % 3)).join("")}</div>
    </div>
  </section>
  <section class="gw-exhibit-chapter" aria-labelledby="gw-assets-title">
    ${title("gw-assets-title", "ASSETS", "技能、指令与内容包", "由轮廓辨认资产。棱核是 Skill，羽针是 Prompt，晶匣中的晶片代表随包保留的参考与资源。")}
    <div class="gw-exhibit-assets">${assets.map(exhibitCard).join("")}</div>
  </section>
  <section class="gw-exhibit-chapter gw-exhibit-workflows" aria-labelledby="gw-workflows-title">
    ${title("gw-workflows-title", "WORKFLOWS", "任务路线", "把 Skill 和 Prompt 串成可执行的步骤。发现路线缺项时，可从字幕、文档或图片中的原文证据补齐。")}
    <div class="gw-exhibit-route">
      ${exhibitCard(celestialArtifacts[9], 0)}
      <div class="gw-exhibit-actions" data-reveal style="--sequence:1">
        <button type="button" data-mode="route">规划一条任务路线 <span aria-hidden="true">↗</span></button>
        <button type="button" data-mode="source">从素材提取 <span aria-hidden="true">↗</span></button>
      </div>
    </div>
  </section>
  <footer class="gw-exhibit-footer">
    <a href="#galaxy-workbench">返回银河</a>
    <a href="./artifact-lab.html">打开全套三维图鉴</a>
  </footer>`;
}

export function createGalaxyExhibit(root) {
  const stage = root.querySelector(".gw-stage");
  const masthead = root.querySelector(".gw-exhibit-intro");
  const chapters = root.querySelector(".gw-exhibit");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let openingTimer, readyObserver, openingFrame;
  let workbenchOpened = false, exhibitOpened = false;
  let revealObserver = null;

  function finishOpening() {
    readyObserver?.disconnect();
    clearTimeout(openingTimer);
    cancelAnimationFrame(openingFrame);
    root.dataset.opening = "complete";
  }

  function runOpening(surface) {
    finishOpening();
    if (reduced.matches) return;
    const duration = surface === "exhibit" ? 1520 : 820;
    root.dataset.opening = "waiting";
    const ready = () => stage.dataset.structure === "complete" || stage.dataset.space === "fallback";
    const begin = () => {
      readyObserver?.disconnect();
      clearTimeout(openingTimer);
      root.dataset.opening = surface;
      stage.dispatchEvent(new CustomEvent("galaxy-opening", { detail: { duration } }));
      openingTimer = setTimeout(finishOpening, duration + 80);
    };
    openingFrame = requestAnimationFrame(() => {
      if (ready()) { begin(); return; }
      readyObserver = new MutationObserver(() => { if (ready()) begin(); });
      readyObserver.observe(stage, { attributes: true, attributeFilter: ["data-space", "data-structure"] });
      openingTimer = setTimeout(begin, surface === "exhibit" ? 1200 : 400);
    });
  }

  function showChapters() {
    if (!chapters.childElementCount) chapters.innerHTML = exhibitMarkup();
    if (revealObserver || !("IntersectionObserver" in window)) return;
    chapters.dataset.revealEnabled = "true";
    revealObserver = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        const image = target.querySelector("img");
        if (image) image.loading = "eager";
        target.dataset.visible = "true";
        revealObserver?.unobserve(target);
      }
    }, { rootMargin: "0px 0px -10% 0px", threshold: .04 });
    chapters.querySelectorAll("[data-reveal]:not([data-visible])").forEach(element => revealObserver.observe(element));
  }

  reduced.addEventListener("change", () => { if (reduced.matches) finishOpening(); });

  return {
    setVisible(visible) {
      masthead.hidden = !visible;
      chapters.hidden = !visible;
      if (visible) {
        showChapters();
        workbenchOpened = true;
        if (!exhibitOpened) { exhibitOpened = true; runOpening("exhibit"); }
      } else {
        revealObserver?.disconnect();
        revealObserver = null;
        finishOpening();
        stage.dispatchEvent(new CustomEvent("galaxy-opening", { detail: { duration: 0 } }));
        if (window.scrollY > 0) window.scrollTo({top: 0, behavior: "instant"});
      }
    },
    openWorkbench() {
      if (workbenchOpened) return;
      workbenchOpened = true;
      runOpening("workbench");
    },
  };
}
