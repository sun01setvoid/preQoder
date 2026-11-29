const eventBudget = 42;
const bandsX = 8;
const bandsY = 6;

function spreadAcrossVideo(events, duration) {
  if (events.length <= eventBudget) return events;
  const strongest = (left,right) => right.score - left.score || left.time - right.time;
  const slots = new Map();
  for (const event of events) {
    const slot = Math.min(eventBudget - 1,Math.floor(event.time / duration * eventBudget));
    if (event.score > (slots.get(slot)?.score ?? 0)) slots.set(slot,event);
  }
  const chosen = new Set(slots.values());
  const reserve = events.filter(event=>!chosen.has(event)).sort(strongest);
  return [...chosen,...reserve.slice(0,eventBudget - chosen.size)];
}

export function createKeyframePicker(width,height,duration) {
  const area = width * height;
  const cellByPixel = new Uint8Array(area);
  const cellArea = new Uint16Array(bandsX * bandsY);
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y * bandsY / height) * bandsX;
    for (let x = 0; x < width; x++) {
      const cell = row + Math.floor(x * bandsX / width);
      cellByPixel[y * width + x] = cell;
      cellArea[cell]++;
    }
  }
  const gained = new Uint16Array(cellArea.length);
  const lost = new Uint16Array(cellArea.length);
  const events = new Map();
  let earlier = new Uint8Array(area);
  let current = new Uint8Array(area);
  let lastTime = -1;
  let recentMotion = 0;

  function observe(time, rgba) {
    if (!Number.isFinite(time) || time < 0 || time >= duration || time <= lastTime || rgba.length !== area * 4) return;
    for (let pixel = 0, byte = 0; pixel < area; pixel++, byte += 4) {
      current[pixel] = (54 * rgba[byte] + 183 * rgba[byte + 1] + 19 * rgba[byte + 2]) >> 8;
    }
    if (lastTime >= 0) {
      gained.fill(0);
      lost.fill(0);
      let totalChange = 0;
      let changedPixels = 0;
      for (let pixel = width; pixel < area; pixel++) {
        const difference = Math.abs(current[pixel] - earlier[pixel]);
        totalChange += difference;
        if (difference < 13) continue;
        changedPixels++;

        // Sharp new strokes can be concentrated in a small part of an otherwise static frame.
        const nowEdge = Math.max(Math.abs(current[pixel] - current[pixel - 1]),Math.abs(current[pixel] - current[pixel - width]));
        const oldEdge = Math.max(Math.abs(earlier[pixel] - earlier[pixel - 1]),Math.abs(earlier[pixel] - earlier[pixel - width]));
        const cell = cellByPixel[pixel];
        if (nowEdge >= 24 && nowEdge - oldEdge >= 14) gained[cell]++;
        if (oldEdge >= 24 && oldEdge - nowEdge >= 14) lost[cell]++;
      }

      const average = totalChange / area;
      const changed = changedPixels / area;
      const shot = changed >= .34 && average >= Math.max(10,recentMotion * 2.5 + 5);
      let local = 0;
      if (changed < .45) {
        for (let cell = 0; cell < cellArea.length; cell++) {
          const additions = gained[cell] - lost[cell] * 1.2;
          if (additions >= Math.max(3,cellArea[cell] * .018)) {
            local = Math.max(local,additions / cellArea[cell]);
          }
        }
      }
      if (shot || local) {
        const score = local ? .8 + Math.min(1,local * 4) : .45 + Math.min(.65,changed * .35 + average / 180);
        const slot = local ? "text-" + Math.floor(time / .16) : "shot-" + Math.floor(time / .32);
        if (score > (events.get(slot)?.score ?? 0)) events.set(slot,{time,score});
      }
      recentMotion += (average - recentMotion) * .12;
    }
    const swap = earlier;
    earlier = current;
    current = swap;
    lastTime = time;
  }

  function finish() {
    return spreadAcrossVideo([...events.values()],duration).map(event=>event.time).sort((left,right)=>left - right);
  }

  return {observe,finish};
}
