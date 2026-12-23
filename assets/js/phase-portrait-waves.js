// Homepage banner: optimal control under model uncertainty.
//
// System:  dx/dt = theta sin(x) + u     Cost: q (1 - cos x) + u^2 / 2
// Pontryagin's minimum principle gives u = -p, with p the co-state, and
//   dx/dt = theta sin(x) - p
//   dp/dt = -theta p cos(x) - q sin(x)
// Horizontal axis: state x. Vertical axis: co-state p.
//
// Two trajectories start together, one at each edge of the page. At regular
// intervals all trajectories split in two: one side continues with a
// slightly lower theta, the other with a slightly higher theta.
// The white line is the nominal model (theta = 1).
(function () {
  const canvas = document.getElementById("phase-portrait");
  if (!canvas || !canvas.getContext) return;

  // Settings to play with
  const UNCERTAINTY = 0.72; // largest difference in theta, reached at the end of a tree
  const SPLITS = 6; // number of splits; a tree ends with 2^SPLITS branches
  const SPEED = 0.016; // distance per frame
  const LOW = [190, 134, 255]; // purple: theta below nominal
  const HIGH = [104, 236, 140]; // green: theta above nominal
  const Q = 1.2; // state cost

  const ctx = canvas.getContext("2d");
  const field = document.createElement("canvas");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0;
  let height = 0;
  let ratio = 1;
  let scale = 1;
  let length = 1; // distance a tree travels, set from the page width
  let trees = [];
  let frame = null;
  let visible = true;

  const random = (a, b) => a + Math.random() * (b - a);
  const flow = (x, p, theta) => [theta * Math.sin(x) - p, -theta * p * Math.cos(x) - Q * Math.sin(x)];
  const toScreen = (x, p) => [width / 2 + x * scale, height / 2 - p * scale];
  const toState = (sx, sy) => [(sx - width / 2) / scale, (height / 2 - sy) / scale];

  // One step of fixed length along the flow, so the lines grow at an even pace
  function step(x, p, theta, ds) {
    const a = flow(x, p, theta);
    const na = Math.hypot(a[0], a[1]) + 0.02;
    const b = flow(x + (ds / 2) * (a[0] / na), p + (ds / 2) * (a[1] / na), theta);
    const nb = Math.hypot(b[0], b[1]) + 0.02;
    return [x + ds * (b[0] / nb), p + ds * (b[1] / nb)];
  }

  function color(c, alpha) {
    const t = Math.max(0, Math.min(1, c * 0.8 + 0.5));
    const mix = LOW.map((v, i) => Math.round(v + (HIGH[i] - v) * t));
    return "rgba(" + mix.join(",") + "," + alpha + ")";
  }

  // Along a nominal trajectory e is constant, which gives p directly from x
  const inside = (x, e) => Math.sin(x) ** 2 + 2 * Q * (1 - Math.cos(x)) + e;

  // Background: evenly spread curves of the nominal model
  function drawField() {
    field.width = canvas.width;
    field.height = canvas.height;
    const g = field.getContext("2d");
    g.scale(ratio, ratio);
    g.strokeStyle = "rgba(217, 168, 255, 0.12)";
    g.lineWidth = 1;
    const reach = width / 2 / scale + 0.1;
    for (const e of [0, 0.9, 2.4, 4.6, 7.6, 11.5, 16.5]) {
      for (const sign of [-1, 1]) {
        g.beginPath();
        for (let x = -reach; x <= reach; x += 0.03) g.lineTo(...toScreen(x, Math.sin(x) + sign * Math.sqrt(inside(x, e))));
        g.stroke();
      }
    }
    const wells = Math.ceil(reach / (2 * Math.PI)) + 1;
    for (const e of [-0.9, -2, -3.2, -4.3]) {
      for (let n = -wells; n < wells; n++) {
        const top = [];
        const bottom = [];
        for (let x = 2 * Math.PI * n; x < 2 * Math.PI * (n + 1); x += 0.004) {
          const v = inside(x, e);
          if (v < 0) continue;
          top.push(toScreen(x, Math.sin(x) + Math.sqrt(v)));
          bottom.push(toScreen(x, Math.sin(x) - Math.sqrt(v)));
        }
        g.beginPath();
        top.concat(bottom.reverse()).forEach((at) => g.lineTo(at[0], at[1]));
        g.closePath();
        g.stroke();
      }
    }
  }

  function addTree(x, p, mouse) {
    const layer = document.createElement("canvas");
    layer.width = canvas.width;
    layer.height = canvas.height;
    const g = layer.getContext("2d");
    g.scale(ratio, ratio);
    trees.push({
      mouse: Boolean(mouse),
      layer: layer,
      g: g,
      tips: [{ x: x, p: p, theta: 1, c: 0, nominal: true, line: [toScreen(x, p)] }],
      grown: 0,
      steps: 0,
      level: 0,
      rest: 0,
      fade: 1,
      closing: false,
    });
  }

  // Both trees start at the same moment, as a single trajectory each
  function addPair() {
    const e = random(1.3, 2.1);
    for (const side of [-1, 1]) {
      const x = side * (width / 2 / scale - 0.12);
      addTree(x, Math.sin(x) + side * Math.sqrt(inside(x, e)));
    }
  }

  // Draw the branch since the last split as one smooth curve
  function drawLine(g, tip, count) {
    const line = tip.line;
    if (line.length < 2) return;
    g.strokeStyle = tip.nominal ? "#ffffff" : color(tip.c, 0.4 + 0.5 / Math.sqrt(count));
    g.lineWidth = tip.nominal ? 1.8 : 1.1;
    g.lineJoin = "round";
    g.beginPath();
    g.moveTo(line[0][0], line[0][1]);
    for (let i = 1; i < line.length; i++) g.lineTo(line[i][0], line[i][1]);
    g.stroke();
  }

  // Finished branches move to the layer of the tree, so they are drawn once
  function store(tree) {
    tree.tips.forEach((tip) => drawLine(tree.g, tip, tree.tips.length));
  }

  function split(tree) {
    store(tree);
    tree.level += 1;
    const shift = 0.5 ** tree.level; // halves every time, so branches fill the fan evenly
    const tips = [];
    tree.tips.forEach((tip) => {
      const at = tip.line[tip.line.length - 1];
      if (tree.level <= 5) {
        tree.g.fillStyle = tip.nominal ? "#ffffff" : color(tip.c, 1);
        tree.g.beginPath();
        tree.g.arc(at[0], at[1], tip.nominal ? 2.8 : 2, 0, 2 * Math.PI);
        tree.g.fill();
      }
      if (!tip.nominal || tree.level === 1) {
        for (const way of [-1, 1]) {
          tips.push({ x: tip.x, p: tip.p, theta: tip.theta, c: tip.c + way * shift, nominal: false, line: [at] });
        }
      }
      if (tip.nominal) tips.push({ x: tip.x, p: tip.p, theta: 1, c: 0, nominal: true, line: [at] });
    });
    // Draw the white line last, on top of the others
    tree.tips = tips.filter((tip) => !tip.nominal).concat(tips.filter((tip) => tip.nominal));
  }

  function grow(tree) {
    if (tree.closing) tree.fade -= 1 / 120;
    if (tree.grown >= length) {
      tree.rest += 1;
      if (tree.rest > 260) tree.closing = true;
      return;
    }
    if (tree.level < SPLITS && tree.grown >= ((tree.level + 0.7) * length) / (SPLITS * 1.75)) split(tree);
    tree.grown += SPEED;
    tree.steps += 1;
    const spread = UNCERTAINTY * (0.4 + 0.6 * Math.min(1, tree.grown / length)); // grows along the way
    tree.tips.forEach((tip) => {
      tip.theta += (1 + spread * tip.c - tip.theta) * 0.04;
      const s = step(tip.x, tip.p, tip.theta, SPEED);
      tip.x = s[0];
      tip.p = s[1];
      // Keep one point in three; the last point always follows the tip
      if (tip.line.length > 1 && tree.steps % 3) tip.line.pop();
      tip.line.push(toScreen(tip.x, tip.p));
    });
    if (tree.grown >= length) store(tree);
  }

  function advance() {
    trees.forEach(grow);
    trees = trees.filter((tree) => tree.fade > 0);
    if (!trees.some((tree) => !tree.mouse)) addPair(); // start again after both have faded
  }

  function draw() {
    // Copy the layers pixel for pixel, so nothing gets blurred
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(field, 0, 0);
    trees.forEach((tree) => {
      ctx.globalAlpha = Math.max(0, tree.fade);
      ctx.drawImage(tree.layer, 0, 0);
      if (tree.grown >= length) return;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      tree.tips.forEach((tip) => {
        drawLine(ctx, tip, tree.tips.length);
        const at = tip.line[tip.line.length - 1];
        ctx.fillStyle = tip.nominal ? "#ffffff" : color(tip.c, 0.95);
        ctx.beginPath();
        ctx.arc(at[0], at[1], tip.nominal ? 2.8 : 1.4, 0, 2 * Math.PI);
        ctx.fill();
      });
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    });
    ctx.globalAlpha = 1;
  }

  function loop() {
    advance();
    draw();
    frame = requestAnimationFrame(loop);
  }

  function update() {
    const run = visible && !document.hidden && !still.matches;
    if (run && frame === null) frame = requestAnimationFrame(loop);
    if (!run && frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    if (!box.width || (box.width === width && box.height === height)) return;
    width = box.width;
    height = box.height;
    // Ordinary screens get twice the pixels, so thin lines stay smooth
    const screen = window.devicePixelRatio || 1;
    ratio = screen < 1.5 ? screen * 2 : Math.min(screen, 2.5);
    scale = Math.max(62, height / 6.8);
    length = Math.max(8, (width / scale) * 1.42);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    drawField();
    trees = [];
    addPair();
    // Without animation, show the finished trees instead of an empty banner
    if (still.matches) for (let i = 0; i < length / SPEED + 2; i++) advance();
    draw();
  }

  resize();
  update();

  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", update);
  if (still.addEventListener) still.addEventListener("change", update);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      update();
    }).observe(canvas);
  }

  // Moving the mouse or tapping starts a new tree at that point
  let last = null;
  function start(event) {
    if (still.matches) return;
    const now = Date.now();
    const box = canvas.getBoundingClientRect();
    const sx = event.clientX - box.left;
    const sy = event.clientY - box.top;
    if (event.type === "pointermove" && last) {
      if (now - last.time < 1600 || Math.hypot(sx - last.x, sy - last.y) < 120) return;
    }
    last = { time: now, x: sx, y: sy };
    const open = trees.filter((tree) => tree.mouse && !tree.closing);
    if (open.length > 1) open[0].closing = true;
    const s = toState(sx, sy);
    addTree(s[0], s[1], true);
  }
  canvas.parentElement.addEventListener("pointermove", start);
  canvas.parentElement.addEventListener("pointerdown", start);
})();
