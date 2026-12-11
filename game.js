// Başlangıç ayarları. D hedef uzaklığı (m), angles derece ve speeds m/s.
const $ = (s) => document.querySelector(s),
  el = (id) => $("#" + id),
  pi = Math.PI,
  D = 21.6,
  A = (Math.atan(0.75) * 180) / pi,
  angles = [20, 25, 30, 35, A, 38, 40, 45, 50, 90 - A, 55, 60, 65, 70],
  speeds = [10, 11, 12, 13, 14, 15, 16, 17, 18];
let ai = 7,
  si = 5,
  t = 0,
  shot = null,
  running = false,
  seen = 0,
  rate = 1,
  tail = 0,
  finish = false,
  review = false,
  prev = null,
  logs = [],
  audio,
  sound = true,
  backswing = 0,
  stars = [false, false, false],
  help = 0;
const flags = {
  Ruler: true,
  Grid: false,
  Vectors: true,
  Trail: true,
  Previous: false,
  Graph: true,
};
const paths = [
  "M3 16L16 3l5 5L8 21z M13 6l3 3M9 10l3 3M5 14l3 3",
  "M8 2v20M16 2v20M2 8h20M2 16h20",
  "M3 21L21 3M10 3h11v11",
  "M2 19Q12 -8 22 19",
  "M3 12a9 9 0 1 0 3-7L3 8M3 2v6h6",
  "M3 3v18h18M6 16l6-8 4 4 6-9",
];
Object.keys(flags).forEach((k, i) => {
  let b = document.createElement("button");
  b.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    (i === 3 ? 'stroke-dasharray="2 2"' : "") +
    '><path d="' +
    paths[i] +
    '"/></svg>' +
    k;
  b.className = flags[k] ? "on" : "";
  b.onclick = () => {
    flags[k] = b.classList.toggle("on");
    el("chart").hidden = !flags.Graph;
    $("main").classList.toggle("nograph", !flags.Graph);
    draw();
  };
  $("nav").append(b);
});
$("nav").insertAdjacentHTML(
  "beforeend",
  '<i></i><strong>g = 10 m/s²</strong><span class="optional"> &nbsp; · &nbsp; No wind</span>',
);

// Uçuş süresi, menzil ve ilk temas hesabı. Değerler SI birimlerinde.
function model(a, v) {
  let vx = v * Math.cos((a * pi) / 180),
    vy = v * Math.sin((a * pi) / 180),
    T = vy / 5,
    x = vx * T,
    d = x - D;
  let type =
    Math.abs(d) <= 0.075
      ? "cup"
      : Math.abs(d) <= 0.48
        ? "rim"
        : x < D - 2.1
          ? "gap"
          : "grass";
  if (type === "gap") {
    T = (vy + Math.sqrt(vy * vy + 70)) / 10;
    if ((D - 2.1) / vx < T) {
      T = (D - 2.1) / vx;
      type = "rock";
    }
  }
  return { a, v, vx, vy, T, x, d, type };
}
function current() {
  return model(angles[ai], speeds[si]);
}
function y(s, u) {
  return u * (s.vy - 5 * u);
}
function tone(f, end, len, vol, wave = "sine", delay = 0) {
  if (!sound || !audio) return;
  let o = audio.createOscillator(),
    g = audio.createGain(),
    n = audio.currentTime + delay;
  o.type = wave;
  o.frequency.setValueAtTime(f, n);
  o.frequency.exponentialRampToValueAtTime(end, n + len);
  g.gain.setValueAtTime(0.0001, n);
  g.gain.exponentialRampToValueAtTime(vol, n + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, n + len);
  o.connect(g).connect(audio.destination);
  o.start(n);
  o.stop(n + len);
}
function unlock() {
  if (sound && window.AudioContext) {
    audio ??= new AudioContext();
    audio.resume();
  }
}
el("sound").onclick = () => {
  sound = !sound;
  el("sound").textContent = sound ? "Sound on" : "Muted";
  if (!sound) audio?.suspend();
  else unlock();
};

