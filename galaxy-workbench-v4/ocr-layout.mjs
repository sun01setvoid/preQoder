function readBox(item) {
  const text = item?.text?.trim();
  const corners = item?.box;
  if (!text || corners?.length !== 4
    || !corners.every(point => point?.length === 2 && point.every(Number.isFinite))) return null;

  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  if (right <= left || bottom <= top) return null;
  return { text, left, right, center: (top + bottom) / 2, height: bottom - top };
}

function columnGap(height) {
  return Math.max(3, height * .8);
}

function orderRows(items) {
  const boxes = items.map(readBox).filter(Boolean)
    .sort((a, b) => a.center - b.center || a.left - b.left);
  const rows = [];
  for (const box of boxes) {
    const last = rows.at(-1);
    if (!last || box.center - last.center > Math.max(2, Math.min(last.height, box.height) * .55)) {
      rows.push({ center: box.center, height: box.height, boxes: [box] });
      continue;
    }

    const count = last.boxes.length;
    last.center = (last.center * count + box.center) / (count + 1);
    last.height = (last.height * count + box.height) / (count + 1);
    last.boxes.push(box);
  }
  for (const row of rows) {
    row.boxes.sort((a, b) => a.left - b.left);
    row.starts = row.boxes.filter((box, index) => {
      const previous = row.boxes[index - 1];
      return !previous || box.left - previous.right >= columnGap(Math.min(box.height, previous.height));
    });
  }
  return rows;
}

function joinRow(boxes) {
  return boxes.map((box, index) => {
    const previous = boxes[index - 1];
    if (!previous) return box.text;
    const close = box.left - previous.right <= Math.min(previous.height, box.height) * .6;
    const continuous = /^[,.!?;:，。！？；：、）]/u.test(box.text)
      || /[（(：；]$/u.test(previous.text)
      || (/\p{Script=Han}$/u.test(previous.text) && /^\p{Script=Han}/u.test(box.text));
    return (close && continuous ? "" : " ") + box.text;
  }).join("");
}

function isSideLabel(before, row, after) {
  if (!row || !after || row.boxes.length !== 1) return false;
  const [label] = row.boxes;
  const left = before.boxes[0].left;
  const nextLeft = after.boxes[0].left;
  const height = Math.max(before.height, after.height);
  return Math.abs(left - nextLeft) <= height * .5
    && Math.min(left, nextLeft) - label.right >= height
    && label.height >= height * 1.25
    && label.center - label.height / 2 < before.center + before.height / 2
    && label.center + label.height / 2 > after.center - after.height / 2;
}

function formatPlainRows(rows) {
  const lines = [];
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    const next = rows[index + 1];
    if (isSideLabel(row, next, rows[index + 2])) {
      lines.push(joinRow(next.boxes));
      index++;
    }
    lines.push(joinRow(row.boxes));
  }
  return lines.join("\n");
}

const numericCell = /^[+\-−]?(?:[$€¥￥£]\s*)?\p{Nd}[\p{Nd},.，．\s]*[%％]?$/u;

function columnStart(box, header, tolerance) {
  if (!numericCell.test(box.text) || header.some(cell => Math.abs(cell.left - box.left) <= tolerance)) {
    return box.left;
  }
  const rightAligned = header.find(cell => Math.abs(cell.right - box.right) <= tolerance);
  return rightAligned?.left ?? box.left;
}

function inferColumns(rows, tolerance, coordinate) {
  const starts = rows[0].starts.map(box => box.left);
  const columns = [];
  for (const row of rows) {
    if (row.starts.length < 2) continue;
    const positions = row.starts.map(coordinate);
    const shared = starts.filter(start => positions.some(x => Math.abs(x - start) <= tolerance)).length;
    if (!shared) continue;

    for (const x of positions) {
      let column = columns.find(candidate => Math.abs(x - candidate.x) <= tolerance);
      if (!column) {
        // Sharing only a leading column is common across distinct adjacent tables.
        if (shared < 2) continue;
        column = { x, count: 0 };
        columns.push(column);
      }
      column.x = (column.x * column.count + x) / (column.count + 1);
      column.count++;
    }
  }
  return columns.filter(column => column.count >= 2).map(column => column.x).sort((a, b) => a - b);
}

function placeCells(row, columns, tolerance, coordinate) {
  const groups = columns.map(() => []);
  let index = -1;
  for (const box of row.boxes) {
    const position = coordinate(box);
    const aligned = columns.findIndex(x => Math.abs(position - x) <= tolerance);
    if (aligned >= 0) index = aligned;
    if (index < 0 || box.right > (columns[index + 1] ?? Infinity) + tolerance) return null;

    const previous = groups[index].at(-1);
    if (aligned < 0 && box.left - previous.right >= columnGap(row.height)) return null;
    groups[index].push(box);
  }
  return groups.map(joinRow);
}

