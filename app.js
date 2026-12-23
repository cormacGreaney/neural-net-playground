(() => {
  const $ = id => document.getElementById(id);
  const css = getComputedStyle(document.documentElement);
  const colour = name => css.getPropertyValue('--' + name).trim();
  const INK = colour('ink'), MAGENTA = colour('magenta');
  const BANDS = [[-3.5, colour('mid')], [-1.2, colour('shallow')], [0, colour('shore')], [1.2, colour('land')], [3.5, colour('high')]];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const RATES = [0.001, 0.003, 0.01, 0.03, 0.1, 0.3];
  const PASSES = [0.1, 0.3, 0.6, 3, 6];
  const LIMIT = 3000;

  const chart = $('chart'), net = $('net'), lossChart = $('loss');
  let network, points = [], shape = letterShape('C');
  let playing = !calm, passes = 0, owed = 0, losses = [];
  let tool = 'land', activation = 'tanh', picked = null, frames = 0;
  let width = 0, height = 0, unit = 1;

  const value = id => +$(id).value;
  const sizes = () => [2, ...Array(value('layers')).fill(value('neurons')), 1];
  const toChart = p => [width / 2 + p.x * unit, height / 2 + p.y * unit];

  function fit(canvas) {
    const dpr = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
    return [w, h];
  }

  function resize() {
    [width, height] = fit(chart);
    unit = Math.min(width, height) / 2;
    fit(net);
    fit(lossChart);
  }

  function newNetwork() {
    network = new Network(sizes(), activation);
    passes = owed = 0;
    losses = [];
    if (picked && !network.out[picked[0]]?.length) picked = null;
    if (picked && picked[1] >= network.out[picked[0]].length) picked = null;
  }

  function newSurvey() {
    points = shape ? survey(shape, width / 2 / unit, height / 2 / unit, value('mistakes') / 100) : [];
    restart();
  }

  function restart() {
    newNetwork();
    if (calm) for (let i = 0; i < 400; i++) learn();
    else playing = true;
    draw();
  }

  function learn() {
    const lessons = points.filter(p => !p.test);
    if (!lessons.length) return;
    losses.push(network.train(lessons, RATES[value('rate')]));
    passes++;
  }

  function score(x, y) {
    const z = network.forward(x, y);
    if (!picked) return z;
    const a = network.out[picked[0]][picked[1]];
    return activation === 'tanh' ? a * 5 : (a - 0.5) * 4;
  }

  // Marching squares
  function trace(ctx, grid, cols, rows, sx, sy, level) {
    const edge = [];
    ctx.beginPath();
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const i = r * cols + c;
        const v = [grid[i] - level, grid[i + 1] - level, grid[i + cols + 1] - level, grid[i + cols] - level];
        const above = v.filter(z => z > 0).length;
        if (!above) continue;
        const at = [[c, r], [c + 1, r], [c + 1, r + 1], [c, r + 1]];
        if (above === 4) {
          let end = c + 1;
          while (end < cols - 1 && grid[i + end - c + 1] > level && grid[i + cols + end - c + 1] > level) end++;
          ctx.rect(c * sx, r * sy, (end - c) * sx, sy);
          c = end - 1;
          continue;
        }
        const shapePoints = [], cuts = [];
        for (let k = 0; k < 4; k++) {
          const n = (k + 1) % 4;
          if (v[k] > 0) shapePoints.push(at[k]);
          if (v[k] > 0 !== v[n] > 0) {
            const t = v[k] / (v[k] - v[n]);
            const cut = [at[k][0] + (at[n][0] - at[k][0]) * t, at[k][1] + (at[n][1] - at[k][1]) * t];
            shapePoints.push(cut);
            cuts.push(cut);
          }
        }
        shapePoints.forEach(([x, y], k) => ctx[k ? 'lineTo' : 'moveTo'](x * sx, y * sy));
        ctx.closePath();
        for (let k = 0; k + 1 < cuts.length; k += 2) edge.push(cuts[k], cuts[k + 1]);
      }
    }
    return edge;
  }

  function drawChart() {
    const ctx = chart.getContext('2d'), step = Math.sqrt(width * height / 7000);
    const cols = Math.ceil(width / step) + 1, rows = Math.ceil(height / step) + 1;
    const sx = width / (cols - 1), sy = height / (rows - 1), grid = new Float64Array(cols * rows);
    for (let r = 0, i = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) grid[i++] = score((c * sx - width / 2) / unit, (r * sy - height / 2) / unit);
    }

    ctx.fillStyle = colour('deep');
    ctx.fillRect(0, 0, width, height);
    for (const [level, fill] of BANDS) {
      const edge = trace(ctx, grid, cols, rows, sx, sy, level);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.beginPath();
      for (let k = 0; k < edge.length; k += 2) {
        ctx.moveTo(edge[k][0] * sx, edge[k][1] * sy);
        ctx.lineTo(edge[k + 1][0] * sx, edge[k + 1][1] * sy);
      }
      ctx.lineCap = 'round';
      ctx.strokeStyle = level ? '#1b344266' : INK;
      ctx.lineWidth = level ? 0.8 : 2.5;
      ctx.stroke();
    }

    for (const p of points) {
      const [x, y] = toChart(p), wrong = network.forward(p.x, p.y) > 0 !== p.land > 0;
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, 7);
      ctx.fillStyle = p.land && !p.test ? INK : '#ffffffd9';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = p.land ? INK : '#2d7da3';
      ctx.setLineDash(p.test ? [2, 1.6] : []);
      ctx.stroke();
      ctx.setLineDash([]);
      if (wrong) {
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, 7);
        ctx.strokeStyle = MAGENTA;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    drawBorder(ctx);
  }

  function drawBorder(ctx) {
    const b = 8, across = Math.round(width / 60), down = Math.round(height / 60);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, b); ctx.fillRect(0, height - b, width, b);
    ctx.fillRect(0, 0, b, height); ctx.fillRect(width - b, 0, b, height);
    ctx.fillStyle = INK;
    for (let i = 0; i < across; i += 2) for (const y of [2, height - b + 2]) ctx.fillRect(b + i * (width - 2 * b) / across, y, (width - 2 * b) / across, b - 4);
    for (let i = 0; i < down; i += 2) for (const x of [2, width - b + 2]) ctx.fillRect(x, b + i * (height - 2 * b) / down, b - 4, (height - 2 * b) / down);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.strokeRect(b + 0.5, b + 0.5, width - 2 * b - 1, height - 2 * b - 1);
  }

  function nodes() {
    const w = net.clientWidth, h = net.clientHeight, columns = network.sizes.length;
    const size = Math.min(38, h / Math.max(...network.sizes) - 5);
    return network.sizes.map((n, k) => Array.from({ length: n }, (_, j) => ({
      x: size / 2 + 2 + k * (w - size - 4) / (columns - 1),
      y: h / 2 + (j - (n - 1) / 2) * Math.min(h / n, size + 14),
      size
    })));
  }

  const TILE = 16;
  const tile = Object.assign(document.createElement('canvas'), { width: TILE, height: TILE });
  const RGB = ['deep', 'mid', 'shallow', 'shore', 'land', 'high'].map(n => colour(n).match(/\w\w/g).map(h => parseInt(h, 16)));

  function drawNet() {
    const ctx = net.getContext('2d'), all = nodes();
    ctx.clearRect(0, 0, net.clientWidth, net.clientHeight);

    network.layers.forEach(({ n, m, w }, k) => {
      for (let j = 0; j < n; j++) for (let p = 0; p < m; p++) {
        const v = w[j * (m + 1) + p], a = all[k][p], b = all[k + 1][j], mid = (a.x + b.x) / 2;
        const strength = Math.min(1, Math.abs(v) / 2.5);
        if (strength < 0.06) continue;
        ctx.beginPath();
        ctx.moveTo(a.x + a.size / 2, a.y);
        ctx.bezierCurveTo(mid, a.y, mid, b.y, b.x - b.size / 2, b.y);
        ctx.globalAlpha = 0.12 + strength * 0.7;
        ctx.strokeStyle = v > 0 ? INK : MAGENTA;
        ctx.lineWidth = 0.6 + strength * 2;
        ctx.stroke();
      }
    });
    ctx.globalAlpha = 1;

    const scores = network.out.map(o => Array.from(o, () => new Float64Array(TILE * TILE)));
    for (let r = 0, i = 0; r < TILE; r++) for (let c = 0; c < TILE; c++, i++) {
      network.forward((c + 0.5) / TILE * 2 - 1, (r + 0.5) / TILE * 2 - 1);
      network.out.forEach((o, k) => o.forEach((a, j) => { scores[k][j][i] = a; }));
    }
    const t = tile.getContext('2d'), image = t.createImageData(TILE, TILE);
    const top = all.length - 1;
    all.forEach((column, k) => column.forEach(({ x, y, size }, j) => {
      for (let i = 0; i < TILE * TILE; i++) {
        const a = scores[k][j][i];
        const z = k === top ? a : k === 0 || activation === 'tanh' ? a * 5 : (a - 0.5) * 4;
        const band = BANDS.filter(([level]) => z > level).length;
        image.data.set([...RGB[band], 255], i * 4);
      }
      t.putImageData(image, 0, 0);
      const chosen = picked ? picked[0] === k && picked[1] === j : k === top;
      ctx.drawImage(tile, x - size / 2, y - size / 2, size, size);
      ctx.strokeStyle = chosen ? MAGENTA : INK;
      ctx.lineWidth = chosen ? 3 : 1;
      ctx.strokeRect(x - size / 2, y - size / 2, size, size);
    }));
  }

  function drawLoss() {
    const ctx = lossChart.getContext('2d'), w = lossChart.clientWidth, h = lossChart.clientHeight;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = colour('rule');
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h - 0.5);
    ctx.lineTo(w, h - 0.5);
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = '15px "Alegreya Sans", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('How wrong it is, pass by pass', w, 13);
    if (losses.length < 2) return;
    const top = Math.max(0.8, losses[0]);
    ctx.beginPath();
    for (let x = 0; x <= w; x++) {
      const v = losses[Math.round(x / w * (losses.length - 1))];
      ctx.lineTo(x, h - 2 - Math.min(1, v / top) * (h - 22));
    }
    ctx.strokeStyle = MAGENTA;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function accuracy(group) {
    if (!group.length) return null;
    return group.filter(p => network.forward(p.x, p.y) > 0 === p.land > 0).length / group.length;
  }

  function verdict(seen, unseen) {
    if (seen === null) return 'The chart is empty. Add some land and some sea.';
    if (points.every(p => p.land === points[0].land)) return `There is only ${points[0].land ? 'land' : 'sea'} so far. Add some ${points[0].land ? 'sea' : 'land'} for it to tell apart.`;
    if (passes < 20) return 'It starts out guessing.';
    if (seen > 0.9 && unseen !== null && unseen < 0.88 && seen - unseen > 0.1) return "It's memorising. It does well on the marks it learns from, but not on new ones.";
    if (seen > 0.95) return 'It has found the coast.';
    if (passes < 500) return 'Still working it out.';
    if (value('rate') > 3) return "It's overshooting. Turn the learning rate down and start again.";
    if (seen > 0.88) return 'Nearly there. A few tricky spots are still catching it out.';
    return 'It has stalled. Try more layers or neurons, or start again.';
  }

  function drawStats() {
    const seen = accuracy(points.filter(p => !p.test)), unseen = accuracy(points.filter(p => p.test));
    const percent = v => (v === null ? '–' : Math.round(v * 100) + '%');
    $('seen').textContent = percent(seen);
    $('unseen').textContent = percent(unseen);
    $('passes').textContent = `${passes.toLocaleString()} passes`;
    $('run').textContent = playing ? 'Pause' : passes ? 'Keep training' : 'Train';
    const text = verdict(seen, unseen);
    if ($('verdict').textContent !== text) $('verdict').textContent = text;
    $('viewing').hidden = !picked;
    if (picked) $('viewing').firstElementChild.textContent = picked[0] === 0
      ? `Input: ${picked[1] ? 'how far down' : 'how far across'}`
      : `Layer ${picked[0]}, neuron ${picked[1] + 1}`;
  }

  function draw() {
    drawChart();
    drawNet();
    drawLoss();
    drawStats();
  }

  function frame() {
    if (playing) {
      owed += PASSES[value('speed') - 1];
      const until = performance.now() + 12;
      while (playing && owed >= 1 && performance.now() < until) {
        learn();
        owed--;
        if (passes && passes % LIMIT === 0) playing = false;
      }
      owed = Math.min(owed, 1);
      if (++frames % 3 === 0 || !playing) draw();
    }
    requestAnimationFrame(frame);
  }

  function radios(box, group, items, on) {
    box.insertAdjacentHTML('beforeend', items.map(([label, v], k) =>
      `<label><input type="radio" autocomplete="off" name="${group}" value="${v}" ${k ? '' : 'checked'}><span>${label}</span></label>`).join(''));
    box.addEventListener('change', e => on(e.target.value));
  }

  let last = null;
  function mark(e) {
    const r = chart.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    if (last && Math.hypot(px - last[0], py - last[1]) < 16) return;
    last = [px, py];
    const x = (px - width / 2) / unit, y = (py - height / 2) / unit;
    if (tool === 'erase') points = points.filter(p => Math.hypot(p.x - x, p.y - y) * unit > 18);
    else points.push({ x, y, land: +(tool === 'land'), test: false });
    if (!playing && points.length) playing = true;
    draw();
  }
  chart.addEventListener('pointerdown', e => {
    if (e.button) return;
    chart.setPointerCapture(e.pointerId);
    last = null;
    mark(e);
  });
  chart.addEventListener('pointermove', e => { if (chart.hasPointerCapture(e.pointerId)) mark(e); });

  function pick(k, j) {
    picked = k === network.sizes.length - 1 ? null : [k, j];
    draw();
  }
  net.addEventListener('click', e => {
    const r = net.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    nodes().forEach((column, k) => column.forEach((n, j) => {
      if (Math.abs(n.x - x) <= n.size / 2 + 3 && Math.abs(n.y - y) <= n.size / 2 + 2) pick(k, j);
    }));
  });
  net.addEventListener('keydown', e => {
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === 'Escape') { picked = null; draw(); }
    if (!move) return;
    e.preventDefault();
    const [k, j] = picked || [network.sizes.length - 1, 0];
    const column = Math.max(0, Math.min(network.sizes.length - 1, k + move[0]));
    pick(column, Math.max(0, Math.min(network.sizes[column] - 1, j + move[1])));
  });
  $('back').onclick = () => { picked = null; draw(); };

  $('run').onclick = () => {
    if (calm) for (let i = 0; i < 200; i++) learn();
    else playing = !playing;
    draw();
  };
  $('reset').onclick = restart;
  $('letterform').onsubmit = e => {
    e.preventDefault();
    const letter = $('letter').value.trim().toUpperCase();
    if (!letter) return $('letter').focus();
    $('letter').value = letter;
    shape = letterShape(letter);
    newSurvey();
  };
  $('shapes').onclick = e => {
    const name = e.target.dataset.shape;
    if (name === undefined) return;
    shape = SHAPES[name] || null;
    newSurvey();
  };

  const LABELS = { rate: v => RATES[v], mistakes: v => v + '%', speed: v => ['Slowest', 'Slow', 'Normal', 'Fast', 'Fastest'][v - 1] };
  document.querySelectorAll('.sliders input').forEach(input => {
    const show = () => { input.nextElementSibling.textContent = (LABELS[input.id] || String)(input.value); };
    show();
    input.addEventListener('reset', show);
    input.addEventListener('input', () => {
      show();
      if (input.id === 'mistakes' && shape) newSurvey();
      if (input.id === 'layers' || input.id === 'neurons') restart();
    });
  });
  radios($('tools'), 'tool', [['Land', 'land'], ['Sea', 'sea'], ['Rub out', 'erase']], v => { tool = v; });
  radios($('activation'), 'activation', [['Smooth (tanh)', 'tanh'], ['Sharp (ReLU)', 'relu']], v => { activation = v; restart(); });

  $('defaults').onclick = () => {
    const relabel = shape && value('mistakes') > 0;
    document.querySelectorAll('.sliders input').forEach(input => {
      input.value = input.defaultValue;
      input.dispatchEvent(new Event('reset'));
    });
    activation = 'tanh';
    $('activation').querySelector('[value=tanh]').checked = true;
    if (relabel) newSurvey();
    else restart();
  };

  resize();
  newSurvey();
  new ResizeObserver(() => { resize(); draw(); }).observe(chart);
  document.fonts.ready.then(draw);
  requestAnimationFrame(frame);
})();