// Temas sesleri.
function impact(type) {
  if (type === "cup") {
    tone(1400, 750, 0.065, 0.12);
    tone(310, 115, 0.18, 0.32);
    tone(170, 58, 0.25, 0.45, "sine", 0.095);
    tone(710, 410, 0.1, 0.12, "triangle", 0.095);
    tone(290, 150, 0.12, 0.12, "sine", 0.235);
  } else if (type === "rim") {
    tone(1740, 1510, 0.26, 0.13);
    tone(660, 560, 0.2, 0.16);
  } else if (type !== "gap") {
    tone(200, 45, 0.21, 0.36, "triangle");
    tone(94, 60, 0.15, 0.25);
  }
}
let c, W, H, S, X, Y, R;
function ctx(id) {
  let e = el(id),
    w = e.clientWidth,
    h = e.clientHeight,
    d = Math.min(devicePixelRatio, 2);
  if (e.width !== Math.round(w * d) || e.height !== Math.round(h * d)) {
    e.width = Math.round(w * d);
    e.height = Math.round(h * d);
  }
  let g = e.getContext("2d");
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, w, h);
  return [g, w, h];
}
function line(x, z, u, v, col, l = 2) {
  c.strokeStyle = col;
  c.lineWidth = l;
  c.beginPath();
  c.moveTo(x, z);
  c.lineTo(u, v);
  c.stroke();
}
function oval(x, z, r, h, col) {
  c.fillStyle = col;
  c.beginPath();
  c.ellipse(x, z, r, h, 0, 0, 2 * pi);
  c.fill();
}
function label(str, x, z, col = "white") {
  c.font = "bold 14px Nunito, Arial";
  c.textAlign = "center";
  c.lineWidth = 3;
  c.strokeStyle = "#112c47aa";
  c.strokeText(str, x, z);
  c.fillStyle = col;
  c.fillText(str, x, z);
}
function cliff(p, dir) {
  c.save();
  c.translate(p, Y + R);
  c.scale(dir, 1);
  let seed = 42,
    random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  c.fillStyle = "#26364a";
  c.fillRect(0, 2, W, H);
  for (let j = 0; j < H * 0.35; j += 24)
    for (let i = random() * 12; i < W * 0.55;) {
      let w = 30 + random() * 76;
      c.fillStyle = ["#41536a", "#657386", "#526179", "#37465c"][
        Math.floor(random() * 4)
      ];
      c.beginPath();
      c.moveTo(i, j);
      c.lineTo(i + w, j);
      c.lineTo(i + w - 9, j + 19);
      c.lineTo(i - 4, j + 24);
      c.fill();
      line(i, j, i + w - 5, j, "#8d97a5", 2);
      i += w + 2;
    }
  for (let i = 0; i < W * 0.53; i += 3) {
    line(i, 2, i, 7 + random() * 14, "#47682d", 5);
    line(i, -1, i, 3 + random() * 7, "#85ad2a", 4);
    line(i, 2, i + random() * 5, -random() * 6, "#dbed56", 2);
    if (random() < 0.03 && i > S * 2.9) {
      line(i, 0, i - 4, -12, "#4c8b22");
      oval(i - 4, -12, 4, 3, "white");
      oval(i - 4, -12, 1.5, 1.5, "orange");
    }
  }
  c.restore();
}
function golfer() {
  c.save();
  c.translate(X - 1.25 * S, Y + R);
  let q = S / 43;
  c.scale(q, q);
  c.lineCap = "round";
  let ink = "#183250",
    orange = "#ff872f";
  function limb(a, b, d, e, l) {
    line(a, b, d, e, ink, l + 4);
    line(a, b, d, e, "#c0cedb", l);
    line(a, b - 2, d, e - 2, "white", l * 0.67);
  }
  oval(0, 0, 31, 4, "#20302666");
  limb(-7, -36, -15, -7, 13);
  limb(7, -36, 14, -7, 13);
  for (let i of [-1, 1]) {
    limb(i * 15, -6, i * 15 + 6, -6, 9);
    line(i * 14 - 5, -14, i * 14 + 5, -14, orange, 4);
  }
  limb(-15, -53, -17, -35, 11);
  line(-19, -52, -21, -38, orange, 5);
  limb(2, -54, 0, -33, 24);
  line(-11, -32, 11, -32, ink, 5);
  oval(6, -71, 21, 21, ink);
  oval(6, -71, 19, 19, "white");
  oval(11, -71, 16, 14, orange);
  oval(12, -71, 15, 12, ink);
  oval(13, -75, 12, 6, "#265a84");
  oval(17, -78, 5, 2, "#b8faff");
  oval(-10, -69, 5, 6, "#93abba");
  let a =
    backswing > 0
      ? 1.1 + 2.4 * Math.sin((pi * backswing) / 0.38)
      : shot
        ? 1.1 - 2.4 * Math.min(1, t * 6)
        : 1.1;
  limb(-4, -52, 9, -41, 9);
  limb(9, -41, 21, -40, 8);
  let u = 21 + 38 * Math.cos(a),
    v = -40 + 38 * Math.sin(a);
  line(21, -40, u, v, ink, 4);
  line(21, -40, u, v, "#d7e1e5", 1.6);
  line(u, v, u + 7, v - 3, ink, 6);
  line(u, v - 1, u + 7, v - 4, "#bacbd8", 3);
  oval(21, -40, 5, 5, orange);
  c.restore();
}
function ball(x, z) {
  let g = c.createRadialGradient(x - R * 0.36, z - R * 0.5, 1, x, z, R);
  g.addColorStop(0, "white");
  g.addColorStop(0.6, "#f9fbff");
  g.addColorStop(1, "#889fb7");
  oval(x, z, R + 1, R + 1, "#223b55");
  oval(x, z, R, R, g);
  for (let i = 0; i < 7; i++)
    oval(
      x + Math.cos(i) * R * 0.65,
      z + Math.sin(i) * R * 0.65,
      1,
      1,
      "#56789a44",
    );
}
// Double outline keeps the arrows readable over snow, sky and rock.

