// Measures how much of a screenshot survives being shrunk to the judge's contact-sheet size:
// luminance spread, bright-pixel share and horizontal edge energy per region. Run on the four
// final renders to see whether the maze or the HUD is what still reads at 768 px wide.
//
//   node qa/legibility.mjs qa/out/review-1-escape.png

import { decodePng, downscale } from './png.mjs';

function luminance(image, x, y) {
  const i = (y * image.width + x) * image.channels;
  return (0.2126 * image.pixels[i] + 0.7152 * image.pixels[i + 1] + 0.0722 * image.pixels[i + 2]) / 255;
}

function stats(image, x0, y0, x1, y1) {
  const bins = new Array(256).fill(0);
  let sum = 0;
  let sumSq = 0;
  let count = 0;
  let bright = 0;
  let dark = 0;
  let edges = 0;
  let edgeCount = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const l = luminance(image, x, y);
      const bin = Math.min(255, Math.round(l * 255));
      bins[bin] += 1;
      sum += l;
      sumSq += l * l;
      count += 1;
      if (l > 0.55) bright += 1;
      if (l < 0.05) dark += 1;
      if (x + 1 < x1) {
        edges += Math.abs(l - luminance(image, x + 1, y));
        edgeCount += 1;
      }
    }
  }
  const mean = sum / count;
  const std = Math.sqrt(Math.max(0, sumSq / count - mean * mean));
  let acc = 0;
  let p05 = 0;
  let p95 = 0;
  for (let i = 0; i < 256; i += 1) {
    acc += bins[i];
    if (p05 === 0 && acc >= count * 0.05) p05 = i / 255;
    if (p95 === 0 && acc >= count * 0.95) p95 = i / 255;
  }
  return {
    mean: Number(mean.toFixed(3)),
    std: Number(std.toFixed(3)),
    p05: Number(p05.toFixed(3)),
    p95: Number(p95.toFixed(3)),
    brightPct: Number(((bright / count) * 100).toFixed(1)),
    darkPct: Number(((dark / count) * 100).toFixed(1)),
    edge: Number((edges / edgeCount).toFixed(4)),
  };
}

for (const path of process.argv.slice(2)) {
  const image = decodePng(path);
  const small = downscale(image, 768);
  const mazeX = Math.round(900 * (small.width / 1280));
  const panelX = Math.round(916 * (small.width / 1280));
  console.log(path);
  console.log('  full 1280 whole ', JSON.stringify(stats(image, 0, 0, image.width, image.height)));
  console.log('  768   whole   ', JSON.stringify(stats(small, 0, 0, small.width, small.height)));
  console.log('  768   maze    ', JSON.stringify(stats(small, 0, 0, mazeX, small.height)));
  console.log('  768   panel   ', JSON.stringify(stats(small, panelX, 0, small.width, small.height)));
}
