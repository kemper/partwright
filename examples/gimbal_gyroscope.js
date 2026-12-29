// Gimbal Gyroscope — a nested, articulated desk gyroscope.
//
// Three gimbal rings and a banded orb sit inside a fixed frame ring carried on
// four corner posts above a round plinth. Each moving ring pivots on a pair of
// steel axles that pass through clearance bores in the ring around it and end
// in brass caps on the far side, so every piece stays captive while turning
// freely. The four pose params spin each nested piece about its own pivot
// axis — the transforms are exact rotations about the shared gimbal centre, so
// the mechanism holds together at every setting.
const { Manifold, CrossSection } = api;

const p = api.params({
  swing: { type: 'number', default: 15,  min: -45,  max: 45,  step: 5,  unit: '°', label: 'Outer ring tilt' },
  roll:  { type: 'number', default: 22,  min: -60,  max: 60,  step: 5,  unit: '°', label: 'Middle ring spin' },
  spin:  { type: 'number', default: -18, min: -60,  max: 60,  step: 5,  unit: '°', label: 'Inner ring spin' },
  rotor: { type: 'number', default: 25,  min: -180, max: 180, step: 5,  unit: '°', label: 'Orb spin' },
});

// ---- palette -------------------------------------------------------------
const FRAME  = '#22304d'; // midnight indigo
const TRIM   = '#364c73'; // lighter indigo for the turned details
const BRASS  = '#d8a544';
const STEEL  = '#a7b6c8';
const RING_A_COL = '#1cb5a3'; // turquoise — outer moving ring
const RING_B_COL = '#f28a30'; // amber — middle ring
const RING_C_COL = '#9a63e8'; // violet — inner ring
const ORB_COL    = '#e4485a'; // ruby — orb

// ---- construction helpers ------------------------------------------------
const H = 64;            // height of the gimbal centre above the base
const GAP = 0.5;         // running gap between a brass cap and the ring it bears on
const BORE_SLACK = 0.35; // radial clearance between an axle and its bore

const lab = (m, name, color) => api.label(m, name, { color });

// Solid of revolution from an [r, z] profile (counter-clockwise).
function lathe(pts, seg = 96) {
  return Manifold.revolve(CrossSection.ofPolygons([pts]), seg);
}

function chamferDisc(R, h, c = 1.8, seg = 96) {
  return lathe([[0, 0], [R - c, 0], [R, c], [R, h - c], [R - c, h], [0, h]], seg);
}

// Ring about the Z axis: circle of radius R in XY, radial thickness t,
// axial width w, edges rounded by rc. Centred on z = 0.
function ringSolid(R, t, w, rc, seg = 96) {
  const rIn = R - t / 2, rOut = R + t / 2;
  const profile = CrossSection.hull([
    CrossSection.circle(rc, 16).translate([rIn + rc, -w / 2 + rc]),
    CrossSection.circle(rc, 16).translate([rOut - rc, -w / 2 + rc]),
    CrossSection.circle(rc, 16).translate([rOut - rc, w / 2 - rc]),
    CrossSection.circle(rc, 16).translate([rIn + rc, w / 2 - rc]),
  ]);
  return Manifold.revolve(profile, seg);
}

// Canonical ring: circle in local XY, band axis along local Z, with two bores
// along local Y at local (0, ±R, 0) for the next ring's axle pair.
function boredRing(R, t, w, rc, boreR) {
  let m = ringSolid(R, t, w, rc);
  const len = t + 8;
  for (const s of [-1, 1]) {
    const hole = Manifold.cylinder(len, boreR, boreR, 40, true)
      .rotate([90, 0, 0]).translate([0, s * R, 0]);
    m = m.subtract(hole);
  }
  return m;
}

// A cylinder along a world pivot axis through the gimbal centre (0, 0, H).
// from/to are signed coordinates measured along the axis from the centre.
function rod(axis, r, from, to, seg = 40) {
  const len = Math.abs(to - from);
  const m = Manifold.cylinder(len, r, r, seg, true);
  const mid = (from + to) / 2;
  if (axis === 'x') return m.rotate([0, 90, 0]).translate([mid, 0, H]);
  if (axis === 'y') return m.rotate([-90, 0, 0]).translate([0, mid, H]);
  return m.translate([0, 0, H + mid]);
}