function readTable(rows, start) {
  const first = rows[start];
  if (first.starts.length < 2) return null;

  const nearby = [first];
  for (let index = start + 1; index < rows.length; index++) {
    const row = rows[index];
    if (row.center - nearby.at(-1).center > first.height * 3.5
      || row.height < first.height * .55 || row.height > first.height * 1.8) break;
    nearby.push(row);
  }
  if (nearby.length < 3) return null;

  const tolerance = Math.max(3, Math.ceil(first.height * .6));
  const coordinate = box => columnStart(box, first.starts, tolerance);
  const columns = inferColumns(nearby, tolerance, coordinate);
  if (columns.length < 2) return null;

  // An isolated box before the first repeated column can share the header baseline.
  const headerStart = first.boxes.findIndex(box => box.right + tolerance >= columns[0]);
  if (headerStart < 0) return null;
  const beforeHeader = first.boxes.slice(0, headerStart);
  nearby[0] = { ...first, boxes: first.boxes.slice(headerStart) };

  const table = [];
  let lastMultiCell = -1;
  for (const row of nearby) {
    const cells = placeCells(row, columns, tolerance, coordinate);
    if (!cells) break;
    if (cells.filter(Boolean).length >= 2) lastMultiCell = table.length;
    table.push(cells);
  }

  // Interior rows can have missing cells. Require multi-cell rows at both ends
  // and repeat the position of every column before treating whitespace as a cell.
  if (lastMultiCell < 2 || table[0].filter(Boolean).length < 2) return null;
  table.length = lastMultiCell + 1;
  if (columns.some((_, index) => table.filter(row => row[index]).length < 2)) return null;
  return { rows: table, beforeHeader };
}

const markdownRuleCell = /^:?-{3,}:?$/;

function toMarkdownRow(cells, rule = false) {
  const escaped = cells.map(cell => cell.replaceAll("\\", "\\\\").replaceAll("|", "\\|")
    .replace(/\r?\n/g, " "));
  if (!rule && escaped.every(cell => markdownRuleCell.test(cell))) {
    escaped[0] = escaped[0].replace("-", "\\-");
  }
  return "| " + escaped.join(" | ") + " |";
}

export function formatOcrText(items) {
  const rows = orderRows(items);
  const parts = [];
  let plain = [];
  for (let index = 0; index < rows.length;) {
    const table = readTable(rows, index);
    if (!table) {
      plain.push(rows[index++]);
      continue;
    }
    if (table.beforeHeader.length) plain.push({ ...rows[index], boxes: table.beforeHeader });
    if (plain.length) {
      parts.push(formatPlainRows(plain));
      plain = [];
    }
    const [header, ...body] = table.rows;
    const rule = toMarkdownRow(header.map(() => "---"), true);
    parts.push([toMarkdownRow(header), rule, ...body.map(row => toMarkdownRow(row))].join("\n"));
    index += table.rows.length;
  }
  if (plain.length) parts.push(formatPlainRows(plain));
  return parts.join("\n\n");
}

function readMarkdownRow(line) {
  const text = line?.trim();
  if (!text?.startsWith("|") || !text.endsWith("|")) return null;
  const values = [];
  let value = "";
  for (let index = 1; index < text.length; index++) {
    const character = text[index];
    const next = text[index + 1];
    if (character === "\\" && (next === "\\" || next === "|" || next === "-")) {
      value += next;
      index++;
    } else if (character === "|") {
      values.push(value.trim());
      value = "";
    } else {
      value += character;
    }
  }
  return !value && values.length >= 2 ? values : null;
}

function isMarkdownRule(line, width) {
  const cells = line?.trim().split("|");
  return cells?.length === width + 2 && !cells[0] && !cells.at(-1)
    && cells.slice(1, -1).every(cell => markdownRuleCell.test(cell.trim()));
}

function readMarkdownTable(lines, start) {
  const header = readMarkdownRow(lines[start]);
  if (!header || !isMarkdownRule(lines[start + 1], header.length)) return null;

  const rows = [];
  for (let index = start + 2; index < lines.length; index++) {
    const row = readMarkdownRow(lines[index]);
    if (row?.length !== header.length || isMarkdownRule(lines[index + 1], header.length)) break;
    rows.push(row);
  }
  return rows.length ? { type: "table", header, rows } : null;
}

export function splitOcrText(text) {
  const blocks = [];
  const lines = text.split(/\r?\n/);
  let plain = [];
  let fence;
  const addPlain = () => {
    const content = plain.join("\n").replace(/^(?:[ \t]*\n)+|(?:\n[ \t]*)+$/g, "");
    if (content.trim()) blocks.push({ type: "text", text: content });
    plain = [];
  };

  for (let index = 0; index < lines.length;) {
    const line = lines[index];
    const marker = line.match(/^ {0,3}(\x60{3,}|~{3,})(.*)$/);
    if (marker) {
      const [, run, suffix] = marker;
      if (!fence) fence = run;
      else if (fence[0] === run[0] && run.length >= fence.length && !suffix.trim()) fence = undefined;
      plain.push(line);
      index++;
      continue;
    }
    const table = !fence && readMarkdownTable(lines, index);
    if (!table) {
      plain.push(line);
      index++;
      continue;
    }
    addPlain();
    blocks.push(table);
    index += 2 + table.rows.length;
  }
  addPlain();
  return blocks;
}
