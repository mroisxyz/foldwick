// Print a coarse ASCII preview of a PNG, so a headless run's screenshot can be checked for
// composition (is the maze there, is the panel there, is anything blank?) without an image
// viewer. `gamma` below 1 lifts the dark end for inspecting night-coloured frames.
//
//   node qa/ascii.mjs <file.png> [columns] [gamma]

import { decodePng } from './png.mjs';

const path = process.argv[2];
const cols = Number(process.argv[3] ?? 110);
const gamma = Number(process.argv[4] ?? 1);
const image = decodePng(path);
const rows = Math.max(1, Math.round((cols * image.height) / image.width / 2.2));
const ramp = ' .:-=+*#%@';
for (let ry = 0; ry < rows; ry += 1) {
  let line = '';
  for (let rx = 0; rx < cols; rx += 1) {
    const x = Math.min(image.width - 1, Math.floor(((rx + 0.5) / cols) * image.width));
    const y = Math.min(image.height - 1, Math.floor(((ry + 0.5) / rows) * image.height));
    const i = (y * image.width + x) * image.channels;
    const lum = (0.2126 * image.pixels[i] + 0.7152 * image.pixels[i + 1] + 0.0722 * image.pixels[i + 2]) / 255;
    line += ramp[Math.min(ramp.length - 1, Math.floor(lum ** gamma * ramp.length))];
  }
  console.log(line);
}