// Rivet-head cap: flat underside, short wall, domed top. Built along +Z with
// its underside at z = 0.
function rivetSolid(r, h) {
  const d = Math.min(1.6, h * 0.6);
  const pts = [[0, 0], [r - 0.7, 0], [r, 0.7], [r, h - d]];
  for (let i = 1; i <= 6; i++) {
    const a = (i / 6) * Math.PI / 2;
    pts.push([r * Math.cos(a), h - d + d * Math.sin(a)]);
  }
  return lathe(pts, 56);
}

const RIVETS = {};
function rivetAt(axis, sgn, r, h, startAbs) {
  const key = r + '|' + h;
  const base = RIVETS[key] || (RIVETS[key] = rivetSolid(r, h));
  let m;
  if (axis === 'x') m = base.rotate([0, sgn * 90, 0]).translate([sgn * startAbs, 0, H]);
  else if (axis === 'y') m = base.rotate([-sgn * 90, 0, 0]).translate([0, sgn * startAbs, H]);
  else m = base.rotate([sgn > 0 ? 0 : 180, 0, 0]).translate([0, 0, H + sgn * startAbs]);
  return m;
}

// One pivot joint: a pair of steel axles rooted in the inner ring, passing
// through the outer ring's bores, with brass caps outside the outer ring.
function joint(axis, rootR, pin, outerFace) {
  const startAbs = outerFace + GAP;
  const tip = startAbs + pin.headH - 0.15; // the axle ends just inside its cap
  const pins = Manifold.union([
    rod(axis, pin.r, rootR, tip),
    rod(axis, pin.r, -tip, -rootR),
  ]);
  const caps = Manifold.union([
    rivetAt(axis, 1, pin.headR, pin.headH, startAbs),
    rivetAt(axis, -1, pin.headR, pin.headH, startAbs),
  ]);
  return { pins, caps };
}

// Rotate a solid through a sequence of rotations about the gimbal centre.
// The first entry is applied first: result = R_last · … · R_first.
function pose(m, seq) {
  let g = m.translate([0, 0, -H]);
  for (const r of seq) g = g.rotate(r);
  return g.translate([0, 0, H]);
}

// ---- dimensions ----------------------------------------------------------
const R0 = 53, tF = 7,   wF = 10,  rcF = 1.6; // fixed frame ring
const R1 = 40, tA = 6.5, wA = 7,   rcA = 1.5; // outer moving ring
const R2 = 30, tB = 6,   wB = 6.5, rcB = 1.4; // middle ring
const R3 = 20, tC = 5.5, wC = 6,   rcC = 1.3; // inner ring
const RO = 11.5;                             // orb radius

const pinA = { r: 1.9,  headR: 5.2, headH: 2.8 }; // frame ↔ outer ring
const pinB = { r: 1.85, headR: 4.7, headH: 2.5 }; // outer ↔ middle ring
const pinC = { r: 1.7,  headR: 3.9, headH: 2.3 }; // middle ↔ inner ring
const pinO = { r: 1.6,  headR: 3.6, headH: 2.2 }; // inner ring ↔ orb
const bore = (pin) => pin.r + BORE_SLACK;

// ---- fixed frame: plinth, posts, frame ring ------------------------------
const parts = [];

parts.push(lab(chamferDisc(57, 7, 1.8), 'base', FRAME));
parts.push(lab(ringSolid(54, 2.2, 1.4, 0.6).translate([0, 0, 7.2]), 'base-inlay', BRASS));

const boss = lathe([
  [0, 6.4], [13.2, 6.4], [13.2, 8.0], [11.6, 9.6], [9.4, 10.8],
  [7.8, 12.8], [6.2, 14.2], [4.8, 14.6], [0, 14.6],
], 72);
parts.push(lab(boss, 'plinth-boss', TRIM));

const bossCap = lathe([[0, 14.0], [4.6, 14.0], [5.0, 14.6], [4.4, 15.9], [2.6, 16.8], [0, 17.0]], 56);
parts.push(lab(bossCap, 'boss-cap', BRASS));