// Okların kontürü ve etiketleri. Renkler scene içindeki arrow çağrılarında.
function arrow(x, z, u, v, name, col) {
  const length = Math.hypot(u, v),
    tip = Math.min(11, length * 0.55),
    half = tip * 0.65,
    shaft = Math.min(2.4, half * 0.48);
  const ink = "#101d3b";
  c.save();
  if (length > 0) {
    c.save();
    c.translate(x, z);
    c.rotate(Math.atan2(v, u));
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(0, -shaft);
    c.lineTo(length - tip, -shaft);
    c.lineTo(length - tip, -half);
    c.lineTo(length, 0);
    c.lineTo(length - tip, half);
    c.lineTo(length - tip, shaft);
    c.lineTo(0, shaft);
    c.closePath();
    c.lineWidth = Math.min(5, length * 0.45);
    c.strokeStyle = "white";
    c.stroke();
    c.lineWidth = Math.min(3.2, length * 0.3);
    c.strokeStyle = ink;
    c.stroke();
    c.fillStyle = col;
    c.fill();
    c.restore();
  }
  const gravity = name === "g",
    horizontal = name === "vₓ";
  const dx = gravity ? -16 : horizontal ? 19 : -3;
  const dy = gravity ? 8 : horizontal ? 0 : v > 0 ? 19 : -20;
  c.font = "bold 18px Nunito, Arial";
  c.textAlign = "center";
  c.textBaseline = "middle";
  const w = c.measureText(name).width + 14;
  let cx = x + u + dx,
    cy = z + v + dy;
  if (!gravity && !horizontal && cy < 15) {
    cx = x - 25;
    cy = z + v;
  }
  cx = Math.max(w / 2 + 2, Math.min(W - w / 2 - 2, cx));
  cy = Math.max(15, Math.min(H - 15, cy));
  c.beginPath();
  c.roundRect(cx - w / 2, cy - 12, w, 24, 8);
  c.fillStyle = ink;
  c.fill();
  c.lineWidth = 1.4;
  c.strokeStyle = "white";
  c.stroke();
  c.fillStyle = col;
  c.fillText(name, cx, cy + 1);
  c.restore();
}
function vertical(s, u) {
  const val = s.vy - 10 * u;
  return Math.abs(val) < 1e-10 ? 0 : val;
}
function stopTime(s) {
  const mode = el("stopAt").value;
  return mode === "apex"
    ? s.vy / 10
    : mode === "custom"
      ? +el("sec").value || Infinity
      : Infinity;
}
function advance(s, now, dt) {
  const stop = stopTime(s),
    next = Math.min(s.T, now + dt);
  return stop > now && stop <= next && stop < s.T
    ? { time: stop, pause: true }
    : { time: next, pause: false };
}
// Fit the entire set of permitted launches once for a given viewport.
const coursePeak =
  (Math.max(...speeds) * Math.sin((Math.max(...angles) * pi) / 180)) ** 2 / 20;
