// Kinetic Wave Machine — a cam-driven desk sculpture.
//
// A row of rainbow followers rides on a shaft of eccentric cams. Each cam is
// rotated a little further than its neighbour, so turning the crank sends a
// travelling wave down the row. The geometry is a true mechanism: every
// follower is a separate solid, lifted by the exact cam profile beneath it.
const { Manifold } = api;

const p = api.params({
  slats:     { type: 'int',    default: 14, min: 8, max: 20, label: 'Followers' },
  phase:     { type: 'number', default: 270,  min: 0, max: 360, step: 5, unit: '°', label: 'Crank phase' },
  amplitude: { type: 'number', default: 5,  min: 2, max: 7, step: 0.5, unit: 'mm', label: 'Wave amplitude' },
  turns:     { type: 'number', default: 1.1, min: 0.5, max: 2, step: 0.1, label: 'Wave length (turns)' },
});

// ---- palette -------------------------------------------------------------
const FRAME = '#173f52';   // deep teal
const FRAME_HI = '#22566d';
const BRASS = '#c9933c';
const STEEL = '#8d9aa8';
const CRANK = '#e2574c';

function hsl(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const hex = (x) => Math.round(x * 255).toString(16).padStart(2, '0');
  return '#' + hex(f(0)) + hex(f(8)) + hex(f(4));
}

// Exact rounded box: convex hull of corner spheres (flat faces, true radii).
function roundedBox(w, d, h, r, seg = 24) {
  const hx = w / 2 - r, hy = d / 2 - r, hz = h / 2 - r;
  const corners = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1])
    corners.push(Manifold.sphere(r, seg).translate([sx * hx, sy * hy, sz * hz]));
  return Manifold.hull(corners);
}
function xcyl(len, r, seg = 48) {
  return Manifold.cylinder(len, r, r, seg).rotate([0, 90, 0]);
}

// ---- layout --------------------------------------------------------------
const N = p.slats;
const PITCH = 8;
const CAM_R = 10;
const SHAFT_R = 3;
const SHAFT_Z = 28;
const E = p.amplitude;
const SLAT_W = 5.6;
const SLAT_D = 15;
const SLAT_LEN = 32;
const RAIL_Z = 50;
const rowLen = (N - 1) * PITCH;
const x0 = -rowLen / 2;
const phase0 = p.phase * Math.PI / 180;
const step = (2 * Math.PI * p.turns) / N;

// ---- base + frame --------------------------------------------------------
const base = roundedBox(rowLen + 48, 58, 8, 3).translate([0, 0, 4]);
const baseTrim = roundedBox(rowLen + 40, 50, 2, 1).translate([0, 0, 8.6]);

const plateX = rowLen / 2 + 12;
const plate = (x) => roundedBox(8, 34, 52, 3).translate([x, 0, 34]);
const shaftHole = xcyl(14, SHAFT_R + 1.2).translate([plateX - 7, 0, SHAFT_Z]);
const leftPlate = plate(-plateX).subtract(shaftHole.translate([-2 * plateX, 0, 0]));
const rightPlate = plate(plateX).subtract(shaftHole);

let rail = roundedBox(rowLen + 24, 22, 8, 2).translate([0, 0, RAIL_Z]);
for (let i = 0; i < N; i++) {
  const slot = Manifold.cube([SLAT_W + 0.9, SLAT_D + 0.9, 12], true)
    .translate([x0 + i * PITCH, 0, RAIL_Z]);
  rail = rail.subtract(slot);
}

const collarBore = xcyl(4, SHAFT_R + 0.35);
const collarL = xcyl(2, 6.5).translate([-plateX - 5, 0, SHAFT_Z])
  .subtract(collarBore.translate([-plateX - 6, 0, SHAFT_Z]));
const collarR = xcyl(2, 6.5).translate([plateX + 3, 0, SHAFT_Z])
  .subtract(collarBore.translate([plateX + 2, 0, SHAFT_Z]));

// ---- camshaft: shaft + eccentric cams + crank (one rigid assembly) -------
// The crank lives outboard of the plinth and end plate, so its handle clears
// the base through a full revolution.
const crankX = plateX + 24;
const shaftStart = -(plateX + 12);
const shaftEnd = crankX + 3;
const shaft = xcyl(shaftEnd - shaftStart, SHAFT_R).translate([shaftStart, 0, SHAFT_Z]);
let camAssembly = api.label(shaft, 'shaft', { color: STEEL });

for (let i = 0; i < N; i++) {
  const th = phase0 + i * step;
  const x = x0 + i * PITCH;
  const cy = E * Math.cos(th);
  const cz = SHAFT_Z + E * Math.sin(th);
  // The offset disc always contains the shaft axis (E < CAM_R), so it
  // unions directly with the shaft — no separate hub needed.
  const cam = xcyl(4, CAM_R, 64).translate([x - 2, cy, cz]);
  camAssembly = camAssembly.add(api.label(cam, 'cam' + i, { color: BRASS }));
}

// Crank on the +X end, aligned with cam 0.
const crankR = 18;
const hy = crankR * Math.cos(phase0);
const hz = SHAFT_Z + crankR * Math.sin(phase0);
const c0 = xcyl(6, 4.5).translate([crankX - 3, 0, SHAFT_Z]);
const c1 = xcyl(6, 4.5).translate([crankX - 3, hy, hz]);
const arm = Manifold.hull([c0, c1]);
const handle = xcyl(18, 3.6).translate([crankX - 3, hy, hz]);
const handleEnd = Manifold.sphere(3.6, 32).translate([crankX + 15, hy, hz]);
camAssembly = camAssembly
  .add(api.label(arm, 'crank-arm', { color: BRASS }))
  .add(api.label(handle, 'crank-grip', { color: CRANK }))
  .add(api.label(handleEnd, 'crank-grip', { color: CRANK }));

// ---- rainbow followers ---------------------------------------------------
// Each follower is a separate solid. Its flat bottom rests on the cam's
// highest point — directly above the offset cam centre — so the mechanism
// stays in contact through the whole revolution.
const parts = [
  api.label(base, 'base', { color: FRAME }),
  api.label(baseTrim, 'base-trim', { color: FRAME_HI }),
  api.label(leftPlate, 'frame-left', { color: FRAME_HI }),
  api.label(rightPlate, 'frame-right', { color: FRAME_HI }),
  api.label(rail, 'guide-rail', { color: BRASS }),
  api.label(collarL, 'bearing-left', { color: BRASS }),
  api.label(collarR, 'bearing-right', { color: BRASS }),
  camAssembly,
];

for (let i = 0; i < N; i++) {
  const th = phase0 + i * step;
  const x = x0 + i * PITCH;
  // A flat-faced follower rests on the cam's HIGHEST point, which sits
  // directly above the offset cam centre. Lift = shaftZ + e*sin(theta) + R.
  const bottom = SHAFT_Z + E * Math.sin(th) + CAM_R + 0.3;
  const color = hsl((i / N) * 300, 78, 55);
  const slat = roundedBox(SLAT_W, SLAT_D, SLAT_LEN, 1.4)
    .translate([x, 0, bottom + SLAT_LEN / 2]);
  parts.push(api.label(slat, 'follower-' + (i + 1), { color }));
}

return parts.reduce((a, b) => a.add(b));