// Four stand posts at the cardinal directions; two sit under the frame bores.
const POST_R = 52;
const POSTS = [0, 90, 180, 270];
POSTS.forEach((deg, i) => {
  const a = deg * Math.PI / 180;
  const x = POST_R * Math.cos(a), y = POST_R * Math.sin(a);
  const col = Manifold.cylinder(54.2, 3.3, 2.6, 40).translate([x, y, 6.4]);
  const foot = lathe([
    [0, 6.4], [5.2, 6.4], [5.7, 6.9], [5.7, 8.8], [5.0, 9.8], [3.4, 10.6], [0, 10.6],
  ], 48).translate([x, y, 0]);
  parts.push(lab(col, 'post-' + (i + 1), TRIM));
  parts.push(lab(foot, 'foot-' + (i + 1), BRASS));
});

// Frame ring: horizontal, centred at z = H. Canonical bores lie along local
// Y; rotating -90° about Z puts them along world X at (±R0, 0, H).
const frameRing = boredRing(R0, tF, wF, rcF, bore(pinA)).rotate([0, 0, -90]).translate([0, 0, H]);
parts.push(lab(frameRing, 'gimbal-frame', FRAME));

// ---- pose sequences (rotation axes in world terms at rest) --------------
// outer ring: about X · middle ring: about Z · inner ring: about Y · orb: about X
const seqA = [[p.swing, 0, 0]];
const seqB = [[0, 0, p.roll], [p.swing, 0, 0]];
const seqC = [[0, p.spin, 0], [0, 0, p.roll], [p.swing, 0, 0]];
const seqO = [[p.rotor, 0, 0], [0, p.spin, 0], [0, 0, p.roll], [p.swing, 0, 0]];

// ---- outer moving ring (turquoise): plane XZ, pivots on X -----------------
const ringA = boredRing(R1, tA, wA, rcA, bore(pinB)).rotate([90, 0, 0]).translate([0, 0, H]);
const jointA = joint('x', R1 - 1.2, pinA, R0 + tF / 2);
parts.push(lab(pose(ringA, seqA), 'ring-outer', RING_A_COL));
parts.push(lab(pose(jointA.pins, seqA), 'axle-outer', STEEL));
parts.push(lab(pose(jointA.caps, seqA), 'cap-outer', BRASS));

// ---- middle ring (amber): plane YZ, pivots on Z ---------------------------
const ringB = boredRing(R2, tB, wB, rcB, bore(pinC)).rotate([0, 90, 0]).translate([0, 0, H]);
const jointB = joint('z', R2 - 1.2, pinB, R1 + tA / 2);
parts.push(lab(pose(ringB, seqB), 'ring-middle', RING_B_COL));
parts.push(lab(pose(jointB.pins, seqB), 'axle-middle', STEEL));
parts.push(lab(pose(jointB.caps, seqB), 'cap-middle', BRASS));

// ---- inner ring (violet): plane XY, pivots on Y ---------------------------
const ringC = boredRing(R3, tC, wC, rcC, bore(pinO)).rotate([0, 0, -90]).translate([0, 0, H]);
const jointC = joint('y', R3 - 1.2, pinC, R2 + tB / 2);
parts.push(lab(pose(ringC, seqC), 'ring-inner', RING_C_COL));
parts.push(lab(pose(jointC.pins, seqC), 'axle-inner', STEEL));
parts.push(lab(pose(jointC.caps, seqC), 'cap-inner', BRASS));

// ---- orb (ruby) with two brass bands, pivots on X -------------------------
const orb = Manifold.sphere(RO, 72).translate([0, 0, H]);
const bandEquator = ringSolid(RO + 0.3, 2.2, 2.8, 1.0, 72).translate([0, 0, H]);
const bandMeridian = ringSolid(RO + 0.3, 2.2, 2.8, 1.0, 72).rotate([90, 0, 0]).translate([0, 0, H]);
const jointO = joint('x', RO - 1.6, pinO, R3 + tC / 2);
parts.push(lab(pose(orb, seqO), 'orb', ORB_COL));
parts.push(lab(pose(bandEquator, seqO), 'orb-band-equator', BRASS));
parts.push(lab(pose(bandMeridian, seqO), 'orb-band-meridian', BRASS));
parts.push(lab(pose(jointO.pins, seqO), 'axle-orb', STEEL));
parts.push(lab(pose(jointO.caps, seqO), 'cap-orb', BRASS));

return parts.reduce((a, b) => a.add(b));
