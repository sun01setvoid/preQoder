const scenePlaceholder = "【画面内容】";

export function promptPathsFromIndex(text) {
  const paths = new Set();
  for (const link of text.matchAll(/\[(?:提示词|Prompt)\]\(([^)\r\n]+)\)/gi)) {
    try {
      const path = decodeURIComponent(link[1].trim().replace(/^<(.*)>$/, "$1").split("#")[0])
        .replace(/^\.\//, "").normalize("NFC");
      if (/\.(?:md|txt)$/i.test(path) && !/[:\\]|^\/|(?:^|\/)\.\.(?:\/|$)/.test(path)) paths.add(path);
    } catch {
      // A malformed reference does not affect other entries.
    }
  }
  return paths;
}

export function readPromptTemplate(body) {
  const lines = body.replace(/\r\n?/g, "\n").split("\n");
  const headings = [];
  let fence;
  for (const [index, line] of lines.entries()) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = undefined;
    } else if (marker) {
      fence = marker[1];
    } else {
      const heading = /^ {0,3}(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/.exec(line);
      if (heading) headings.push({ index, depth: heading[1].length, title: heading[2] });
    }
  }

  function section(title) {
    const start = headings.findIndex(heading => heading.title === title);
    if (start < 0) return null;
    const heading = headings[start];
    const next = headings.slice(start + 1).find(item => item.depth <= heading.depth);
    return { line: heading.index + 1, lines: lines.slice(heading.index + 1, next?.index) };
  }

  const reusable = section("可复用模板");
  if (!reusable) return null;
  const example = reusable.lines.findIndex(line => line.trim() === "一段可替换的画面内容");
  const cleaned = content => content.join("\n").trim().replace(/^`{3,}(?:text|markdown|md|plain)?[ \t]*\n([\s\S]*?)\n`{3,}$/, "$1");
  const template = cleaned(example < 0 ? reusable.lines : reusable.lines.slice(0, example));
  if (!template) return null;
  return { template, negative: cleaned(section("负向提示词")?.lines || []),
    line: reusable.line, hasScene: template.includes(scenePlaceholder) };
}

export function applyPromptScene(definition, scene) {
  const content = scene.trim();
  const prepared = content ? definition.template.replaceAll(scenePlaceholder, () => content) : definition.template;
  return definition.negative ? `${prepared}\n\n负向提示词\n${definition.negative}` : prepared;
}