function courseFrame(w, h) {
  const Y = h * 0.8,
    S = Math.min(w / 29.5, (Y - 25) / coursePeak);
  return { X: (w - D * S) / 2, Y, S, R: Math.max(5, S * 0.235) };
}
let terrain, key;
// Saha, golfçü, top ve vektörlerin çizimi.
function scene(s) {
  [c, W, H] = ctx("sky");
  ({ X, Y, S, R } = courseFrame(W, H));
  let p = X + D * S,
    h = Y + R,
    r = R + 0.075 * S,
    hit = shot && t >= s.T,
    win = hit && s.type === "cup";
  let hash = [W, H, S, R].join();
  if (hash !== key) {
    key = hash;
    terrain = document.createElement("canvas");
    terrain.width = c.canvas.width;
    terrain.height = c.canvas.height;
    let main = c;
    c = terrain.getContext("2d");
    c.setTransform(main.getTransform());
    cliff(X + 0.9 * S, -1);
    cliff(p - 2.1 * S, 1);
    c = main;
  }
  c.drawImage(terrain, 0, 0, W, H);
  if (flags.Grid) {
    for (let i = 0; i <= 20; i += 2) {
      let x = X + i * S;
      line(x, 0, x, Y, "#ffffff70", 1);
      label(i, x, Y + 32);
    }
    for (let i = 0; i * S < Y; i += 2) {
      line(0, Y - i * S, W, Y - i * S, "#ffffff70", 1);
      label(i + " m", 24, Y - i * S);
    }
  }
  if (flags.Ruler) {
    let z = h + H * 0.1;
    line(X, z, p, z, "white", 1.5);
    for (let x of [X, p]) line(x, z - 5, x, z + 5, "white");
    oval(W / 2, z, 43, 14, "#173d58df");
    label(D + " m", W / 2, z + 5);
  }
  golfer();
  let fx = p + r + 6,
    fy = h - 2.25 * S;
  line(fx, h, fx, fy, "#263646", 4);
  line(fx - 1, h, fx - 1, fy, "white", 1.5);
  oval(fx, fy, 3, 3, "#fac547");
  c.fillStyle = "#ff4525";
  c.beginPath();
  c.moveTo(fx, fy + 1);
  c.quadraticCurveTo(
    fx + S * 0.35,
    fy - 1,
    fx + S,
    fy + S * 0.28 + (win ? Math.sin(tail * 37) * 5 * Math.exp(-tail * 4) : 0),
  );
  c.lineTo(fx, fy + S * 0.6);
  c.fill();
  oval(p, h, r + 6, 7, "#405069");
  oval(p, h - 1, r + 5, 6, "#edf5ff");
  oval(p, h - 1, r, 5, "#0a1724");
  function trace(b, end, col) {
    for (let u = 0; u < end; u += 0.045)
      oval(X + b.vx * u * S, Y - y(b, u) * S, 2.2, 2.2, col);
  }
  if (flags.Previous && prev) trace(prev, prev.T, "#ffcd4b");
  if (flags.Trail && shot) trace(s, t, "#ffffffee");
  let x = X + s.vx * t * S,
    z = Y - y(s, t) * S;
  if (win) {
    c.save();
    c.beginPath();
    c.rect(0, 0, W, h + 2);
    c.clip();
    let k = Math.min(1, tail / 0.1);
    ball(
      x + (p - x) * k,
      z +
        R *
          (k * 2.2 -
            (tail > 0.1 && tail < 0.24
              ? 0.76 * Math.sin(((tail - 0.1) * pi) / 0.14)
              : 0)),
    );
    c.restore();
    if (tail < 0.55)
      for (let i = 0; i < 10; i++) {
        let a = (pi * i) / 9;
        oval(
          p + Math.cos(a) * tail * 90,
          h - 5 - Math.sin(a) * tail * 185 + tail * tail * 190,
          2,
          2,
          "#ffe070",
        );
      }
  } else if (!hit || s.type !== "gap") {
    ball(x, z);
    if (hit && tail < 0.32)
      for (let i = 0; i < 9; i++)
        oval(
          x + tail * (i - 4) * 25,
          z + R - tail * (95 + (i % 3) * 40) + tail * tail * 470,
          2,
          2,
          s.type === "rim" ? "#fee196" : "#a0bb38",
        );
  }
  if (flags.Vectors && !hit) {
    const vy = vertical(s, t),
      scale = Math.min(5, H / 68);
    arrow(x, z, s.vx * scale, 0, "vₓ", "#47ffc9");
    arrow(x, z, 0, -vy * scale, vy === 0 ? "vᵧ = 0" : "vᵧ", "#ecaaff");
    arrow(x - R - 16, z, 0, 40, "g", "#ffac45");
  }
}

