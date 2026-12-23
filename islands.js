// Coordinates run from -1 to 1 across the shorter side of the chart
const SHAPES = {
  spiral: (x, y) => { const r = Math.hypot(x, y); return r < 0.92 && Math.sin(Math.atan2(y, x) + r * 7) > 0; },
  atoll: (x, y) => { const r = Math.hypot(x, y); return r > 0.4 && r < 0.75; },
  islands: (x, y) => [[-0.5, -0.45, 0.32], [0.5, -0.3, 0.27], [-0.2, 0.5, 0.36], [0.62, 0.55, 0.2]].some(([a, b, r]) => Math.hypot(x - a, y - b) < r)
};

function letterShape(letter) {
  const size = 200, c = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const x = c.getContext('2d', { willReadFrequently: true });
  x.font = '900 200px Arial, Helvetica, sans-serif';
  const m = x.measureText(letter), w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  x.scale(size * 0.96 / w, size * 0.96 / h);
  const left = w * 0.02 + m.actualBoundingBoxLeft, top = h * 0.02 + m.actualBoundingBoxAscent;
  x.fillText(letter, left, top);
  x.lineWidth = 6;
  x.strokeText(letter, left, top);
  const data = x.getImageData(0, 0, size, size).data;
  return (px, py) => {
    const i = Math.floor((px / 0.72 + 1) / 2 * size), j = Math.floor((py / 0.78 + 1) / 2 * size);
    return i >= 0 && j >= 0 && i < size && j < size && data[(j * size + i) * 4 + 3] > 127;
  };
}

// One in five points is held back for testing
function survey(shape, halfWidth, halfHeight, mistakes) {
  const points = [], gap = 0.112, pad = 0.09;
  for (let y = -halfHeight + pad; y < halfHeight - pad; y += gap) {
    for (let x = -halfWidth + pad; x < halfWidth - pad; x += gap) {
      const px = x + (Math.random() - 0.3) * gap * 0.7, py = y + (Math.random() - 0.3) * gap * 0.7;
      const wrong = Math.random() < mistakes;
      points.push({ x: px, y: py, land: +(shape(px, py) !== wrong), test: Math.random() < 0.2 });
    }
  }
  return points;
}
