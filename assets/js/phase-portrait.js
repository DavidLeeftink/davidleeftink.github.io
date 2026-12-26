// Homepage banner: the phase portrait of an optimal control problem.
//
// System:  dx/dt = theta sin(x) + u     Cost: q (1 - cos x) + u^2 / 2
// Pontryagin's minimum principle gives u = -p, with p the co-state, and
//   dx/dt = theta sin(x) - p
//   dp/dt = -theta p cos(x) - q sin(x)
// Horizontal axis: state x. Vertical axis: co-state p.
//
// Small groups of particles follow the flow. Now and then a particle splits in
// two, and the new one continues with a slightly different theta.
//
// The "banner" line in _pages/about.md picks one of six styles:
//   ensemble    Figure 1 of the CDC paper (arXiv 2504.02543): every line has its own
//               theta, and all lines of a group get the same control, the one that
//               minimizes the mean Hamiltonian. Cost: q x^2 / 2 + u^2 / 2
//   particles   the original
//   posterior   every group starts as one white particle and keeps splitting,
//               purple = lower theta, green = higher theta
//   target      the optimal controller steers every particle to a target,
//               each particle with its own theta. Loose lilac particles away
//               from the target are not controlled and follow the flow
//   steer       posterior and target together, in waves: one white particle on
//               each side splits into many models, purple from below and green
//               from above. All arrive at the target together, which pulses.
//               Faint neutral particles drift along without control.
//   swarm       the flow is made visible by hundreds of tiny particles
(function () {
  const canvas = document.getElementById("phase-portrait");
  if (!canvas || !canvas.getContext) return;

  // Settings to play with
  const GROUPS = 6; // groups of particles at the same time
  const PARTICLES = 5; // particles at the start of a group
  const MAX_PARTICLES = 12; // particles after splitting
  const SPLIT_EVERY = 75; // frames between two splits
  const UNCERTAINTY = 0.28; // largest difference in theta
  const TRAIL = ["ensemble", "target", "steer"].includes(canvas.dataset.style) ? 290 : 170; // length of the trails
  const DT = 0.012; // speed
  const Q = 1.6; // state cost

  const STYLE = canvas.dataset.style || "particles";
  const ENSEMBLE = STYLE === "ensemble"; // one shared control for all lines of a group
  const CONTROL = ENSEMBLE || STYLE === "target" || STYLE === "steer"; // particles go to a target
  // Colors of the lines on the light banner (day) and on the dark banner (night).
  // The background itself is set in _sass/_refresh.scss
  const DAY = {
    main: "36, 8, 63", // the line for theta = 1, and the target
    low: [112, 56, 206], // purple: lower theta
    high: [8, 134, 92], // green: higher theta
    lighter: 0.3, // how much lighter some of the lines are
    colors: ["140, 100, 210", "140, 100, 210", "8, 134, 92"], // loose particles: purple, purple, green
    field: "120, 80, 190", // thin lines in the background
    fieldStrength: 0.22,
    tracers: "110, 100, 125, ",
  };
  const NIGHT = {
    main: "255, 255, 255",
    low: [190, 134, 255],
    high: [104, 236, 140],
    lighter: 0.42,
    colors: ["217, 168, 255", "217, 168, 255", "143, 227, 166"],
    field: "217, 168, 255",
    fieldStrength: 0.2,
    tracers: "206, 200, 214, ",
  };
  const page = document.documentElement;
  const now = () => (page.dataset.theme === "dark" ? NIGHT : DAY);
  let look = now();
  const LOOSE = 7; // style "target": uncontrolled particles, on a wide screen
  const PULSE = STYLE === "target" || ENSEMBLE ? 85 : 120; // frames that the target stays visible
  const TRACERS = 0.00105; // swarm: tiny particles per pixel

  // Style "ensemble": theta = 1 + SPREAD * z, with z from a standard normal distribution.
  // Per set of z: the co-states at t = 0 for |x| = 4.4, 4.8, ..., 7.2, solved beforehand
  // with the shooting method, so that lambda = 2 x for every line at t = HORIZON.
  const QX = 0.5; // state cost
  const SPREAD = 0.0001;
  const HORIZON = 6;
  const EVEN = 0.032; // distance per frame of the fastest line in a group
  const LONGEST = 0.028; // longest time step, for the slow last part
  const FIRST = 4.4; // smallest starting point in the table
  const ENSEMBLES = [
    {
      z: [-1.367, -1.049, -0.6, -0.234, 0.013, 0.4, 0.634, 0.845, 0.978, 1.342],
      start: [
        [1.6370521, 1.7814863, 1.9854616, 2.151764, 2.2640107, 2.4399018, 2.5462669, 2.6421847, 2.7026481, 2.8681389],
        [2.0427483, 2.1510087, 2.3038969, 2.4285473, 2.512681, 2.6445194, 2.7242456, 2.7961414, 2.8414624, 2.9655093],
        [2.5001796, 2.5866294, 2.7087158, 2.8082536, 2.8754376, 2.9807163, 3.0443816, 3.1017943, 3.1379859, 3.2370458],
        [3.0431909, 3.1160371, 3.2189123, 3.3027873, 3.3593997, 3.4481131, 3.5017611, 3.5501407, 3.5806381, 3.6641133],
        [3.6772721, 3.7413864, 3.8319302, 3.9057514, 3.955578, 4.033658, 4.0808758, 4.1234568, 4.150299, 4.2237697],
        [4.3752988, 4.4335686, 4.5158584, 4.5829499, 4.628234, 4.6991958, 4.7421089, 4.780808, 4.8052031, 4.8719758],
        [5.0793066, 5.1332813, 5.2095048, 5.2716497, 5.3135949, 5.379324, 5.4190725, 5.4549176, 5.4775135, 5.5393615],
        [5.7151112, 5.7653434, 5.8362806, 5.8941148, 5.93315, 5.9943184, 6.0313086, 6.0646659, 6.0856935, 6.1432482],
      ],
    },
    {
      z: [-1.37, -0.894, -0.608, -0.22, -0.001, 0.149, 0.313, 0.757, 1.151, 1.537],
      start: [
        [1.6424207, 1.8586258, 1.9885565, 2.1648544, 2.2643763, 2.3325471, 2.4070853, 2.6089061, 2.788024, 2.9635242],
        [2.0467721, 2.208828, 2.3062165, 2.4383591, 2.512955, 2.5640521, 2.6199218, 2.7711971, 2.9054574, 3.0370086],
        [2.5033926, 2.6327999, 2.710568, 2.8160886, 2.8756563, 2.9164595, 2.961074, 3.081875, 3.1890902, 3.2941437],
        [3.045898, 3.1549421, 3.2204728, 3.3093893, 3.3595839, 3.3939667, 3.4315613, 3.5333553, 3.6237021, 3.7122286],
        [3.6796544, 3.7756276, 3.8333033, 3.9115617, 3.9557397, 3.9860013, 4.0190897, 4.1086829, 4.1882014, 4.2661183],
        [4.3774633, 4.4646878, 4.5171058, 4.5882299, 4.6283805, 4.6558832, 4.6859551, 4.7673804, 4.8396496, 4.9104633],
        [5.0813109, 5.1621059, 5.2106595, 5.2765398, 5.3137299, 5.3392047, 5.3670591, 5.4424797, 5.5094189, 5.5750097],
        [5.7169759, 5.7921685, 5.8373547, 5.8986651, 5.9332751, 5.9569824, 5.982904, 6.0530906, 6.1153837, 6.176421],
      ],
    },
    {
      z: [-1.273, -1.127, -0.897, -0.625, -0.281, 0.073, 0.267, 0.685, 0.908, 1.334],
      start: [
        [1.7660471, 1.8323571, 1.9368281, 2.0603918, 2.2166857, 2.377547, 2.4657121, 2.6556965, 2.7570623, 2.9507205],
        [2.1394383, 2.1891407, 2.2674465, 2.360063, 2.4772122, 2.5977853, 2.6638695, 2.8062738, 2.8822542, 3.0274163],
        [2.5773908, 2.61708, 2.67961, 2.7535677, 2.847116, 2.9433988, 2.9961702, 3.109888, 3.1705633, 3.2864862],
        [3.1082507, 3.1416946, 3.1943852, 3.2567053, 3.3355335, 3.4166665, 3.4611347, 3.5569605, 3.6080898, 3.7057756],
        [3.7345289, 3.763964, 3.8103388, 3.8651888, 3.9345684, 4.0059766, 4.0451149, 4.1294554, 4.1744568, 4.2604355],
        [4.427329, 4.4540809, 4.4962282, 4.5460781, 4.6091328, 4.6740312, 4.7096015, 4.7862531, 4.827152, 4.9052926],
        [5.127493, 5.1522729, 5.1913132, 5.237488, 5.2958938, 5.3560068, 5.3889541, 5.4599531, 5.4978357, 5.5702131],
        [5.7599483, 5.7830099, 5.8193427, 5.8623149, 5.9166691, 5.9726115, 6.0032726, 6.0693443, 6.1045975, 6.1719505],
      ],
    },
  ];

  const ctx = canvas.getContext("2d");
  // The flow lines never change, so they get their own canvas and are drawn once
  const field = document.createElement("canvas");
  field.setAttribute("aria-hidden", "true");
  canvas.parentElement.insertBefore(field, canvas);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0;
  let height = 0;
  let ratio = 1;
  let scale = 1;
  let tall = 1; // vertical scale, relative to the horizontal one
  let centerX = 0; // position of the target
  let centerY = 0;
  let narrow = false; // phones: the whole figure in a strip below the text
  let groups = [];
  let tracers = [];
  let loose = [];
  let pulses = [];
  let pause = 0;
  let side = 1;
  let frame = null;
  let visible = true;
  let tick = 0;
  let slow = 0; // 1: lower resolution, 2: also half the frames
  let before = null;
  let owed = 0;
  let late = 0;
  let seen = 0;

  const random = (a, b) => a + Math.random() * (b - a);
  const flow = (x, p, theta) => [theta * Math.sin(x) - p, -theta * p * Math.cos(x) - (ENSEMBLE ? QX * x : Q * Math.sin(x))];
  const toScreen = (x, p) => [centerX + x * scale, centerY - p * scale * tall];
  const toState = (sx, sy) => [(sx - centerX) / scale, (centerY - sy) / scale / tall];

  function step(x, p, theta, dt) {
    const a = flow(x, p, theta);
    const b = flow(x + (dt / 2) * a[0], p + (dt / 2) * a[1], theta);
    return [x + dt * b[0], p + dt * b[1]];
  }

  function drawField() {
    const sharp = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
    field.width = Math.round(width * sharp);
    field.height = Math.round(height * sharp);
    const g = field.getContext("2d");
    g.scale(sharp, sharp);
    g.strokeStyle = "rgba(" + look.field + ", " + look.fieldStrength * (STYLE === "swarm" ? 0.35 : narrow ? 0.5 : 1) + ")";
    g.lineWidth = 1;
    g.lineJoin = "round";
    const reachX = Math.max(centerX, width - centerX) / scale + 1;
    const reachP = Math.max(centerY, height - centerY) / scale / tall + 1;
    for (let x = -Math.ceil(reachX / Math.PI) * Math.PI; x <= reachX; x += Math.PI / 2) {
      for (let p = -reachP; p <= reachP; p += narrow ? 0.95 : 0.42) {
        for (const dt of [0.015, -0.015]) {
          let s = [x, p];
          g.beginPath();
          g.moveTo(...toScreen(...s));
          for (let i = 0; i < 180; i++) {
            s = step(s[0], s[1], 1, dt);
            if (Math.abs(s[1]) > reachP + 1) break;
            g.lineTo(...toScreen(...s));
          }
          g.stroke();
        }
      }
    }
  }

  const mix = (c) => look.low.map((v, i) => Math.round(v + (look.high[i] - v) * Math.max(0, Math.min(1, c * 0.6 + 0.5)))).join(", ");

  function makeParticle(s, theta, color) {
    return { s: s, theta: theta, goal: theta, c: 0, trail: [toScreen(...s)], color: color };
  }

  function addGroup(x, p, color) {
    if (ENSEMBLE && groups.length > 4) return; // let the lines on their way arrive first
    if (CONTROL) return addTargetGroup(x);
    const particles = [];
    const count = STYLE === "posterior" ? 1 : PARTICLES;
    const around = STYLE === "posterior" ? 0 : 0.13;
    for (let i = 0; i < count; i++) {
      const s = [x + random(-around, around), p + random(-around, around)];
      particles.push(makeParticle(s, 1, STYLE === "posterior" ? look.main : color));
    }
    groups.push({ particles: particles, age: 0, level: 0, life: random(420, 660) });
    if (groups.length > GROUPS + 3) groups.shift();
  }

  function addRandomGroup() {
    const x = random(-0.5, 0.5) * (width / scale);
    const p = random(-0.4, 0.4) * (height / scale);
    addGroup(x, p, look.colors[Math.floor(Math.random() * look.colors.length)]);
  }

  // Style "target": groups start from the left and from the right in turn,
  // always towards the target in the middle
  function addNextTargetGroup() {
    side = -side;
    if (ENSEMBLE) return addEnsemble(side * random(0.72, 0.97) * Math.min(6.6, width / 2 / scale));
    addTargetGroup(side * random(0.76, 0.97) * Math.min(5.2, width / 2 / scale));
  }

  // Style "steer": both sides start together, equally far away
  function addWave() {
    const x = random(0.82, 0.97) * Math.min(5.2, width / 2 / scale);
    addTargetGroup(-x);
    addTargetGroup(x);
  }

  // Shades of purple below the target and of green above it, as in the CDC paper
  function shade(way, c) {
    const base = way < 0 ? look.low : look.high;
    const light = Math.max(-1, Math.min(1, c));
    return base.map((v) => Math.round(light > 0 ? v + (255 - v) * look.lighter * light : v * (1 + 0.22 * light))).join(", ");
  }

  function addEnsemble(x) {
    const way = x < 0 ? -1 : 1;
    const set = ENSEMBLES[Math.floor(Math.random() * ENSEMBLES.length)];
    const row = Math.max(0, Math.min(set.start.length - 1, Math.round((Math.abs(x) - FIRST) / 0.4)));
    const from = way * (FIRST + 0.4 * row);
    const particles = set.z.map((z, i) => makeParticle([from, way * set.start[row][i]], 1 + SPREAD * z, shade(way, z / 2)));
    // The line for theta = 1, under the same control. Drawn last, on top
    const mean = set.start[row].reduce((a, b) => a + b) / set.z.length;
    particles.push(makeParticle([from, way * mean], 1, look.main));
    groups.push({ particles: particles, age: 0, level: 0, life: Infinity, shared: true, time: 0, start: particles.map((one) => one.trail[0]), target: 0 });
    if (groups.length > 6) groups.shift();
  }

  // One step for a whole group. The control u = -mean(co-state) is the same for every line
  function moveTogether(group) {
    const lines = group.particles;
    const count = lines.length - 1; // without the line for theta = 1
    const slope = (states) => {
      let u = 0;
      for (let i = 0; i < count; i++) u -= states[i][1] / count;
      return states.map(([x, p], i) => [lines[i].theta * Math.sin(x) + u, -QX * x - p * lines[i].theta * Math.cos(x)]);
    };
    const shift = (states, k, dt) => states.map((s, i) => [s[0] + dt * k[i][0], s[1] + dt * k[i][1]]);
    const now = lines.map((one) => one.s);
    const a = slope(now);
    // The system itself is much faster far away from the target. Smaller time steps there
    // give an even speed on the screen, along exactly the same lines
    const fastest = Math.max(...a.map((v) => Math.hypot(v[0], v[1])));
    const dt = Math.min(LONGEST, EVEN / fastest, HORIZON - group.time);
    group.time += dt;
    if (group.time >= HORIZON - 1e-9) group.life = group.age + 200; // arrived: the trail fades
    const b = slope(shift(now, a, dt / 2));
    const c = slope(shift(now, b, dt / 2));
    const d = slope(shift(now, c, dt));
    lines.forEach((one, i) => {
      one.s = one.s.map((v, j) => v + (dt / 6) * (a[i][j] + 2 * b[i][j] + 2 * c[i][j] + d[i][j]));
    });
  }

  function addTargetGroup(x) {
    if (ENSEMBLE) return addEnsemble(x);
    if (Math.abs(x) > 5.4) return; // too far away from the target in the middle
    const goal = 0;
    const way = x >= goal ? 1 : -1;
    const particles = [];
    const count = STYLE === "steer" ? 1 : 10;
    for (let i = 0; i < count; i++) {
      const nominal = i === count - 1; // drawn last, on top
      const c = nominal ? 0 : random(-1, 1);
      const one = makeParticle([x, 0], 1 + 0.675 * c, nominal ? look.main : shade(way, 0));
      one.way = way;
      one.s[1] = optimalCostate(one);
      one.trail = [toScreen(...one.s)];
      particles.push(one);
    }
    groups.push({
      particles: particles,
      age: 0,
      level: 0,
      life: STYLE === "steer" ? Infinity : 520, // "steer": until every trail has reached the target
      travel: travelTime(x, goal),
      start: particles.map((one) => one.trail[0]),
      target: goal,
    });
    if (STYLE === "target" && groups.length > 6) groups.shift();
  }

  // Style "steer": distance per frame of a controlled particle. It follows the nominal model for
  // every theta, so that all particles of a group arrive at the same moment.
  const pace = (x) => 1.25 * DT * Math.max(0.45, Math.sqrt(Math.sin(x) ** 2 + 2 * Q * (1 - Math.cos(x))));

  function travelTime(x, goal) {
    let left = Math.abs(x - goal);
    let frames = 0;
    while (left > 0) {
      left -= pace(goal + left);
      frames += 1;
    }
    return frames;
  }

  function optimalCostate(one) {
    const x = one.s[0];
    const root = Math.sqrt((one.theta * Math.sin(x)) ** 2 + 2 * Q * (1 - Math.cos(x)));
    return one.theta * Math.sin(x) + one.way * root;
  }

  // Style "particles": now and then. Styles "posterior" and "steer": everyone, four times.
  function split(group) {
    if (STYLE === "target" || ENSEMBLE) return;
    if (STYLE === "posterior" || STYLE === "steer") {
      const strength = STYLE === "steer" ? 0.8 : 0.55;
      if (group.level >= 4) return;
      group.level += 1;
      const shift = 0.5 ** group.level;
      group.particles.slice().forEach((from) => {
        if (from.color === look.main && group.level > 1) return;
        for (const way of [-1, 1]) {
          const c = from.c + way * shift;
          const color = from.way ? shade(from.way, c) : mix(c * 1.5);
          if (way === 1 && from.color !== look.main) {
            from.c = c;
            from.goal = 1 + strength * c;
            from.color = color;
            continue;
          }
          const one = makeParticle(from.s, from.theta, color);
          one.c = c;
          one.way = from.way;
          one.goal = 1 + strength * c;
          group.particles.push(one);
        }
      });
      return;
    }
    // Half of the particles split; the new ones get a slightly different theta
    group.particles.slice().forEach((from) => {
      if (group.particles.length >= MAX_PARTICLES || Math.random() < 0.5) return;
      const way = Math.random() < 0.5 ? -1 : 1;
      const one = makeParticle(from.s, from.theta, from.color);
      one.goal = 1 + way * random(0.5, 1) * UNCERTAINTY;
      group.particles.push(one);
    });
  }

  function move(one, group) {
    one.theta += (one.goal - one.theta) * 0.04;
    if (one.way && STYLE === "target") {
      // Every particle moves at the pace of its own theta
      const x = one.s[0];
      one.s = [x + 1.25 * DT * (one.theta * Math.sin(x) - one.s[1]), 0];
      one.s[1] = optimalCostate(one);
    } else if (one.way) {
      const left = Math.abs(one.s[0] - group.target);
      one.s = [group.target + one.way * Math.max(0, left - pace(one.s[0])), 0];
      one.s[1] = optimalCostate(one);
    } else {
      one.s = step(one.s[0], one.s[1], one.theta, DT);
    }
  }

  // Style "swarm"
  function addTracer() {
    const s = [random(-0.52, 0.52) * (width / scale), random(-0.52, 0.52) * (height / scale)];
    tracers.push({ s: s, trail: [toScreen(...s)], age: 0, life: random(140, 420), size: random(0.6, 1.5) });
  }

  function moveTracers() {
    if (STYLE !== "swarm" && STYLE !== "steer") return;
    tracers.forEach((one) => {
      one.age += 1;
      one.s = step(one.s[0], one.s[1], 1, DT * 0.7);
      one.trail.push(toScreen(...one.s));
      if (one.trail.length > 58) one.trail.shift();
    });
    tracers = tracers.filter((one) => one.age < one.life);
    while (tracers.length < width * height * TRACERS * (STYLE === "steer" ? 0.3 : 1)) addTracer();
  }

  function drawTracers() {
    ctx.lineJoin = "round";
    // Neutral and faint next to controlled particles
    const tint = STYLE === "steer" ? look.tracers : look.colors[0] + ", ";
    const strength = STYLE === "steer" ? 0.55 : 1;
    tracers.forEach((one) => {
      const fade = Math.min(1, one.age / 30, (one.life - one.age) / 40);
      const t = one.trail;
      ctx.lineWidth = one.size;
      for (let k = 0; k < 3; k++) {
        const from = t.length - 1 - k * 19;
        const to = Math.max(0, from - 19);
        if (from <= to) break;
        ctx.strokeStyle = "rgba(" + tint + strength * fade * (0.85 - k * 0.27) + ")";
        ctx.beginPath();
        ctx.moveTo(t[from][0], t[from][1]);
        for (let i = from - 3; i > to; i -= 3) ctx.lineTo(t[i][0], t[i][1]);
        ctx.lineTo(t[to][0], t[to][1]);
        ctx.stroke();
      }
    });
  }

  // Style "target": single particles without control, away from the target
  const awayFrom = () => Math.min(3.7, (0.62 * width) / 2 / scale); // horizontal distance to keep

  function addLoose() {
    const s = [random(-0.5, 0.5) * (width / scale), random(-0.48, 0.48) * (height / scale)];
    if (Math.abs(s[0]) < awayFrom()) return;
    loose.push({ s: s, trail: [toScreen(...s)], age: 0, life: random(260, 620) });
  }

  function moveLoose() {
    if ((STYLE !== "target" && !ENSEMBLE) || width < 992) return; // no room next to the text
    loose.forEach((one) => {
      one.age += 1;
      one.s = step(one.s[0], one.s[1], 1, DT);
      one.trail.push(toScreen(...one.s));
      if (one.trail.length > 110) one.trail.shift();
      // Fade out early when the flow carries a particle towards the target
      if (Math.abs(one.s[0]) < 0.82 * awayFrom()) one.life = Math.min(one.life, one.age + 35);
    });
    loose = loose.filter((one) => one.age < one.life);
    if (tick % 30 === 0 && loose.length < Math.min(9, Math.max(5, (LOOSE * width) / 1300))) addLoose();
  }

  function drawLoose() {
    ctx.lineWidth = 1.3;
    ctx.lineJoin = "round";
    loose.forEach((one) => {
      const fade = 0.95 * Math.min(1, one.age / 40, (one.life - one.age) / 35);
      const t = one.trail;
      for (let k = 0; k < 5; k++) {
        const from = t.length - 1 - k * 22;
        const to = Math.max(0, from - 22);
        if (from <= to) break;
        ctx.strokeStyle = "rgba(" + look.colors[0] + ", " + fade * 0.8 * (1 - k / 5) + ")";
        ctx.beginPath();
        ctx.moveTo(t[from][0], t[from][1]);
        for (let i = from - 3; i > to; i -= 3) ctx.lineTo(t[i][0], t[i][1]);
        ctx.lineTo(t[to][0], t[to][1]);
        ctx.stroke();
      }
      const end = t[t.length - 1];
      ctx.fillStyle = "rgba(" + look.colors[0] + ", " + fade + ")";
      ctx.beginPath();
      ctx.arc(end[0], end[1], 2.3, 0, 2 * Math.PI);
      ctx.fill();
    });
  }

  // The target is only visible while particles arrive
  function drawPulses() {
    pulses.forEach((pulse) => {
      const at = toScreen(pulse.x, 0);
      const t = pulse.age / PULSE;
      const ring = (radius, alpha) => {
        ctx.strokeStyle = "rgba(" + look.main + ", " + alpha + ")";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(at[0], at[1], radius, 0, 2 * Math.PI);
        ctx.stroke();
      };
      for (const delay of [0, 0.18]) {
        const u = (t - delay) / (1 - delay);
        if (u > 0) ring(5 + (narrow ? 18 : 42) * Math.sqrt(u), 0.8 * (1 - u) ** 1.6);
      }
      if (STYLE === "target" || ENSEMBLE) return ring(5, 0.95 * Math.min(1, pulse.age / 6) * (1 - t) ** 0.8);
      ctx.fillStyle = "rgba(" + look.main + ", " + (1 - t) ** 1.2 + ")";
      ctx.beginPath();
      ctx.arc(at[0], at[1], 4.5, 0, 2 * Math.PI);
      ctx.fill();
    });
  }

  function advance() {
    groups.forEach((group) => {
      group.age += 1;
      if (STYLE === "steer") {
        if (group.age >= group.travel * (0.08 + 0.1 * group.level)) split(group);
      } else if (group.age % (STYLE === "posterior" ? 50 : SPLIT_EVERY) === 0) {
        split(group);
      }
      if (group.shared && group.life === Infinity) moveTogether(group);
      group.particles.forEach((one) => {
        if (!group.shared) move(one, group);
        one.trail.push(toScreen(...one.s));
        if (one.trail.length > TRAIL) one.trail.shift();
      });
    });
    moveTracers();
    moveLoose();
    groups = groups.filter((group) => group.age < group.life);
    if (CONTROL) {
      pulses.forEach((pulse) => (pulse.age += 1));
      pulses = pulses.filter((pulse) => pulse.age < PULSE);
    }
    if (STYLE === "target" || ENSEMBLE) {
      groups.forEach((group) => {
        // The first particle that touches the target makes it appear
        if (group.arrived || (ENSEMBLE ? group.time < 0.8 * HORIZON : !group.particles.some((one) => Math.abs(one.s[0] - group.target) < 0.05))) return;
        group.arrived = true;
        pulses.push({ x: group.target, age: 0 });
      });
      if (tick % 130 === 0 && groups.length < 4) addNextTargetGroup();
    } else if (STYLE === "steer") {
      groups.forEach((group) => {
        if (group.age === group.travel) {
          group.life = group.age + TRAIL;
          if (!pulses.some((pulse) => pulse.x === group.target && pulse.age < 5)) pulses.push({ x: group.target, age: 0 });
        }
      });
      // The next wave starts shortly after the last one has arrived
      pause = groups.some((group) => group.age < group.travel) ? 0 : pause + 1;
      if (!groups.length || pause > 45) addWave();
    } else if (tick % 40 === 0 && groups.length < GROUPS) {
      addRandomGroup();
    }
    tick += 1;
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawTracers();
    drawLoose();
    ctx.lineWidth = STYLE === "steer" ? 1.6 : 1.4;
    ctx.lineJoin = "round";
    groups.forEach((group) => {
      const fade = Math.max(0, Math.min(1, group.age / 30, (group.life - group.age) / 60));
      const arrived = STYLE === "steer" && group.age >= group.travel;
      group.particles.forEach((one) => {
        const t = one.trail;
        const end = t[t.length - 1];
        const parts = STYLE === "target" || ENSEMBLE ? 9 : 14;
        const skip = 4; // the points lie close together, one in four is enough
        // The trail fades out towards its tail
        for (let k = 0; k < parts; k++) {
          const from = t.length - 1 - Math.round((k * TRAIL) / parts);
          const to = Math.max(0, t.length - 1 - Math.round(((k + 1) * TRAIL) / parts));
          if (from <= to) break;
          ctx.strokeStyle = "rgba(" + one.color + "," + fade * 0.85 * (1 - k / parts) + ")";
          ctx.beginPath();
          ctx.moveTo(t[from][0], t[from][1]);
          for (let i = from - skip; i > to; i -= skip) ctx.lineTo(t[i][0], t[i][1]);
          ctx.lineTo(t[to][0], t[to][1]);
          ctx.stroke();
        }
        if (arrived) return;
        ctx.fillStyle = "rgba(" + one.color + "," + fade + ")";
        ctx.beginPath();
        ctx.arc(end[0], end[1], 2.2, 0, 2 * Math.PI);
        ctx.fill();
      });
      if (group.start && width >= 992) {
        // Small open circles where the trajectories start
        const shown = fade * Math.max(0, 1 - Math.max(0, group.age - 150) / 100);
        ctx.strokeStyle = "rgba(" + look.main + ", " + shown * 0.7 + ")";
        ctx.lineWidth = 1;
        group.start.forEach((at) => {
          ctx.beginPath();
          ctx.arc(at[0], at[1], 2.6, 0, 2 * Math.PI);
          ctx.stroke();
        });
        ctx.lineWidth = STYLE === "steer" ? 1.6 : 1.4;
      }
    });
    drawPulses();
  }

  // The same speed on every screen: 60 steps per second, also at 120 or 144 Hz
  const STEP = 1000 / 60;

  function loop(now) {
    frame = requestAnimationFrame(loop);
    if (before === null) before = now - STEP;
    const passed = now - before;
    before = now;
    owed += Math.min(passed, 50); // no jump after a short hiccup
    checkSpeed(passed);
    const steps = Math.floor(owed / STEP + 0.05);
    if (steps < (slow > 1 ? 2 : 1)) return;
    owed = Math.max(0, owed - steps * STEP);
    for (let i = 0; i < steps; i++) advance();
    draw();
  }

  // Use a simpler setting when the computer cannot keep up
  function checkSpeed(passed) {
    if (slow > 1 || passed > 250) return;
    seen += 1;
    if (passed > 24) late += 1;
    if (seen < 90) return;
    if (late > 30) {
      slow += 1;
      setResolution();
    }
    seen = 0;
    late = 0;
  }

  function update() {
    const run = visible && !document.hidden && !still.matches;
    if (run && frame === null) frame = requestAnimationFrame(loop);
    if (!run && frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
      before = null;
    }
  }

  // Extra pixels keep thin lines smooth, but large screens need a limit
  function setResolution() {
    const screen = window.devicePixelRatio || 1;
    const wanted = screen < 1.5 ? screen * 1.5 : Math.min(screen, 2);
    ratio = slow > 0 ? 1 : Math.max(1, Math.min(wanted, Math.sqrt(2600000 / (width * height))));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    if (!box.width || (box.width === width && box.height === height)) return;
    width = box.width;
    height = box.height;
    scale = Math.max(80, height / (ENSEMBLE ? 7.4 : CONTROL ? 6.3 : 4.6));
    centerX = width / 2;
    centerY = height / 2;
    // On phones the strip is low and narrow: fit the whole figure in it
    narrow = CONTROL && width < 768;
    tall = 1;
    if (narrow) {
      scale = width / 10.2;
      tall = height / 9 / scale;
    }
    setResolution();
    drawField();
    groups = [];
    tracers = [];
    loose = [];
    pulses = [];
    pause = 0;
    tick = 0;
    for (let i = 0; i < 260; i++) advance(); // start with trails already drawn
    // Without animation, stop at a moment when the target is visible
    for (let i = 0; still.matches && CONTROL && i < 900 && !pulses.some((pulse) => pulse.age === 14); i++) advance();
    draw();
  }

  resize();
  update();

  // Day or night: start again in the other colors
  new MutationObserver(() => {
    if (look === now()) return;
    look = now();
    width = 0;
    resize();
  }).observe(page, { attributeFilter: ["data-theme"] });

  window.addEventListener("resize", resize);
  // The banner grows when the photo has loaded
  if ("ResizeObserver" in window) new ResizeObserver(resize).observe(canvas);
  document.addEventListener("visibilitychange", update);
  if (still.addEventListener) still.addEventListener("change", update);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      update();
    }).observe(canvas);
  }

  // Moving the mouse (or tapping) starts new particles from that point
  let last = 0;
  function start(event) {
    const now = Date.now();
    if (still.matches || (STYLE === "steer" && event.type === "pointermove")) return; // tap or click only
    if (event.type === "pointermove" && now - last < (ENSEMBLE ? 1800 : 450)) return;
    last = now;
    const box = canvas.getBoundingClientRect();
    const s = toState(event.clientX - box.left, event.clientY - box.top);
    addGroup(s[0], s[1], look.main);
  }
  canvas.parentElement.addEventListener("pointermove", start);
  canvas.parentElement.addEventListener("pointerdown", start);
})();