// Grafikler.
function graph(s) {
  if (!flags.Graph) return;
  let [g, w, h] = ctx("plot"),
    k = el("kind").selectedIndex,
    dx = k === 4 ? s.vx : 1,
    f = (u) => [y(s, u), s.vx * u, vertical(s, u), s.vx, y(s, u)][k],
    max = Math.max(2, Math.ceil(t * dx)),
    lo = k === 2 ? -20 : Math.min(0, Math.floor(f(t))),
    hi = [
      Math.max(6, Math.ceil(s.vy ** 2 / 20)),
      Math.max(20, Math.ceil(f(t))),
      20,
      20,
      Math.max(6, Math.ceil(s.vy ** 2 / 20)),
    ][k],
    X0 = (u) => 38 + ((w - 58) * dx * u) / max,
    Y0 = (v) => 24 + ((h - 50) * (hi - v)) / (hi - lo);
  g.lineWidth = 1;
  g.textAlign = "left";
  g.font = "bold 12px Nunito, Arial";
  g.fillStyle = "#415878";
  g.fillText(["y (m)", "x (m)", "vᵧ (m/s)", "vₓ (m/s)", "y (m)"][k], 4, 13);
  g.fillText(k === 4 ? "x (m)" : "t (s)", w - 36, 13);
  for (let i = 0; i <= 4; i++) {
    let x = X0((max * i) / 4 / dx),
      z = Y0(lo + (i * (hi - lo)) / 4);
    g.strokeStyle = "#d4dee9";
    g.beginPath();
    g.moveTo(x, 24);
    g.lineTo(x, h - 26);
    g.moveTo(38, z);
    g.lineTo(w - 20, z);
    g.stroke();
    g.textAlign = "center";
    g.fillText(+((max * i) / 4).toFixed(2), x, h - 7);
    g.textAlign = "right";
    g.fillText(+(lo + (i * (hi - lo)) / 4).toFixed(2), 32, z + 4);
  }
  g.strokeStyle = "#008c83";
  g.lineWidth = 3;
  g.beginPath();
  for (let i = 0; i <= 120; i++) {
    let u = (t * i) / 120;
    g.lineTo(X0(u), Y0(f(u)));
  }
  g.stroke();
  g.beginPath();
  g.arc(X0(t), Y0(f(t)), 5, 0, 2 * pi);
  g.fillStyle = "#008c83";
  g.fill();
}
function badge(won) {
  return (
    '<svg aria-hidden="true" class="badge ' +
    (won ? "won" : "") +
    '" viewBox="0 0 32 32"><path d="M16 3L20.3 11.3 29.5 12.7 22.8 19.2 24.4 28.6 16 24.1 7.6 28.6 9.2 19.2 2.5 12.7 11.7 11.3Z" stroke-linejoin="round" stroke-width="3.2" stroke="' +
    (won ? "#ed8814" : "#90a9dc") +
    '" fill="' +
    (won ? "#ffd536" : "#526eaa") +
    '"/><path d="M16 4L20 12 28 13 16 17 8 27 10 19 4 13 12 12Z" fill="' +
    (won ? "#fff282" : "#7391c6") +
    '"/><path d="M6 14L13 13 16 7" stroke="' +
    (won ? "white" : "#c6dafa") +
    '" stroke-width="2" stroke-linecap="round" fill="none"/></svg>'
  );
}
function showStars() {
  let box = el("stars"),
    key = stars.join();
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.innerHTML = stars.map(badge).join("");
  el("goals").setAttribute(
    "aria-label",
    "Objectives, " + stars.filter(Boolean).length + " of 3 stars",
  );
}
function draw() {
  let s = shot || current();
  scene(s);
  graph(s);
  el("angle").textContent = +s.a.toFixed(2) + "°";
  el("speed").textContent = s.v + " m/s";
  el("components").textContent =
    "v₀ₓ = " + +s.vx.toFixed(2) + "   ·   v₀ᵧ = " + +s.vy.toFixed(2) + " m/s";
  el("metrics").innerHTML =
    "<span>vₓ = " +
    s.vx.toFixed(2) +
    " m/s</span><span>vᵧ = " +
    Number(vertical(s, t).toFixed(2)).toFixed(2) +
    " m/s</span>";
  const atApex = !!shot && vertical(s, t) === 0;
  el("note").textContent =
    atApex && !running
      ? "At apex"
      : finish && el("stopAt").value === "custom" && stopTime(s) >= s.T
        ? "After flight"
        : "";
  el("clock").textContent = "t = " + t.toFixed(2) + " s";
  el("time").max = seen || 1;
  el("time").value = t;
  el("time").disabled = !seen;
  el("play").textContent = running ? "Pause" : "Play";
  el("play").disabled = !shot || finish || backswing > 0;
  el("replay").disabled = !shot || backswing > 0;
  el("swing").disabled = !!shot && !finish;
  document
    .querySelectorAll(".group button")
    .forEach(
      (b, i) =>
        (b.disabled =
          (!!shot && !finish) ||
          [
            ai === 0,
            ai === angles.length - 1,
            si === 0,
            si === speeds.length - 1,
          ][i]),
    );
  showStars();
}
function clear() {
  if (shot && shot.recorded) prev = shot;
  shot = null;
  running = finish = review = false;
  seen = t = tail = backswing = 0;
  el("msg").textContent = "";
  draw();
}
document.querySelectorAll(".group button").forEach((b, i) => {
  b.onclick = () => {
    clear();
    if (i < 2) ai += i ? 1 : -1;
    else si += i === 3 ? 1 : -1;
    draw();
  };
});
function start(rep) {
  unlock();
  if (!rep) {
    clear();
    shot = current();
    backswing = 0.38;
    shot.recorded = false;
  } else {
    t = tail = backswing = 0;
    finish = false;
    el("msg").textContent = "";
    tone(850, 120, 0.13, 0.22, "triangle");
  }
  running = true;
  last = performance.now();
  draw();
}
el("swing").onclick = () => start(false);
el("replay").onclick = () => start(true);
el("reset").onclick = clear;
el("play").onclick = () => {
  running = !running;
  draw();
};
el("rate").onchange = (e) => (rate = +e.target.value);
el("time").oninput = (e) => {
  running = finish = false;
  t = Math.min(+e.target.value, shot.T);
  tail = 0;
  el("msg").textContent = "";
  draw();
};
function setStop() {
  const mode = el("stopAt").value;
  el("moment").hidden = mode !== "custom";
  el("stopAt").classList.toggle("active", mode !== "off");
  const sec = el("sec");
  sec.value = Math.min(4, Math.max(0.01, Number(sec.value) || 0.5)).toFixed(2);
  if (shot && !backswing) {
    const target = stopTime(shot);
    if (target <= seen && target < shot.T) {
      running = finish = false;
      t = target;
      tail = 0;
      el("msg").textContent = "";
    }
  }
  draw();
}
el("stopAt").onchange = setStop;
el("sec").onchange = setStop;
for (const [id, delta] of [
  ["earlier", -0.1],
  ["later", 0.1],
])
  el(id).onclick = () => {
    el("sec").value = (+el("sec").value + delta).toFixed(2);
    setStop();
  };
