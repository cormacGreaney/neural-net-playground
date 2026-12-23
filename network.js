const ACTIVATIONS = {
  tanh: { f: Math.tanh, slope: a => 1 - a * a },
  relu: { f: z => Math.max(0, z), slope: a => (a > 0 ? 1 : 0) }
};

const sigmoid = z => 1 / (1 + Math.exp(-z));

// Fully connected network with one sigmoid output, trained with Adam on cross-entropy loss
class Network {
  constructor(sizes, activation = 'tanh', random = Math.random) {
    this.sizes = sizes;
    this.act = ACTIVATIONS[activation];
    this.steps = 0;
    this.out = sizes.map(n => new Float64Array(n));
    this.err = sizes.map(n => new Float64Array(n));
    this.layers = sizes.slice(1).map((n, k) => {
      const m = sizes[k], count = n * (m + 1);
      const w = new Float64Array(count), scale = Math.sqrt((activation === 'relu' ? 6 : 3) / m);
      for (let i = 0; i < count; i++) w[i] = (random() * 2 - 1) * scale;
      return { n, m, w, grad: new Float64Array(count), mean: new Float64Array(count), square: new Float64Array(count) };
    });
  }

  // Above zero means land
  forward(x, y) {
    const { out, layers } = this;
    out[0][0] = x;
    out[0][1] = y;
    for (let k = 0; k < layers.length; k++) {
      const { n, m, w } = layers[k], from = out[k], to = out[k + 1], last = k === layers.length - 1;
      for (let j = 0, i = 0; j < n; j++) {
        let z = 0;
        for (let p = 0; p < m; p++) z += w[i++] * from[p];
        z += w[i++];
        to[j] = last ? z : this.act.f(z);
      }
    }
    return out[layers.length][0];
  }

  backward(x, y, label) {
    const { out, err, layers } = this, top = layers.length;
    const p = sigmoid(this.forward(x, y));
    err[top][0] = p - label;
    for (let k = top - 1; k >= 0; k--) {
      const { n, m, w, grad } = layers[k], from = out[k], below = err[k];
      below.fill(0);
      for (let j = 0, i = 0; j < n; j++) {
        const e = err[k + 1][j];
        for (let q = 0; q < m; q++, i++) {
          grad[i] += e * from[q];
          below[q] += e * w[i];
        }
        grad[i++] += e;
      }
      if (k > 0) for (let q = 0; q < m; q++) below[q] *= this.act.slope(from[q]);
    }
    return -Math.log(Math.max(1e-12, label ? p : 1 - p));
  }

  update(count, rate) {
    this.steps++;
    const a = 1 - 0.9 ** this.steps, b = 1 - 0.999 ** this.steps;
    for (const { w, grad, mean, square } of this.layers) {
      for (let i = 0; i < w.length; i++) {
        const g = grad[i] / count;
        mean[i] = 0.9 * mean[i] + 0.1 * g;
        square[i] = 0.999 * square[i] + 0.001 * g * g;
        w[i] -= rate * (mean[i] / a) / (Math.sqrt(square[i] / b) + 1e-8);
        grad[i] = 0;
      }
    }
  }

  train(points, rate, batch = 16) {
    const order = points.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    let loss = 0;
    for (let i = 0; i < order.length; i += batch) {
      const group = order.slice(i, i + batch);
      for (const p of group) loss += this.backward(p.x, p.y, p.land);
      this.update(group.length, rate);
    }
    return loss / Math.max(1, order.length);
  }
}
