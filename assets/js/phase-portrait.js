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
// The "banner" line in _pages/about.md picks one of five styles:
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
  const TRAIL = ["target", "steer"].includes(canvas.dataset.style) ? 290 : 170; // length of the trails
  const DT = 0.012; // speed
  const COLORS = ["217, 168, 255", "217, 168, 255", "143, 227, 166"]; // purple, purple, green
  const Q = 1.6; // state cost

  const STYLE = canvas.dataset.style || "particles";
  const CONTROL = STYLE === "target" || STYLE === "steer"; // particles go to a target
  const WHITE = "255, 255, 255";
  const LOW = [190, 134, 255]; // purple: lower theta
  const HIGH = [104, 236, 140]; // green: higher theta
  const LOOSE = 7; // style "target": uncontrolled particles, on a wide screen
  const PULSE = STYLE === "target" ? 85 : 120; // frames that the target stays visible
  const TRACERS = 0.00105; // swarm: tiny particles per pixel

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
  let centerX = 0; // position of the target
  let centerY = 0;
  let narrow = false; // phones: text and photo below each other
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
  const flow = (x, p, theta) => [theta * Math.sin(x) - p, -theta * p * Math.cos(x) - Q * Math.sin(x)];
  const toScreen = (x, p) => [centerX + x * scale, centerY - p * scale];
  const toState = (sx, sy) => [(sx - centerX) / scale, (centerY - sy) / scale];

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
    g.strokeStyle = STYLE === "swarm" ? "rgba(217, 168, 255, 0.07)" : narrow ? "rgba(217, 168, 255, 0.15)" : "rgba(217, 168, 255, 0.2)";
    g.lineWidth = 1;
    g.lineJoin = "round";
    const reachX = Math.max(centerX, width - centerX) / scale + 1;
    const reachP = Math.max(centerY, height - centerY) / scale + 1;
    for (let x = -Math.ceil(reachX / Math.PI) * Math.PI; x <= reachX; x += Math.PI / 2) {
      for (let p = -reachP; p <= reachP; p += 0.42) {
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

  const mix = (c) => LOW.map((v, i) => Math.round(v + (HIGH[i] - v) * Math.max(0, Math.min(1, c * 0.6 + 0.5)))).join(", ");

  function makeParticle(s, theta, color) {
    return { s: s, theta: theta, goal: theta, c: 0, trail: [toScreen(...s)], color: color };
  }

  function addGroup(x, p, color) {
    if (CONTROL) return addTargetGroup(x);
    const particles = [];
    const count = STYLE === "posterior" ? 1 : PARTICLES;
    const around = STYLE === "posterior" ? 0 : 0.13;
    for (let i = 0; i < count; i++) {
      const s = [x + random(-around, around), p + random(-around, around)];
      particles.push(makeParticle(s, 1, STYLE === "posterior" ? WHITE : color));
    }
    groups.push({ particles: particles, age: 0, level: 0, life: random(420, 660) });
    if (groups.length > GROUPS + 3) groups.shift();
  }

  function addRandomGroup() {
    const x = random(-0.5, 0.5) * (width / scale);
    const p = random(-0.4, 0.4) * (height / scale);
    addGroup(x, p, COLORS[Math.floor(Math.random() * COLORS.length)]);
  }

  // Style "target": groups start from the left and from the right in turn,
  // always towards the target in the middle
  function addNextTargetGroup() {
    side = -side;
    if (narrow) return addTargetGroup(side * random(1.45, 1.8));
    addTargetGroup(side * random(0.76, 0.97) * Math.min(5.2, width / 2 / scale));
  }

  // Style "steer": both sides start together, equally far away
  function addWave() {
    const x = narrow ? random(1.45, 1.8) : random(0.82, 0.97) * Math.min(5.2, width / 2 / scale);
    addTargetGroup(-x);
    addTargetGroup(x);
  }

  // Shades of purple below the target and of green above it, as in the CDC paper
  function shade(way, c) {
    const base = way < 0 ? LOW : HIGH;
    const light = Math.max(-1, Math.min(1, c));
    return base.map((v) => Math.round(light > 0 ? v + (255 - v) * 0.42 * light : v * (1 + 0.22 * light))).join(", ");
  }

  function addTargetGroup(x) {
    if (Math.abs(x) > 5.4) return; // too far away from the target in the middle
    const goal = 0;
    const way = x >= goal ? 1 : -1;
    const particles = [];
    const count = STYLE === "steer" ? 1 : 10;
    for (let i = 0; i < count; i++) {
      const nominal = i === count - 1; // drawn last, on top
      const c = nominal ? 0 : random(-1, 1);
      const one = makeParticle([x, 0], 1 + 0.675 * c, nominal ? WHITE : shade(way, 0));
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
    if (STYLE === "target") return;
    if (STYLE === "posterior" || STYLE === "steer") {
      const strength = STYLE === "steer" ? 0.8 : 0.55;
      if (group.level >= 4) return;
      group.level += 1;
      const shift = 0.5 ** group.level;
      group.particles.slice().forEach((from) => {
        if (from.color === WHITE && group.level > 1) return;
        for (const way of [-1, 1]) {
          const c = from.c + way * shift;
          const color = from.way ? shade(from.way, c) : mix(c * 1.5);
          if (way === 1 && from.color !== WHITE) {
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
    const tint = STYLE === "steer" ? "206, 200, 214, " : "217, 168, 255, ";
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
    if (STYLE !== "target" || width < 992) return; // no room next to the text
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
        ctx.strokeStyle = "rgba(" + COLORS[0] + ", " + fade * 0.8 * (1 - k / 5) + ")";
        ctx.beginPath();
        ctx.moveTo(t[from][0], t[from][1]);
        for (let i = from - 3; i > to; i -= 3) ctx.lineTo(t[i][0], t[i][1]);
        ctx.lineTo(t[to][0], t[to][1]);
        ctx.stroke();
      }
      const end = t[t.length - 1];
      ctx.fillStyle = "rgba(" + COLORS[0] + ", " + fade + ")";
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
        ctx.strokeStyle = "rgba(255, 255, 255, " + alpha + ")";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(at[0], at[1], radius, 0, 2 * Math.PI);
        ctx.stroke();
      };
      for (const delay of [0, 0.18]) {
        const u = (t - delay) / (1 - delay);
        if (u > 0) ring(5 + (narrow ? 22 : 42) * Math.sqrt(u), 0.8 * (1 - u) ** 1.6);
      }
      if (STYLE === "target") return ring(5, 0.95 * Math.min(1, pulse.age / 6) * (1 - t) ** 0.8);
      ctx.fillStyle = "rgba(255, 255, 255, " + (1 - t) ** 1.2 + ")";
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
      group.particles.forEach((one) => {
        move(one, group);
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
    if (STYLE === "target") {
      groups.forEach((group) => {
        // The first particle that touches the target makes it appear
        if (group.arrived || !group.particles.some((one) => Math.abs(one.s[0] - group.target) < 0.05)) return;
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
        const parts = STYLE === "target" ? 9 : 14;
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
        ctx.strokeStyle = "rgba(255, 255, 255, " + shown * 0.7 + ")";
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
    owed += Math.min(passed, 100);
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
    scale = Math.max(80, height / (CONTROL ? 6.3 : 4.6));
    centerX = width / 2;
    centerY = height / 2;
    // On phones the target moves to the empty space next to the photo, away from the text
    const photo = canvas.parentElement.querySelector(".hero-photo");
    narrow = CONTROL && width < 768 && photo !== null;
    if (narrow) {
      const at = photo.getBoundingClientRect();
      const free = box.right - at.right;
      centerX = width - free / 2;
      centerY = at.top - box.top + at.height * 0.52;
      scale = Math.max(46, Math.min(scale, free / 2.1));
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
    if (event.type === "pointermove" && now - last < 450) return;
    last = now;
    const box = canvas.getBoundingClientRect();
    const s = toState(event.clientX - box.left, event.clientY - box.top);
    addGroup(s[0], s[1], "255, 255, 255");
  }
  canvas.parentElement.addEventListener("pointermove", start);
  canvas.parentElement.addEventListener("pointerdown", start);
})();