function result() {
  finish = true;
  running = false;
  let s = shot,
    win = s.type === "cup";
  if (!s.recorded) {
    s.recorded = true;
    if (win) {
      stars[0] = true;
      if (s.v <= 15) stars[1] = true;
      if (
        logs.some(
          (l) => l.type === "cup" && l.v === s.v && Math.abs(l.a - s.a) > 5,
        )
      )
        stars[2] = true;
    }
    logs.push(s);
  }
  let d = Math.abs(s.d).toFixed(2);
  el("msg").textContent = win
    ? ""
    : (s.type === "rim"
        ? "Rim contact"
        : s.type === "rock"
          ? "Cliff contact"
          : s.type === "gap"
            ? "Into the valley"
            : "Grass contact") +
      "  ·  " +
      d +
      " m " +
      (s.d < 0 ? "short at cup height" : "past the cup");
  draw();
  if (win)
    el("msg").innerHTML =
      "In the cup!  ·  " +
      s.T.toFixed(2) +
      ' s <span class="badges">' +
      stars.map(badge).join("") +
      "</span>";
}
let last = performance.now();

// Animasyon döngüsü ve zaman kontrolü.
function frame(now) {
  let dt = Math.min(0.15, (now - last) / 1000);
  last = now;
  if (running) {
    if (backswing > 0) {
      backswing = Math.max(0, backswing - dt);
      if (!backswing) tone(920, 130, 0.13, 0.25, "triangle");
    } else if (t < shot.T) {
      const step = advance(shot, t, dt * rate);
      t = step.time;
      if (step.pause) running = false;
      seen = Math.max(seen, t);
      if (t === shot.T) impact(shot.type);
    } else {
      tail += dt;
      if (tail > 0.63) result();
    }
    draw();
  }
  requestAnimationFrame(frame);
}
function popup(title, html) {
  if (!backswing) running = false;
  draw();
  el("details").innerHTML = "<h2>" + title + "</h2>" + html + "<br>";
  $("dialog").showModal();
}
el("goals").onclick = () =>
  popup(
    "Earth Cup 06 · Alpine Crossing",
    [
      "Land directly in the cup, " + D + " m away.",
      "Sink a shot at 15 m/s or less.",
      "Use two different angles at the same speed to score twice.",
    ]
      .map(
        (x, i) =>
          '<p class="task ' +
          (stars[i] ? "done" : "") +
          '">' +
          badge(stars[i]) +
          x +
          "</p>",
      )
      .join("") +
      "<p>First contact ends the flight. The ball must clear both edges. Review a shot with the timeline, then change a setting or press Swing again.</p>",
  );
