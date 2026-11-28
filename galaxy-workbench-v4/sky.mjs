export function drawSky(stage, sky) {
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (!width || !height) return;
  sky.width = Math.round(width * dpr);
  sky.height = Math.round(height * dpr);
  const ctx = sky.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  let seed = 6327;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const glow = (x, y, size, color) => {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, size);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, "transparent");
    ctx.fillStyle = gradient;
    ctx.fillRect(x - size, y - size, size * 2, size * 2);
  };
  glow(width * .48, height * .41, width * .50, "#2d438782");
  glow(width * .29, height * .28, width * .30, "#7443a34e");
  glow(width * .72, height * .69, width * .32, "#17488350");
  const x0 = width * .49;
  const y0 = height * .43;
  const scale = Math.max(width, height) * .61;
  const twist = -.30;
  for (let index = 0; index < 3200; index++) {
    const rad = Math.pow(random(), .72) * scale;
    const scatter = (random() + random() + random() - 1.5) * (.27 + .53 * rad / scale);
    const angle = 4.6 * rad / scale + (index % 3) * Math.PI * 2 / 3 + scatter;
    const x = Math.cos(angle) * rad;
    const y = Math.sin(angle) * rad * .52;
    const px = x0 + x * Math.cos(twist) - y * Math.sin(twist);
    const py = y0 + x * Math.sin(twist) + y * Math.cos(twist);
    const alpha = .03 + random() * (1 - rad / scale) * .31;
    ctx.fillStyle = index % 3 === 1 ? `rgba(177, 149, 255, ${alpha})` : `rgba(142, 196, 255, ${alpha})`;
    const size = random() > .95 ? 1.7 : .75;
    ctx.fillRect(px, py, size, size);
  }
  for (let i = 0; i < 130; i++) {
    const x = random() * width;
    const y = random() * height;
    const alpha = .10 + random() * .55;
    ctx.fillStyle = `rgba(204, 226, 255, ${alpha})`;
    const r = random() > .94 ? 1.7 : .8;
    ctx.fillRect(x, y, r, r);
  }
}
