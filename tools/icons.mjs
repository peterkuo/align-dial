// Original minimal precision emblem for Align Dial (concentric ring + offset dot + vermilion index needle).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function mix(a, b, t) {
  const u = clamp01(t);
  return [
    Math.round(a[0] + (b[0] - a[0]) * u),
    Math.round(a[1] + (b[1] - a[1]) * u),
    Math.round(a[2] + (b[2] - a[2]) * u)
  ];
}

function blend(bg, fg, alpha) {
  return mix(bg, fg, clamp01(alpha));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

const BG = [0x2c, 0x4a, 0x3e];     // Deep quiet forest pine
const PAPER = [0xf4, 0xf2, 0xec];  // Warm matte rice paper
const MUTED = [0x8b, 0xa1, 0x97];  // Soft drafting hairline
const NEEDLE = [0xd1, 0x56, 0x44]; // Vintage camera vermilion index mark

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const cx = n / 2;
  const cy = n * 0.46;
  const ringR = n * 0.25;
  const ringW = Math.max(2, n * 0.022);
  const dotR = n * 0.045;
  const dotX = cx + n * 0.048; // Subtle intentional offset evoking calibration
  const dotY = cy;
  const tickInner = n * 0.285;
  const tickOuter = n * 0.328;
  const tickW = Math.max(1.5, n * 0.011);

  for (let y = 0; y < n; y++) {
    const rowStart = y * (n * 3 + 1);
    data[rowStart] = 0;
    for (let x = 0; x < n; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let rgb = BG;

      // Subtle outer compass registration ticks (left, right, top)
      const dx = px - cx;
      const dy = py - cy;
      const d = Math.hypot(dx, dy);
      if (Math.abs(dy) < tickW && d >= tickInner && d <= tickOuter) {
        const a = 1 - smoothstep(tickW - 0.8, tickW + 0.8, Math.abs(dy));
        rgb = blend(rgb, MUTED, a * 0.85);
      }
      if (dy < 0 && Math.abs(dx) < tickW && d >= tickInner && d <= tickOuter) {
        const a = 1 - smoothstep(tickW - 0.8, tickW + 0.8, Math.abs(dx));
        rgb = blend(rgb, MUTED, a * 0.85);
      }

      // Main circular ring
      const ringDist = Math.abs(d - ringR);
      if (ringDist < ringW + 1.5) {
        const a = 1 - smoothstep(ringW * 0.5 - 0.6, ringW * 0.5 + 0.9, ringDist);
        rgb = blend(rgb, PAPER, a);
      }

      // Faint center hairline cross
      if (Math.abs(dx) < n * 0.004 + 0.6 && Math.abs(dy) < n * 0.075) {
        rgb = blend(rgb, MUTED, 0.55);
      }
      if (Math.abs(dy) < n * 0.004 + 0.6 && Math.abs(dx) < n * 0.075) {
        rgb = blend(rgb, MUTED, 0.55);
      }

      // Solid calibration dot
      const dotDist = Math.hypot(px - dotX, py - dotY);
      if (dotDist < dotR + 1.5) {
        const a = 1 - smoothstep(dotR - 0.8, dotR + 0.8, dotDist);
        rgb = blend(rgb, PAPER, a);
      }

      // Lower vernier scale ticks (resembling vintage camera dial)
      const dialY = n * 0.825;
      const inDialBand = px > n * 0.19 && px < n * 0.81;
      if (inDialBand) {
        const spacing = n * 0.062;
        const rel = px - cx;
        const nearest = Math.round(rel / spacing) * spacing;
        const td = Math.abs(rel - nearest);
        const major = Math.round(rel / spacing) % 2 === 0;
        const th = major ? n * 0.052 : n * 0.028;
        if (Math.abs(py - dialY) < th / 2 && td < Math.max(1.2, n * 0.007) + 0.8) {
          const a = 1 - smoothstep(n * 0.005, n * 0.009, td);
          rgb = blend(rgb, major ? PAPER : MUTED, a * (major ? 0.72 : 0.45));
        }
      }

      // Vermilion center index needle intersecting the dial bar
      const needleW = Math.max(2, n * 0.015);
      if (py >= n * 0.755 && py <= n * 0.885 && Math.abs(dx) < needleW + 1) {
        const a = 1 - smoothstep(needleW * 0.5 - 0.6, needleW * 0.5 + 0.8, Math.abs(dx));
        rgb = blend(rgb, NEEDLE, a);
      }

      const off = rowStart + 1 + x * 3;
      data[off] = rgb[0];
      data[off + 1] = rgb[1];
      data[off + 2] = rgb[2];
    }
  }

  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
console.log('Generated Align Dial icons: 180, 192, 512');