el("hint").onclick = () =>
  popup(
    "Hint " + Math.min(3, help + 1),
    [
      "What happens to flight time when you increase the angle at constant speed?",
      "At equal launch and landing heights, the descent lasts as long as the ascent.",
      "Use T = 2v₀ᵧ / g, then compare v₀ₓ T with " + D + " m.",
    ][Math.min(2, help++)],
  );
el("journal").onclick = () =>
  popup(
    "Physics Journal",
    "<b>x = v₀ₓ t &nbsp; · &nbsp; y = v₀ᵧ t − ½gt²</b><p>Height is measured from launch. Positive y points up. The orange g arrow shows constant downward acceleration. The violet vertical velocity changes sign at the apex, where t = v₀ᵧ / g. This is half the flight time only for a return to launch height. Gravity is rounded to 10 m/s². Air resistance and spin are ignored. Angles are rounded for display. The ball and cup are enlarged for visibility. The ball centre must pass within 7.5 cm of the cup centre at launch height. Capture is animated after measurement.</p><h3>Session shots</h3>" +
      (logs.length
        ? logs
            .map(
              (s, i) =>
                "<p>#" +
                (i + 1) +
                " · " +
                +s.a.toFixed(2) +
                "° · " +
                s.v +
                " m/s · " +
                s.type +
                "<br>Flight " +
                s.T.toFixed(2) +
                " s · x = " +
                (s.vx * s.T).toFixed(2) +
                " m · peak " +
                ((s.vy * s.vy) / 20).toFixed(2) +
                " m</p>",
            )
            .join("")
        : "<p>Finish a shot to record it here.</p>"),
  );
el("kind").onchange = draw;
el("expand").onclick = () => {
  el("chart").classList.toggle("big");
  draw();
};
window.onresize = draw;
document.fonts.ready.then(draw);
draw();
requestAnimationFrame(frame);
