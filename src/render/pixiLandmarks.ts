/* oxlint-disable unicorn/no-array-fill-with-reference-type -- PixiJS Graphics.fill(style), not Array.prototype.fill */
import type { Graphics } from 'pixi.js';
import { gridToScreen, type IsoConfig } from '../engine/iso.ts';
import type { RendererTheme } from './pixiTheme.ts';

function hexNum(css: string): number {
  return Number.parseInt(css.replace('#', ''), 16);
}

/**
 * Returns the approximate screen-space clickable rectangle of the Forge's front
 * arched doorway on `town_square`, so hovering/clicking the upper half of the
 * door works even above tile (2,2).
 */
export function getForgeDoorScreenBounds(
  iso: IsoConfig,
): { x: number; y: number; w: number; h: number } {
  const c = gridToScreen({ x: 2, y: 1.5 }, iso);
  const s = iso.tileW / 56;
  return {
    x: c.x - 16 * s,
    y: c.y - 52 * s,
    w: 36 * s,
    h: 58 * s,
  };
}

/**
 * Draws the exterior Meadowkeep Forge building on `town_square`.
 * Its front corner footprint occupies grid cells (0..2, 0..2), while the main
 * gabled hall overhangs outside the playable diamond toward negative x/y.
 */
export function drawForgeExterior(
  g: Graphics,
  iso: IsoConfig,
  hovered: boolean,
  time: number,
): void {
  const s = iso.tileW / 56;
  // Build footprint corners in grid space using exact isometric projection
  const p = (gx: number, gy: number, lift = 0) => {
    const pt = gridToScreen({ x: gx, y: gy }, iso);
    return { x: pt.x, y: pt.y - lift * s };
  };

  // Footprint corners: front-right edge sits on x=2.45 (facing +x toward square),
  // front-left edge sits on y=2.45 (facing +y toward square)
  const fRight = p(2.48, -1.6);
  const fCorner = p(2.48, 2.48);
  const fLeft = p(-1.6, 2.48);
  const backTop = p(-1.6, -1.6);

  const wallH = 66;
  const ink = 0x1f1712;

  // Ground shadow spilling slightly southeast onto the gravel spur
  g.poly([
    fLeft.x - 6 * s, fLeft.y + 4 * s,
    fCorner.x + 10 * s, fCorner.y + 10 * s,
    fRight.x + 16 * s, fRight.y + 6 * s,
    backTop.x, backTop.y,
  ]).fill({ color: 0x0f160d, alpha: 0.28 });

  // Right (SE-facing) wall — houses the clickable arched Forge door
  const r0 = p(2.48, -1.6, 0);
  const r1 = p(2.48, 2.48, 0);
  const r2 = p(2.48, 2.48, wallH);
  const r3 = p(2.48, -1.6, wallH);
  g.poly([r0.x, r0.y, r1.x, r1.y, r2.x, r2.y, r3.x, r3.y])
    .fill({ color: 0x6b5f55 })
    .stroke({ color: ink, width: 1.35 * s, join: 'round' });

  // Stone plinth along bottom of right wall
  const rp2 = p(2.48, 2.48, 16);
  const rp3 = p(2.48, -1.6, 16);
  g.poly([r0.x, r0.y, r1.x, r1.y, rp2.x, rp2.y, rp3.x, rp3.y])
    .fill({ color: 0x524840 })
    .stroke({ color: ink, width: 1.0 * s, join: 'round' });

  // Left (SW-facing) wall
  const l0 = p(-1.6, 2.48, 0);
  const l1 = p(2.48, 2.48, 0);
  const l2 = p(2.48, 2.48, wallH);
  const l3 = p(-1.6, 2.48, wallH);
  g.poly([l0.x, l0.y, l1.x, l1.y, l2.x, l2.y, l3.x, l3.y])
    .fill({ color: 0x82756a })
    .stroke({ color: ink, width: 1.35 * s, join: 'round' });

  // Stone plinth along bottom of left wall
  const lp2 = p(2.48, 2.48, 16);
  const lp3 = p(-1.6, 2.48, 16);
  g.poly([l0.x, l0.y, l1.x, l1.y, lp2.x, lp2.y, lp3.x, lp3.y])
    .fill({ color: 0x61554c })
    .stroke({ color: ink, width: 1.0 * s, join: 'round' });

  // Half-timber framing beams on both walls
  for (const t of [0.02, 0.34, 0.67, 0.98]) {
    const lx = l0.x + (l1.x - l0.x) * t;
    const ly = l0.y + (l1.y - l0.y) * t;
    g.moveTo(lx, ly - 16 * s).lineTo(lx, ly - wallH * s).stroke({ color: 0x452d1a, width: 4 * s });
    const rx = r0.x + (r1.x - r0.x) * t;
    const ry = r0.y + (r1.y - r0.y) * t;
    g.moveTo(rx, ry - 16 * s).lineTo(rx, ry - wallH * s).stroke({ color: 0x3b2515, width: 4 * s });
  }
  // Horizontal top wall beam
  g.moveTo(l3.x, l3.y + 4 * s).lineTo(l2.x, l2.y + 4 * s).stroke({ color: 0x452d1a, width: 4.5 * s });
  g.moveTo(r3.x, r3.y + 4 * s).lineTo(r2.x, r2.y + 4 * s).stroke({ color: 0x3b2515, width: 4.5 * s });

  // Warm glowing shuttered forge window on left wall
  const winPulse = 0.78 + Math.sin(time * 4.2) * 0.14;
  const wc = p(0.35, 2.48, 36);
  g.poly([
    wc.x - 12 * s, wc.y - 10 * s,
    wc.x + 12 * s, wc.y + 2 * s,
    wc.x + 12 * s, wc.y + 16 * s,
    wc.x - 12 * s, wc.y + 4 * s,
  ])
    .fill({ color: 0xff8c2b, alpha: winPulse })
    .stroke({ color: 0x382314, width: 1.5 * s });
  g.moveTo(wc.x, wc.y - 4 * s).lineTo(wc.x, wc.y + 10 * s).stroke({ color: 0x382314, width: 1.0 * s });

  // Arched Smithy Door on SE-facing wall centered around (2.48, 1.55)
  const db0 = p(2.48, 2.02, 0);
  const db1 = p(2.48, 1.05, 0);
  const dt0 = p(2.48, 2.02, 34);
  const dt1 = p(2.48, 1.05, 34);
  const dPeak = p(2.48, 1.535, 44);
  const doorPoly = [
    db0.x, db0.y,
    dt0.x, dt0.y,
    dPeak.x, dPeak.y,
    dt1.x, dt1.y,
    db1.x, db1.y,
  ];

  // Stone doorstep jutting slightly onto approach side
  const st0 = p(2.48, 2.15, 0);
  const st1 = p(2.9, 2.15, 0);
  const st2 = p(2.9, 0.92, 0);
  const st3 = p(2.48, 0.92, 0);
  g.poly([st0.x, st0.y, st1.x, st1.y, st2.x, st2.y, st3.x, st3.y])
    .fill({ color: hovered ? 0xd9c28a : 0x8f8275 })
    .stroke({ color: hovered ? 0xfde047 : ink, width: (hovered ? 1.8 : 1.0) * s });

  if (hovered) {
    // Warm golden hover halo behind/around the clickable Forge door
    g.poly([
      db0.x - 3 * s, db0.y + 2 * s,
      dt0.x - 3 * s, dt0.y - 2 * s,
      dPeak.x, dPeak.y - 4 * s,
      dt1.x + 3 * s, dt1.y - 2 * s,
      db1.x + 3 * s, db1.y + 2 * s,
    ]).fill({ color: 0xfde047, alpha: 0.42 });
  }

  g.poly(doorPoly)
    .fill({ color: hovered ? 0x82552b : 0x4d311c })
    .stroke({ color: hovered ? 0xfde047 : ink, width: (hovered ? 2.1 : 1.25) * s, join: 'round' });

  // Vertical plank seam + warm crack glow under the door
  const dmBot = p(2.48, 1.535, 0);
  g.moveTo(dmBot.x, dmBot.y).lineTo(dPeak.x, dPeak.y).stroke({ color: 0x26170c, width: 1.0 * s });
  g.moveTo(db0.x + 1 * s, db0.y - 1 * s).lineTo(db1.x - 1 * s, db1.y - 1 * s).stroke({
    color: 0xff922b,
    width: 1.8 * s,
    alpha: hovered ? 0.95 : 0.65,
  });
  // Iron ring handle
  const dh = p(2.48, 1.72, 16);
  g.circle(dh.x, dh.y, 2.2 * s).fill({ color: 0xfde68a }).stroke({ color: ink, width: 0.85 * s });

  // Hanging anvil sign bracket above the door
  const sg = p(2.48, 1.535, 51);
  g.moveTo(sg.x, sg.y).lineTo(sg.x + 10 * s, sg.y + 4 * s).stroke({ color: 0x2c3238, width: 1.6 * s });
  g.roundRect(sg.x + 3 * s, sg.y + 5 * s, 13 * s, 10 * s, 2 * s)
    .fill({ color: hovered ? 0xffe066 : 0x4a3423 })
    .stroke({ color: ink, width: 0.95 * s });
  g.rect(sg.x + 6 * s, sg.y + 8 * s, 7 * s, 3 * s).fill({ color: hovered ? 0x2c3238 : 0xadb5bd });

  // Pitched slate-tile gable roof overhanging the building walls
  const eave = 0.25;
  const ridgeZ = 104;
  const eaveTop = p(-1.6 - eave, -1.6 - eave, wallH - 3);
  const eaveLeft = p(-1.6 - eave, 2.48 + eave, wallH - 3);
  const eaveFront = p(2.48 + eave, 2.48 + eave, wallH - 3);
  const eaveRight = p(2.48 + eave, -1.6 - eave, wallH - 3);
  const ridgeBack = p(0.44, -1.6 - eave, ridgeZ);
  const ridgeFront = p(0.44, 2.48 + eave, ridgeZ);

  // SW triangular gable pediment wall above the left wall
  const gPeak = p(0.44, 2.48, ridgeZ - 2);
  g.poly([l3.x, l3.y, gPeak.x, gPeak.y, l2.x, l2.y])
    .fill({ color: 0x82756a })
    .stroke({ color: ink, width: 1.35 * s, join: 'round' });
  // Half-timber king-post beam & horizontal tie inside the SW gable
  const gTieMid = p(0.44, 2.48, wallH);
  g.moveTo(l3.x, l3.y).lineTo(l2.x, l2.y).stroke({ color: 0x452d1a, width: 4.2 * s });
  g.moveTo(gTieMid.x, gTieMid.y).lineTo(gPeak.x, gPeak.y).stroke({ color: 0x452d1a, width: 3.8 * s });

  // NW/left roof slope (sunlit slate)
  g.poly([eaveTop.x, eaveTop.y, eaveLeft.x, eaveLeft.y, ridgeFront.x, ridgeFront.y, ridgeBack.x, ridgeBack.y])
    .fill({ color: 0x566373 })
    .stroke({ color: ink, width: 1.35 * s, join: 'round' });
  for (let i = 1; i <= 3; i++) {
    const k = i / 4;
    const ax = eaveTop.x + (ridgeBack.x - eaveTop.x) * k;
    const ay = eaveTop.y + (ridgeBack.y - eaveTop.y) * k;
    const bx = eaveLeft.x + (ridgeFront.x - eaveLeft.x) * k;
    const by = eaveLeft.y + (ridgeFront.y - eaveLeft.y) * k;
    g.moveTo(ax, ay).lineTo(bx, by).stroke({ color: 0x3a4452, width: 1.0 * s, alpha: 0.72 });
  }

  // SE/right roof slope (shaded slate)
  g.poly([ridgeBack.x, ridgeBack.y, ridgeFront.x, ridgeFront.y, eaveFront.x, eaveFront.y, eaveRight.x, eaveRight.y])
    .fill({ color: 0x3b4552 })
    .stroke({ color: ink, width: 1.35 * s, join: 'round' });
  for (let i = 1; i <= 3; i++) {
    const k = i / 4;
    const ax = ridgeBack.x + (eaveRight.x - ridgeBack.x) * k;
    const ay = ridgeBack.y + (eaveRight.y - ridgeBack.y) * k;
    const bx = ridgeFront.x + (eaveFront.x - ridgeFront.x) * k;
    const by = ridgeFront.y + (eaveFront.y - ridgeFront.y) * k;
    g.moveTo(ax, ay).lineTo(bx, by).stroke({ color: 0x262d36, width: 1.0 * s, alpha: 0.78 });
  }

  // Front gable timber bargeboards framing the SW pediment
  g.moveTo(eaveLeft.x, eaveLeft.y)
    .lineTo(ridgeFront.x, ridgeFront.y)
    .lineTo(eaveFront.x, eaveFront.y)
    .stroke({ color: 0x452d1a, width: 4.0 * s, join: 'round', cap: 'round' });
  g.moveTo(eaveLeft.x, eaveLeft.y)
    .lineTo(ridgeFront.x, ridgeFront.y)
    .lineTo(eaveFront.x, eaveFront.y)
    .stroke({ color: ink, width: 0.9 * s, join: 'round' });

  // Ridge beam cap
  g.moveTo(ridgeBack.x, ridgeBack.y).lineTo(ridgeFront.x, ridgeFront.y).stroke({ color: 0x6e7e91, width: 4.0 * s, cap: 'round' });
  g.moveTo(ridgeBack.x, ridgeBack.y).lineTo(ridgeFront.x, ridgeFront.y).stroke({ color: ink, width: 0.9 * s });

  // Isometric 3-face stone chimney prism seated accurately on the NW roof slope
  const x0 = -0.45;
  const x1 = 0.18;
  const y0 = -0.55;
  const y1 = 0.08;
  const roofZ = (gx: number) => (wallH - 3) + ((gx - (-1.6 - eave)) / (0.44 - (-1.6 - eave))) * (ridgeZ - (wallH - 3));
  const rz0 = roofZ(x0);
  const rz1 = roofZ(x1);
  const chZ1 = ridgeZ + 14;
  const swL = p(x0, y1, rz0);
  const swR = p(x1, y1, rz1);
  const seR = p(x1, y0, rz1);
  const tSW = p(x0, y1, chZ1);
  const tF = p(x1, y1, chZ1);
  const tSE = p(x1, y0, chZ1);
  // Visible SW (front-left) chimney face
  g.poly([swL.x, swL.y, swR.x, swR.y, tF.x, tF.y, tSW.x, tSW.y])
    .fill({ color: 0x6e635b })
    .stroke({ color: ink, width: 1.1 * s, join: 'round' });
  // Visible SE (front-right) chimney face
  g.poly([swR.x, swR.y, seR.x, seR.y, tSE.x, tSE.y, tF.x, tF.y])
    .fill({ color: 0x4b423b })
    .stroke({ color: ink, width: 1.1 * s, join: 'round' });
  // Overhanging stone cap collar
  const pad = 0.05;
  const capZ0 = chZ1 - 3.5;
  const capZ1 = chZ1;
  const cbSW = p(x0 - pad, y1 + pad, capZ0);
  const cbF = p(x1 + pad, y1 + pad, capZ0);
  const cbSE = p(x1 + pad, y0 - pad, capZ0);
  const ctSW = p(x0 - pad, y1 + pad, capZ1);
  const ctF = p(x1 + pad, y1 + pad, capZ1);
  const ctSE = p(x1 + pad, y0 - pad, capZ1);
  const ctNW = p(x0 - pad, y0 - pad, capZ1);
  g.poly([cbSW.x, cbSW.y, cbF.x, cbF.y, ctF.x, ctF.y, ctSW.x, ctSW.y])
    .fill({ color: 0x786d64 })
    .stroke({ color: ink, width: 1.0 * s, join: 'round' });
  g.poly([cbF.x, cbF.y, cbSE.x, cbSE.y, ctSE.x, ctSE.y, ctF.x, ctF.y])
    .fill({ color: 0x574e47 })
    .stroke({ color: ink, width: 1.0 * s, join: 'round' });
  g.poly([ctNW.x, ctNW.y, ctSE.x, ctSE.y, ctF.x, ctF.y, ctSW.x, ctSW.y])
    .fill({ color: 0x82766d })
    .stroke({ color: ink, width: 1.1 * s, join: 'round' });
  const chCenter = p((x0 + x1) / 2, (y0 + y1) / 2, capZ1);
  g.ellipse(chCenter.x, chCenter.y, 6.2 * s, 3.0 * s).fill({ color: 0x26201c });
  // Small rising chimney smoke wisp
  const smokeY = chCenter.y - 6 * s - ((time * 18) % 24) * s;
  const smokeA = Math.max(0, 0.45 - (((time * 18) % 24) / 24) * 0.45);
  g.circle(chCenter.x + Math.sin(time * 2.5) * 4 * s, smokeY, 5.5 * s).fill({ color: 0xd6cfc7, alpha: smokeA });
}

/**
 * Draws the 2-crate diagonal-braced stack beside Barnaby's stall (tile 11,1).
 */
export function drawMarketStallBack(g: Graphics, iso: IsoConfig): void {
  const s = iso.tileW / 56;
  const ink = 0x1f1712;
  const lw = 1.05 * s;

  const drawCrate = (gx: number, gy: number, half: number, z0: number, z1: number) => {
    const p = (dx: number, dy: number, lift: number) => {
      const pt = gridToScreen({ x: gx + dx, y: gy + dy }, iso);
      return { x: pt.x, y: pt.y - lift * s };
    };
    const bSW = p(-half, half, z0);
    const bF = p(half, half, z0);
    const bSE = p(half, -half, z0);
    const tSW = p(-half, half, z1);
    const tF = p(half, half, z1);
    const tSE = p(half, -half, z1);
    const tN = p(-half, -half, z1);

    // SW face (lit warm oak) + diagonal brace
    g.poly([bSW.x, bSW.y, bF.x, bF.y, tF.x, tF.y, tSW.x, tSW.y])
      .fill({ color: 0x8a5a32 })
      .stroke({ color: ink, width: lw, join: 'round' });
    g.moveTo(bSW.x, bSW.y).lineTo(tF.x, tF.y).stroke({ color: 0x5e3b1f, width: 1.8 * s });
    // SE face (shaded oak) + diagonal brace
    g.poly([bF.x, bF.y, bSE.x, bSE.y, tSE.x, tSE.y, tF.x, tF.y])
      .fill({ color: 0x663f22 })
      .stroke({ color: ink, width: lw, join: 'round' });
    g.moveTo(bF.x, bF.y).lineTo(tSE.x, tSE.y).stroke({ color: 0x452a15, width: 1.8 * s });
    // Top face + diagonal brace
    g.poly([tSW.x, tSW.y, tF.x, tF.y, tSE.x, tSE.y, tN.x, tN.y])
      .fill({ color: 0xa67446 })
      .stroke({ color: ink, width: lw, join: 'round' });
    g.moveTo(tSW.x, tSW.y).lineTo(tSE.x, tSE.y).stroke({ color: 0x6e4726, width: 1.4 * s });
  };

  drawCrate(11, 1, 0.34, 0, 17);
  drawCrate(10.97, 0.98, 0.23, 17, 30);
}

/**
 * Draws Barnaby's 2-tile oak market counter (9,2 -> 10,2), 4 corner posts,
 * and pitched striped awning so Barnaby at (9,1) stays clearly framed behind it.
 */
export function drawMarketStallFront(
  g: Graphics,
  iso: IsoConfig,
  hovered: boolean,
): void {
  const s = iso.tileW / 56;
  const p = (gx: number, gy: number, lift = 0) => {
    const pt = gridToScreen({ x: gx, y: gy }, iso);
    return { x: pt.x, y: pt.y - lift * s };
  };
  const ink = hovered ? 0xfde047 : 0x1f1712;
  const lw = (hovered ? 1.8 : 1.1) * s;

  // Counter body spans (8.62 .. 10.42, 1.84 .. 2.38)
  const b0 = p(8.62, 2.38, 0);
  const b1 = p(10.42, 2.38, 0);
  const b2 = p(10.42, 1.84, 0);
  const cH = 17;
  const t0 = p(8.62, 2.38, cH);
  const t1 = p(10.42, 2.38, cH);
  const t2 = p(10.42, 1.84, cH);

  // Back timber corner posts (drawn before awning, framing Barnaby inside)
  const postBL0 = p(8.66, 1.58, 0);
  const postBL1 = p(8.66, 1.58, 66);
  const postBR0 = p(10.38, 1.58, 0);
  const postBR1 = p(10.38, 1.58, 66);
  for (const [pb, pt] of [[postBL0, postBL1], [postBR0, postBR1]] as const) {
    g.moveTo(pb.x, pb.y).lineTo(pt.x, pt.y).stroke({ color: 0x1f1712, width: 4.4 * s, cap: 'round' });
    g.moveTo(pb.x, pb.y).lineTo(pt.x, pt.y).stroke({ color: 0x5c3a1e, width: 2.6 * s, cap: 'round' });
  }

  if (hovered) {
    g.poly([b0.x - 2 * s, b0.y + 1 * s, b1.x + 2 * s, b1.y + 1 * s, t1.x + 2 * s, t1.y - 2 * s, t0.x - 2 * s, t0.y - 2 * s])
      .fill({ color: 0xfde047, alpha: 0.24 });
  }

  // Front face of counter (SW-facing)
  g.poly([b0.x, b0.y, b1.x, b1.y, t1.x, t1.y, t0.x, t0.y])
    .fill({ color: 0x875930 })
    .stroke({ color: ink, width: lw, join: 'round' });
  for (const k of [0.25, 0.5, 0.75]) {
    const px = b0.x + (b1.x - b0.x) * k;
    const py = b0.y + (b1.y - b0.y) * k;
    g.moveTo(px, py).lineTo(px, py - cH * s).stroke({ color: 0x57371b, width: 1.0 * s });
  }

  // Right side face of counter (SE-facing)
  g.poly([b1.x, b1.y, b2.x, b2.y, t2.x, t2.y, t1.x, t1.y])
    .fill({ color: 0x613e1f })
    .stroke({ color: ink, width: lw, join: 'round' });

  // Overhanging oak tabletop lip (+-0.05 overhang)
  const oh = 0.05;
  const lt0 = p(8.62 - oh, 2.38 + oh, cH);
  const lt1 = p(10.42 + oh, 2.38 + oh, cH);
  const lt2 = p(10.42 + oh, 1.84 - oh, cH);
  const lt3 = p(8.62 - oh, 1.84 - oh, cH);
  g.poly([lt0.x, lt0.y, lt1.x, lt1.y, lt2.x, lt2.y, lt3.x, lt3.y])
    .fill({ color: 0xa87848 })
    .stroke({ color: ink, width: lw, join: 'round' });

  // Display wares on counter: blue flask, red flask, tied leather pouch
  const f1 = p(9.05, 2.1, cH + 1);
  g.circle(f1.x, f1.y - 3.2 * s, 3.3 * s).fill({ color: 0x38bdf8 }).stroke({ color: 0x1f1712, width: 1.0 * s });
  g.rect(f1.x - 1.3 * s, f1.y - 7.8 * s, 2.6 * s, 2.4 * s).fill({ color: 0x9c6e42 }).stroke({ color: 0x1f1712, width: 0.85 * s });
  const f2 = p(9.35, 2.14, cH + 1);
  g.circle(f2.x, f2.y - 3.0 * s, 3.1 * s).fill({ color: 0xef4444 }).stroke({ color: 0x1f1712, width: 1.0 * s });
  g.rect(f2.x - 1.2 * s, f2.y - 7.4 * s, 2.4 * s, 2.2 * s).fill({ color: 0x9c6e42 }).stroke({ color: 0x1f1712, width: 0.85 * s });
  const f3 = p(9.92, 2.08, cH + 1);
  g.ellipse(f3.x, f3.y - 2.6 * s, 4.4 * s, 3.8 * s).fill({ color: 0xb88852 }).stroke({ color: 0x1f1712, width: 1.0 * s });
  g.poly([f3.x - 2.6 * s, f3.y - 6.0 * s, f3.x + 2.6 * s, f3.y - 6.0 * s, f3.x + 1.4 * s, f3.y - 8.2 * s, f3.x - 1.4 * s, f3.y - 8.2 * s])
    .fill({ color: 0x9c6e42 })
    .stroke({ color: 0x1f1712, width: 0.85 * s });

  // Front timber corner posts + side rail beams connecting front to back
  const postFL0 = p(8.66, 2.34, cH);
  const postFL1 = p(8.66, 2.34, 54);
  const postFR0 = p(10.38, 2.34, cH);
  const postFR1 = p(10.38, 2.34, 54);
  for (const [pf, pb] of [[postFL1, postBL1], [postFR1, postBR1]] as const) {
    g.moveTo(pf.x, pf.y).lineTo(pb.x, pb.y).stroke({ color: 0x1f1712, width: 3.6 * s, cap: 'round' });
    g.moveTo(pf.x, pf.y).lineTo(pb.x, pb.y).stroke({ color: 0x6b4423, width: 2.0 * s, cap: 'round' });
  }
  for (const [pb, pt] of [[postFL0, postFL1], [postFR0, postFR1]] as const) {
    g.moveTo(pb.x, pb.y).lineTo(pt.x, pt.y).stroke({ color: 0x1f1712, width: 4.4 * s, cap: 'round' });
    g.moveTo(pb.x, pb.y).lineTo(pt.x, pt.y).stroke({ color: 0x704926, width: 2.6 * s, cap: 'round' });
  }

  // Pitched striped cloth awning overhead (6 crimson & cream stripes)
  const aFL = p(8.52, 2.46, 52);
  const aFR = p(10.52, 2.46, 52);
  const aBL = p(8.52, 1.50, 68);
  const aBR = p(10.52, 1.50, 68);

  const stripes = 6;
  for (let i = 0; i < stripes; i++) {
    const k0 = i / stripes;
    const k1 = (i + 1) / stripes;
    const x0f = aFL.x + (aFR.x - aFL.x) * k0;
    const y0f = aFL.y + (aFR.y - aFL.y) * k0;
    const x1f = aFL.x + (aFR.x - aFL.x) * k1;
    const y1f = aFL.y + (aFR.y - aFL.y) * k1;
    const x0b = aBL.x + (aBR.x - aBL.x) * k0;
    const y0b = aBL.y + (aBR.y - aBL.y) * k0;
    const x1b = aBL.x + (aBR.x - aBL.x) * k1;
    const y1b = aBL.y + (aBR.y - aBL.y) * k1;
    const col = i % 2 === 0 ? 0xa83830 : 0xede0c4;
    g.poly([x0f, y0f, x1f, y1f, x1b, y1b, x0b, y0b]).fill({ color: col });
    // Shallow neat scalloped valance along front edge
    g.poly([x0f, y0f, x1f, y1f, x1f, y1f + 3.2 * s, (x0f + x1f) / 2, (y0f + y1f) / 2 + 4.5 * s, x0f, y0f + 3.2 * s])
      .fill({ color: col })
      .stroke({ color: ink, width: 0.8 * s });
  }
  g.poly([aFL.x, aFL.y, aFR.x, aFR.y, aBR.x, aBR.y, aBL.x, aBL.y]).stroke({
    color: ink,
    width: lw,
    join: 'round',
  });
}

/**
 * Draws the cutaway indoor Forge stone-and-timber back walls along x=0 and y=0
 * with real 3D wall thickness, masonry courses, pilasters, tool rack, schematic,
 * and 2-course foundation skirt terminating crisply into pure #000000 void.
 */
export function drawForgeInteriorWalls(
  g: Graphics,
  gridW: number,
  gridH: number,
  iso: IsoConfig,
  theme: RendererTheme,
): void {
  const s = iso.tileW / 56;
  const hh = iso.tileH / 2;
  const wallH = 78 * s;
  const wallThick = 0.22;
  const ink = 0x1a120d;

  const p = (gx: number, gy: number, lift = 0) => {
    const pt = gridToScreen({ x: gx, y: gy }, iso);
    return { x: pt.x, y: pt.y - lift * s };
  };

  const leftCorner = p(-0.5, gridH - 0.5);
  const topCorner = p(-0.5, -0.5);
  const rightCorner = p(gridW - 0.5, -0.5);
  const botCorner = p(gridW - 0.5, gridH - 0.5);

  // Outer thickness corners
  const leftOut = p(-0.5 - wallThick, gridH - 0.5);
  const topOut = p(-0.5 - wallThick, -0.5 - wallThick);
  const rightOut = p(gridW - 0.5, -0.5 - wallThick);

  // NW back wall inner face
  g.poly([
    leftCorner.x, leftCorner.y,
    topCorner.x, topCorner.y,
    topCorner.x, topCorner.y - wallH,
    leftCorner.x, leftCorner.y - wallH,
  ])
    .fill({ color: hexNum(theme.wallSide) })
    .stroke({ color: ink, width: 1.35 * s, join: 'round' });

  // NE back wall inner face
  g.poly([
    topCorner.x, topCorner.y,
    rightCorner.x, rightCorner.y,
    rightCorner.x, rightCorner.y - wallH,
    topCorner.x, topCorner.y - wallH,
  ])
    .fill({ color: hexNum(theme.wallSideDark) })
    .stroke({ color: ink, width: 1.35 * s, join: 'round' });

  // Stone wainscot lower band along both walls
  const wainscotH = 22 * s;
  g.poly([
    leftCorner.x, leftCorner.y,
    topCorner.x, topCorner.y,
    topCorner.x, topCorner.y - wainscotH,
    leftCorner.x, leftCorner.y - wainscotH,
  ]).fill({ color: 0x3b312b, alpha: 0.9 });
  g.poly([
    topCorner.x, topCorner.y,
    rightCorner.x, rightCorner.y,
    rightCorner.x, rightCorner.y - wainscotH,
    topCorner.x, topCorner.y - wainscotH,
  ]).fill({ color: 0x2b231e, alpha: 0.9 });

  // Recessed stone masonry course lines inside wall bays
  for (const ch of [12, 22, 38, 54]) {
    const ly = ch * s;
    g.moveTo(leftCorner.x, leftCorner.y - ly).lineTo(topCorner.x, topCorner.y - ly).stroke({
      color: 0x231b17,
      width: 1.2 * s,
      alpha: 0.55,
    });
    g.moveTo(topCorner.x, topCorner.y - ly).lineTo(rightCorner.x, rightCorner.y - ly).stroke({
      color: 0x1a1410,
      width: 1.2 * s,
      alpha: 0.55,
    });
  }

  // Timber pilasters with angled upper corbel brackets along both walls
  for (let i = 0; i <= gridH; i += 2) {
    const k = i / gridH;
    const px = leftCorner.x + (topCorner.x - leftCorner.x) * k;
    const py = leftCorner.y + (topCorner.y - leftCorner.y) * k;
    g.moveTo(px, py).lineTo(px, py - wallH).stroke({ color: 0x24170e, width: 8 * s });
    g.moveTo(px, py).lineTo(px, py - wallH).stroke({ color: 0x4a321e, width: 5 * s });
    if (i > 0 && i < gridH) {
      g.moveTo(px, py - wallH + 14 * s).lineTo(px + 8 * s, py - wallH + 4 * s).stroke({ color: 0x3b2616, width: 3 * s });
    }
  }
  for (let i = 0; i <= gridW; i += 2) {
    const k = i / gridW;
    const px = topCorner.x + (rightCorner.x - topCorner.x) * k;
    const py = topCorner.y + (rightCorner.y - topCorner.y) * k;
    g.moveTo(px, py).lineTo(px, py - wallH).stroke({ color: 0x1f140c, width: 8 * s });
    g.moveTo(px, py).lineTo(px, py - wallH).stroke({ color: 0x3d2817, width: 5 * s });
    if (i > 0 && i < gridW) {
      g.moveTo(px, py - wallH + 14 * s).lineTo(px - 8 * s, py - wallH + 4 * s).stroke({ color: 0x2f1e12, width: 3 * s });
    }
  }

  // 3D isometric wall top ledges (gives real solid thickness)
  g.poly([
    leftCorner.x, leftCorner.y - wallH,
    topCorner.x, topCorner.y - wallH,
    topOut.x, topOut.y - wallH,
    leftOut.x, leftOut.y - wallH,
  ])
    .fill({ color: 0x6e5136 })
    .stroke({ color: ink, width: 1.25 * s, join: 'round' });
  g.poly([
    topCorner.x, topCorner.y - wallH,
    rightCorner.x, rightCorner.y - wallH,
    rightOut.x, rightOut.y - wallH,
    topOut.x, topOut.y - wallH,
  ])
    .fill({ color: 0x573f29 })
    .stroke({ color: ink, width: 1.25 * s, join: 'round' });

  // Solid vertical wall end-caps terminating crisply into void
  g.poly([
    leftOut.x, leftOut.y,
    leftCorner.x, leftCorner.y,
    leftCorner.x, leftCorner.y - wallH,
    leftOut.x, leftOut.y - wallH,
  ])
    .fill({ color: 0x2d231d })
    .stroke({ color: ink, width: 1.25 * s, join: 'round' });
  g.poly([
    rightCorner.x, rightCorner.y,
    rightOut.x, rightOut.y,
    rightOut.x, rightOut.y - wallH,
    rightCorner.x, rightCorner.y - wallH,
  ])
    .fill({ color: 0x241c17 })
    .stroke({ color: ink, width: 1.25 * s, join: 'round' });

  // Hanging iron smithing tools on NW wall (between x=-0.5, y=4..6)
  const tr = p(-0.46, 5.2, 48);
  g.moveTo(tr.x - 10 * s, tr.y + 5 * s).lineTo(tr.x + 12 * s, tr.y - 6 * s).stroke({ color: 0x22262b, width: 2.6 * s });
  // Tongs
  g.moveTo(tr.x - 4 * s, tr.y + 2 * s).lineTo(tr.x - 4 * s, tr.y + 18 * s).stroke({ color: 0x4b5563, width: 2 * s });
  g.moveTo(tr.x - 1 * s, tr.y + 1 * s).lineTo(tr.x - 1 * s, tr.y + 17 * s).stroke({ color: 0x4b5563, width: 2 * s });
  // Hammer
  g.moveTo(tr.x + 6 * s, tr.y - 2 * s).lineTo(tr.x + 6 * s, tr.y + 14 * s).stroke({ color: 0x6e4f28, width: 2.2 * s });
  g.roundRect(tr.x + 2 * s, tr.y + 12 * s, 8 * s, 5 * s, 1 * s).fill({ color: 0x64748b }).stroke({ color: ink, width: 1 * s });

  // Hanging heater shield mounted flush on NE back wall
  const wp = (du: number, dv: number) => p(5.0 + du, -0.46, 46 + dv);
  const sPts = (k: number) => [
    wp(-0.34 * k, 14 * k),
    wp(0.34 * k, 14 * k),
    wp(0.34 * k, -2 * k),
    wp(0, -16 * k),
    wp(-0.34 * k, -2 * k),
  ];
  const outer = sPts(1);
  g.poly(outer.flatMap((pt) => [pt.x, pt.y]))
    .fill({ color: 0x475569 })
    .stroke({ color: ink, width: 1.1 * s, join: 'round' });
  const inner = sPts(0.8);
  g.poly(inner.flatMap((pt) => [pt.x, pt.y]))
    .fill({ color: 0x8f312b })
    .stroke({ color: ink, width: 0.85 * s, join: 'round' });
  const stTop = wp(0, 11.2);
  const stBot = wp(0, -12.8);
  g.moveTo(stTop.x, stTop.y).lineTo(stBot.x, stBot.y).stroke({ color: 0x64748b, width: 3.2 * s });
  const boss = wp(0, 1.5);
  g.circle(boss.x, boss.y, 3.0 * s).fill({ color: 0x94a3b8 }).stroke({ color: ink, width: 0.9 * s });

  // Proper iron wall-brazier sconces with flame tongues
  for (const sc of [{ x: 3.2, y: -0.42 }, { x: 7.1, y: -0.42 }, { x: -0.42, y: 3.1 }]) {
    const pt = p(sc.x, sc.y, 34);
    g.poly([pt.x - 4 * s, pt.y + 4 * s, pt.x + 4 * s, pt.y + 4 * s, pt.x + 2 * s, pt.y + 10 * s, pt.x - 2 * s, pt.y + 10 * s])
      .fill({ color: 0x2c333a })
      .stroke({ color: ink, width: 0.9 * s });
    g.poly([pt.x - 4.5 * s, pt.y + 3 * s, pt.x, pt.y - 7 * s, pt.x + 4.5 * s, pt.y + 3 * s]).fill({ color: 0xff6b2b });
    g.poly([pt.x - 2.3 * s, pt.y + 3 * s, pt.x, pt.y - 3 * s, pt.x + 2.3 * s, pt.y + 3 * s]).fill({ color: 0xffe066 });
  }

  // 2-course bevelled stone block foundation skirt along the front cutaway edges
  const slabH = Math.round(hh * 0.68);
  g.poly([
    leftCorner.x, leftCorner.y,
    botCorner.x, botCorner.y,
    botCorner.x, botCorner.y + slabH,
    leftCorner.x, leftCorner.y + slabH,
  ])
    .fill({ color: 0x352b25 })
    .stroke({ color: ink, width: 1.2 * s });
  g.poly([
    botCorner.x, botCorner.y,
    rightCorner.x, rightCorner.y,
    rightCorner.x, rightCorner.y + slabH,
    botCorner.x, botCorner.y + slabH,
  ])
    .fill({ color: 0x221b17 })
    .stroke({ color: ink, width: 1.2 * s });
  // Mid course horizontal seam + vertical block joints
  g.moveTo(leftCorner.x, leftCorner.y + slabH * 0.5)
    .lineTo(botCorner.x, botCorner.y + slabH * 0.5)
    .lineTo(rightCorner.x, rightCorner.y + slabH * 0.5)
    .stroke({ color: 0x16110e, width: 1.2 * s, alpha: 0.7 });
  for (let i = 1; i < gridW; i++) {
    const k = i / gridW;
    const lx = leftCorner.x + (botCorner.x - leftCorner.x) * k;
    const ly = leftCorner.y + (botCorner.y - leftCorner.y) * k;
    g.moveTo(lx, ly).lineTo(lx, ly + slabH).stroke({ color: 0x16110e, width: 1.1 * s, alpha: 0.5 });
    const rx = botCorner.x + (rightCorner.x - botCorner.x) * k;
    const ry = botCorner.y + (rightCorner.y - botCorner.y) * k;
    g.moveTo(rx, ry).lineTo(rx, ry + slabH).stroke({ color: 0x120d0a, width: 1.1 * s, alpha: 0.5 });
  }
}

/**
 * Draws the flush central 2×2 molten ember floor grate inside the Forge
 * across (x = 3..4, y = 3..4) so units walk cleanly over the glowing iron lattice.
 */
export function drawForgeFloorGrate(g: Graphics, iso: IsoConfig): void {
  const s = iso.tileW / 56;
  const p = (gx: number, gy: number) => gridToScreen({ x: gx, y: gy }, iso);
  const ink = 0x1a120d;

  const oT = p(2.65, 2.65);
  const oR = p(4.35, 2.65);
  const oB = p(4.35, 4.35);
  const oL = p(2.65, 4.35);

  const iT = p(2.85, 2.85);
  const iR = p(4.15, 2.85);
  const iB = p(4.15, 4.15);
  const iL = p(2.85, 4.15);

  // Outer bolted bronze-iron frame
  g.poly([oT.x, oT.y, oR.x, oR.y, oB.x, oB.y, oL.x, oL.y])
    .fill({ color: 0x4a392d })
    .stroke({ color: ink, width: 1.1 * s });

  // Recessed glowing molten bed
  g.poly([iT.x, iT.y, iR.x, iR.y, iB.x, iB.y, iL.x, iL.y])
    .fill({ color: 0x7c1d12 })
    .stroke({ color: 0x1f140e, width: 1.4 * s });
  const cMid = p(3.5, 3.5);
  g.ellipse(cMid.x, cMid.y, iso.tileW * 0.62, iso.tileH * 0.56).fill({ color: 0xea580c, alpha: 0.85 });
  g.ellipse(cMid.x, cMid.y, iso.tileW * 0.38, iso.tileH * 0.34).fill({ color: 0xfbbf24, alpha: 0.78 });

  // Riveted iron lattice bars crossing the molten grate
  for (let i = 1; i <= 4; i++) {
    const k = i / 5;
    const ax = iT.x + (iL.x - iT.x) * k;
    const ay = iT.y + (iL.y - iT.y) * k;
    const bx = iR.x + (iB.x - iR.x) * k;
    const by = iR.y + (iB.y - iR.y) * k;
    g.moveTo(ax, ay).lineTo(bx, by).stroke({ color: 0x2a2420, width: 3.2 * s });

    const cx = iT.x + (iR.x - iT.x) * k;
    const cy = iT.y + (iR.y - iT.y) * k;
    const dx = iL.x + (iB.x - iL.x) * k;
    const dy = iL.y + (iB.y - iL.y) * k;
    g.moveTo(cx, cy).lineTo(dx, dy).stroke({ color: 0x3b332d, width: 2.6 * s });
  }

  // Corner bolts on frame
  for (const bp of [p(2.75, 2.75), p(4.25, 2.75), p(4.25, 4.25), p(2.75, 4.25)]) {
    g.circle(bp.x, bp.y, 1.8 * s).fill({ color: 0x94a3b8 }).stroke({ color: ink, width: 0.9 * s });
  }
}

/**
 * Draws the domed iron-banded blast furnace with open molten crucible and
 * compact isometric wooden coal bin occupying (0..1, 0..1) and (2, 0).
 */
export function drawForgeSmelter(g: Graphics, iso: IsoConfig, time: number): void {
  const s = iso.tileW / 56;
  const p = (gx: number, gy: number, lift = 0) => {
    const pt = gridToScreen({ x: gx, y: gy }, iso);
    return { x: pt.x, y: pt.y - lift * s };
  };
  const ink = 0x1a120d;
  const glow = 0.82 + Math.sin(time * 5.2) * 0.16;

  // Compact 2:1 isometric open wooden coal bin at (2, 0)
  const bH = 14;
  const cbSW = p(1.62, 0.34, 0);
  const cbF = p(2.38, 0.34, 0);
  const cbSE = p(2.38, -0.34, 0);
  const ctSW = p(1.62, 0.34, bH);
  const ctF = p(2.38, 0.34, bH);
  const ctSE = p(2.38, -0.34, bH);
  const ctN = p(1.62, -0.34, bH);
  // SW & SE outer plank walls
  g.poly([cbSW.x, cbSW.y, cbF.x, cbF.y, ctF.x, ctF.y, ctSW.x, ctSW.y])
    .fill({ color: 0x6b472a })
    .stroke({ color: ink, width: 1.05 * s, join: 'round' });
  g.poly([cbF.x, cbF.y, cbSE.x, cbSE.y, ctSE.x, ctSE.y, ctF.x, ctF.y])
    .fill({ color: 0x4d321c })
    .stroke({ color: ink, width: 1.05 * s, join: 'round' });
  for (const h of [5, 10]) {
    const a = p(1.62, 0.34, h);
    const b = p(2.38, 0.34, h);
    const c = p(2.38, -0.34, h);
    g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: 0x3b2515, width: 0.9 * s });
    g.moveTo(b.x, b.y).lineTo(c.x, c.y).stroke({ color: 0x2b1a0e, width: 0.9 * s });
  }
  // Open dark interior & faceted charcoal mound
  g.poly([ctSW.x, ctSW.y, ctF.x, ctF.y, ctSE.x, ctSE.y, ctN.x, ctN.y])
    .fill({ color: 0x1b1d21 })
    .stroke({ color: ink, width: 1.0 * s });
  const cm = p(2.0, 0.0, bH + 1);
  g.poly([
    cm.x - 13 * s, cm.y + 1 * s,
    cm.x - 8 * s, cm.y - 6 * s,
    cm.x + 1 * s, cm.y - 8 * s,
    cm.x + 9 * s, cm.y - 5 * s,
    cm.x + 13 * s, cm.y + 1 * s,
    cm.x + 2 * s, cm.y + 6 * s,
    cm.x - 9 * s, cm.y + 4 * s,
  ])
    .fill({ color: 0x282a30 })
    .stroke({ color: ink, width: 0.9 * s, join: 'round' });
  g.poly([cm.x - 7 * s, cm.y - 2 * s, cm.x - 1 * s, cm.y - 7 * s, cm.x + 4 * s, cm.y - 3 * s, cm.x - 2 * s, cm.y + 1 * s])
    .fill({ color: 0x383b42 });
  g.circle(cm.x - 4 * s, cm.y + 1 * s, 1.9 * s).fill({ color: 0xff7a1f, alpha: glow });
  g.circle(cm.x + 4 * s, cm.y - 1 * s, 1.6 * s).fill({ color: 0xffb347, alpha: glow });
  g.circle(cm.x + 1 * s, cm.y + 2.5 * s, 1.4 * s).fill({ color: 0xff6a1a, alpha: glow });
  // 4 short wooden corner posts
  for (const [px, py] of [[1.62, 0.34], [2.38, 0.34], [2.38, -0.34], [1.62, -0.34]] as const) {
    const pb = p(px, py, 0);
    const pt = p(px, py, bH + 2);
    g.moveTo(pb.x, pb.y).lineTo(pt.x, pt.y).stroke({ color: 0x1f1712, width: 3.4 * s });
    g.moveTo(pb.x, pb.y).lineTo(pt.x, pt.y).stroke({ color: 0x7d532d, width: 1.8 * s });
  }

  // Smooth curved domed iron-banded blast furnace centered inside (0..1, 0..1)
  const fc = p(0.65, 0.72, 0);

  // Collared cylindrical smokestack rising from back-right top
  const stX = fc.x + 11 * s;
  const stTopY = fc.y - 70 * s;
  const stW = 10 * s;
  g.rect(stX - stW * 0.5, stTopY, stW, 28 * s).fill({ color: 0x525a66 });
  g.rect(stX, stTopY, stW * 0.5, 28 * s).fill({ color: 0x363d47 });
  g.rect(stX - stW * 0.5, stTopY, stW, 28 * s).stroke({ color: ink, width: 1.15 * s, join: 'round' });
  // Flared top collar ring & dark recessed flue
  g.roundRect(stX - stW * 0.65, stTopY - 2 * s, stW * 1.3, 4.5 * s, 1.5 * s)
    .fill({ color: 0x5c6673 })
    .stroke({ color: ink, width: 1.0 * s });
  g.ellipse(stX, stTopY - 1.5 * s, stW * 0.52, 2.2 * s)
    .fill({ color: 0x1f2329 })
    .stroke({ color: ink, width: 0.9 * s });

  // Smooth curved dome body with curved elliptical base
  const dBaseY = fc.y + 1 * s;
  const dTopY = fc.y - 47 * s;
  const dBaseR = 24 * s;
  const dBellyR = 28 * s;
  const dTopR = 17.5 * s;

  // Lit left + full dome silhouette
  g.moveTo(fc.x - dTopR, dTopY)
    .quadraticCurveTo(fc.x - dBellyR, fc.y - 30 * s, fc.x - dBaseR, dBaseY)
    .quadraticCurveTo(fc.x, dBaseY + 12 * s, fc.x + dBaseR, dBaseY)
    .quadraticCurveTo(fc.x + dBellyR, fc.y - 30 * s, fc.x + dTopR, dTopY)
    .closePath()
    .fill({ color: 0x634c3f });

  // Shaded right hemisphere (drawn inside before outer outline)
  g.moveTo(fc.x + 2 * s, dTopY)
    .lineTo(fc.x + 2 * s, dBaseY + 6 * s)
    .quadraticCurveTo(fc.x + dBaseR * 0.65, dBaseY + 6 * s, fc.x + dBaseR, dBaseY)
    .quadraticCurveTo(fc.x + dBellyR, fc.y - 30 * s, fc.x + dTopR, dTopY)
    .closePath()
    .fill({ color: 0x45342a });

  // Warm rim highlight on upper-left dome shoulder
  g.moveTo(fc.x - dTopR + 2 * s, dTopY + 3 * s)
    .quadraticCurveTo(fc.x - dBellyR + 4 * s, fc.y - 32 * s, fc.x - dBaseR + 6 * s, fc.y - 24 * s)
    .stroke({ color: 0x785d4e, width: 3.2 * s, cap: 'round', alpha: 0.72 });

  // Outer dome ink outline drawn last so right shade never covers it
  g.moveTo(fc.x - dTopR, dTopY)
    .quadraticCurveTo(fc.x - dBellyR, fc.y - 30 * s, fc.x - dBaseR, dBaseY)
    .quadraticCurveTo(fc.x, dBaseY + 12 * s, fc.x + dBaseR, dBaseY)
    .quadraticCurveTo(fc.x + dBellyR, fc.y - 30 * s, fc.x + dTopR, dTopY)
    .stroke({ color: ink, width: 1.25 * s, join: 'round' });

  // Curved 3D iron belly band bowing downward across the waist
  const bandY = fc.y - 27 * s;
  const bandH = 6.5 * s;
  const bandR = 26.8 * s;
  const bow = 6 * s;
  g.moveTo(fc.x - bandR, bandY)
    .quadraticCurveTo(fc.x, bandY + bow, fc.x + bandR, bandY)
    .lineTo(fc.x + bandR * 0.99, bandY + bandH)
    .quadraticCurveTo(fc.x, bandY + bandH + bow, fc.x - bandR * 0.99, bandY + bandH)
    .closePath()
    .fill({ color: 0x3d444f })
    .stroke({ color: ink, width: 1.15 * s, join: 'round' });
  // Lighter upper highlight stroke on iron band
  g.moveTo(fc.x - bandR + 1.5 * s, bandY + 1.2 * s)
    .quadraticCurveTo(fc.x, bandY + bow + 1.2 * s, fc.x + bandR - 1.5 * s, bandY + 1.2 * s)
    .stroke({ color: 0x636d7d, width: 1.4 * s, cap: 'round' });
  // 4 small iron rivets along curved band
  for (const t of [-0.66, -0.24, 0.22, 0.64]) {
    const rx = fc.x + bandR * t;
    const ry = bandY + bandH * 0.52 + bow * (1 - t * t) * 0.52;
    g.circle(rx, ry, 1.15 * s).fill({ color: 0x7c8696 }).stroke({ color: ink, width: 0.6 * s });
  }

  // Double-rimmed molten crucible top
  g.ellipse(fc.x, dTopY, 19.5 * s, 9.5 * s)
    .fill({ color: 0x544137 })
    .stroke({ color: ink, width: 1.2 * s });
  g.ellipse(fc.x, dTopY - 0.8 * s, 17.2 * s, 8.0 * s)
    .fill({ color: 0x6e5648 })
    .stroke({ color: ink, width: 0.95 * s });
  g.ellipse(fc.x, dTopY, 14.5 * s, 6.4 * s)
    .fill({ color: 0x2b1f18 });
  g.ellipse(fc.x, dTopY + 0.4 * s, 13.5 * s, 5.8 * s).fill({ color: 0xe86a17, alpha: glow });
  g.ellipse(fc.x - 1 * s, dTopY, 10.5 * s, 4.4 * s).fill({ color: 0xff9924, alpha: glow });
  g.ellipse(fc.x - 3 * s, dTopY - 0.6 * s, 6.2 * s, 2.4 * s).fill({ color: 0xffe066, alpha: glow });

  // 3D recessed arched firebox mouth aligned flush to dome's curved base
  const fx = fc.x + 8 * s;
  const fMidY = fc.y - 7.5 * s;
  const fTopY = fc.y - 16.5 * s;
  const baseYAt = (x: number) => {
    const u = (x - fc.x) / dBaseR;
    return dBaseY + 6 * s * (1 - u * u);
  };
  const fMidBotY = baseYAt(fx) + 0.8 * s;
  // Thick iron arch frame
  g.moveTo(fx - 10.5 * s, baseYAt(fx - 10.5 * s))
    .lineTo(fx - 10.5 * s, fMidY)
    .quadraticCurveTo(fx - 10 * s, fTopY, fx, fTopY)
    .quadraticCurveTo(fx + 10 * s, fTopY, fx + 10.5 * s, fMidY)
    .lineTo(fx + 10.5 * s, baseYAt(fx + 10.5 * s))
    .quadraticCurveTo(fx, fMidBotY, fx - 10.5 * s, baseYAt(fx - 10.5 * s))
    .closePath()
    .fill({ color: 0x444b57 })
    .stroke({ color: ink, width: 1.15 * s, join: 'round' });
  // Recessed inner depth reveal on left jamb
  g.moveTo(fx - 8 * s, baseYAt(fx - 8 * s))
    .lineTo(fx - 8 * s, fMidY)
    .quadraticCurveTo(fx - 7.6 * s, fTopY + 2.5 * s, fx, fTopY + 2.5 * s)
    .quadraticCurveTo(fx + 7.6 * s, fTopY + 2.5 * s, fx + 8 * s, fMidY)
    .lineTo(fx + 8 * s, baseYAt(fx + 8 * s))
    .quadraticCurveTo(fx, fMidBotY, fx - 8 * s, baseYAt(fx - 8 * s))
    .closePath()
    .fill({ color: 0x2c313a });
  // Layered molten glow & curved flame tongue inside arch
  g.moveTo(fx - 5.2 * s, baseYAt(fx - 5.2 * s))
    .lineTo(fx - 5.2 * s, fMidY + 0.5 * s)
    .quadraticCurveTo(fx - 5 * s, fTopY + 4.2 * s, fx + 0.8 * s, fTopY + 4.2 * s)
    .quadraticCurveTo(fx + 7.2 * s, fTopY + 4.2 * s, fx + 7.6 * s, fMidY)
    .lineTo(fx + 7.6 * s, baseYAt(fx + 7.6 * s))
    .quadraticCurveTo(fx + 1.2 * s, fMidBotY, fx - 5.2 * s, baseYAt(fx - 5.2 * s))
    .closePath()
    .fill({ color: 0xc23b16, alpha: glow });
  g.moveTo(fx - 3.6 * s, baseYAt(fx - 3.6 * s))
    .lineTo(fx - 3.6 * s, fMidY + 2 * s)
    .quadraticCurveTo(fx + 1.2 * s, fTopY + 5.8 * s, fx + 5.8 * s, fMidY + 2 * s)
    .lineTo(fx + 5.8 * s, baseYAt(fx + 5.8 * s))
    .quadraticCurveTo(fx + 1.1 * s, fMidBotY, fx - 3.6 * s, baseYAt(fx - 3.6 * s))
    .closePath()
    .fill({ color: 0xff7f24, alpha: glow });
  g.moveTo(fx - 1.5 * s, baseYAt(fx - 1.5 * s))
    .quadraticCurveTo(fx + 1.0 * s, fTopY + 7.5 * s, fx + 4.0 * s, baseYAt(fx + 4.0 * s))
    .quadraticCurveTo(fx + 1.25 * s, fMidBotY, fx - 1.5 * s, baseYAt(fx - 1.5 * s))
    .closePath()
    .fill({ color: 0xffd94a, alpha: glow });
  // Subtle curved glowing hearth floor lip
  g.moveTo(fx - 10.5 * s, baseYAt(fx - 10.5 * s))
    .quadraticCurveTo(fx, fMidBotY, fx + 10.5 * s, baseYAt(fx + 10.5 * s))
    .stroke({ color: 0xff9924, width: 1.6 * s, cap: 'round', alpha: glow * 0.72 });
}

export type ForgePropKind = 'brazier' | 'ingot_table' | 'weapon_rack' | 'workbench' | 'quench_barrel';

/**
 * Draws the Forge gear anvil natively as crisp PixiJS vector geometry on a
 * cylindrical oak chopping stump, with optional golden hover highlight.
 */
export function drawForgeAnvil(
  g: Graphics,
  pos: { x: number; y: number },
  iso: IsoConfig,
  hovered: boolean,
): void {
  const s = iso.tileW / 56;
  const c = gridToScreen(pos, iso);
  const outline = hovered ? 0xfde047 : 0x1a120d;
  const lw = (hovered ? 1.9 : 1.2) * s;

  if (hovered) {
    g.ellipse(c.x, c.y - 14 * s, 26 * s, 18 * s).fill({ color: 0xfde047, alpha: 0.38 });
  }

  // Cylindrical round oak chopping stump
  const rx = 13 * s;
  const ry = 6 * s;
  const topY = c.y - 10 * s;
  const botY = c.y - 2 * s;
  // Lit left half + full silhouette
  g.moveTo(c.x - rx, topY)
    .lineTo(c.x - rx, botY)
    .quadraticCurveTo(c.x, botY + ry * 1.6, c.x + rx, botY)
    .lineTo(c.x + rx, topY)
    .closePath()
    .fill({ color: hovered ? 0x8a5d36 : 0x754c29 });
  // Shaded right half drawn inside before outer stroke
  g.moveTo(c.x, topY)
    .lineTo(c.x, botY + ry * 0.8)
    .quadraticCurveTo(c.x + rx * 0.65, botY + ry * 0.72, c.x + rx, botY)
    .lineTo(c.x + rx, topY)
    .closePath()
    .fill({ color: hovered ? 0x6b4524 : 0x57361b });
  g.moveTo(c.x - rx, topY)
    .lineTo(c.x - rx, botY)
    .quadraticCurveTo(c.x, botY + ry * 1.6, c.x + rx, botY)
    .lineTo(c.x + rx, topY)
    .stroke({ color: outline, width: lw, join: 'round' });
  // Cut-wood top ellipse
  g.ellipse(c.x, topY, rx, ry)
    .fill({ color: hovered ? 0xb88855 : 0xa67746 })
    .stroke({ color: outline, width: lw });

  // Isometric dark-iron anvil seated on stump
  g.poly([
    c.x - 19 * s, c.y - 22 * s,
    c.x - 9 * s, c.y - 24 * s,
    c.x + 15 * s, c.y - 24 * s,
    c.x + 12 * s, c.y - 19 * s,
    c.x + 8 * s, c.y - 17 * s,
    c.x + 10 * s, c.y - 10 * s,
    c.x - 8 * s, c.y - 10 * s,
    c.x - 6 * s, c.y - 17 * s,
    c.x - 12 * s, c.y - 19 * s,
  ])
    .fill({ color: hovered ? 0x5d6675 : 0x4a515e })
    .stroke({ color: outline, width: lw, join: 'round' });
  // Angled flat steel top face
  g.poly([
    c.x - 9 * s, c.y - 24 * s,
    c.x + 15 * s, c.y - 24 * s,
    c.x + 10 * s, c.y - 28 * s,
    c.x - 10 * s, c.y - 28 * s,
  ])
    .fill({ color: hovered ? 0x99a3b3 : 0x7c8696 })
    .stroke({ color: outline, width: lw, join: 'round' });

  // Small blacksmith hammer resting across top face
  g.moveTo(c.x - 6 * s, c.y - 26 * s).lineTo(c.x + 8 * s, c.y - 26 * s)
    .stroke({ color: outline, width: 3.4 * s, cap: 'round' });
  g.moveTo(c.x - 6 * s, c.y - 26 * s).lineTo(c.x + 8 * s, c.y - 26 * s)
    .stroke({ color: 0x6e4726, width: 1.8 * s, cap: 'butt' });
  g.roundRect(c.x - 8 * s, c.y - 30 * s, 6 * s, 7.5 * s, 1 * s)
    .fill({ color: 0x3f4754 })
    .stroke({ color: outline, width: (hovered ? 1.4 : 1.0) * s });
}

/**
 * Draws an individual 1×1 perimeter workshop prop inside the Forge,
 * intended to be depth-sorted at its exact grid tile `x + y`.
 */
export function drawForgePerimeterProp(
  g: Graphics,
  kind: ForgePropKind,
  pos: { x: number; y: number },
  iso: IsoConfig,
  time: number,
): void {
  const s = iso.tileW / 56;
  const c = gridToScreen(pos, iso);
  const ink = 0x1a120d;
  const glow = 0.8 + Math.sin(time * 5.8 + pos.x) * 0.16;
  const p = (dx: number, dy: number, lift = 0) => {
    const pt = gridToScreen({ x: pos.x + dx, y: pos.y + dy }, iso);
    return { x: pt.x, y: pt.y - lift * s };
  };

  if (kind === 'brazier') {
    // Iron tripod stand & flaming coal bowl
    g.moveTo(c.x - 10 * s, c.y + 2 * s).lineTo(c.x - 4 * s, c.y - 14 * s).stroke({ color: 0x2c333a, width: 3 * s });
    g.moveTo(c.x + 10 * s, c.y + 2 * s).lineTo(c.x + 4 * s, c.y - 14 * s).stroke({ color: 0x2c333a, width: 3 * s });
    g.moveTo(c.x, c.y + 5 * s).lineTo(c.x, c.y - 14 * s).stroke({ color: 0x2c333a, width: 3 * s });
    g.ellipse(c.x, c.y - 15 * s, 14 * s, 7 * s).fill({ color: 0x374151 }).stroke({ color: ink, width: 1.1 * s });
    g.ellipse(c.x, c.y - 16 * s, 10 * s, 4.8 * s).fill({ color: 0xc92a2a });
    g.poly([c.x - 7 * s, c.y - 16 * s, c.x, c.y - 34 * s, c.x + 7 * s, c.y - 16 * s]).fill({ color: 0xff6b2b, alpha: glow });
    g.poly([c.x - 3.5 * s, c.y - 16 * s, c.x, c.y - 26 * s, c.x + 3.5 * s, c.y - 16 * s]).fill({ color: 0xffe066, alpha: glow });
  } else if (kind === 'ingot_table') {
    // 2:1 isometric smithing table aligned along NE wall (y = 0)
    const tH = 17;
    // Lower stretcher rail & 4 square timber legs
    const sL = p(-0.36, 0.16, 5);
    const sR = p(0.36, 0.16, 5);
    g.moveTo(sL.x, sL.y).lineTo(sR.x, sR.y).stroke({ color: ink, width: 3.4 * s });
    g.moveTo(sL.x, sL.y).lineTo(sR.x, sR.y).stroke({ color: 0x54361b, width: 1.8 * s });
    for (const [lx, ly] of [[-0.36, -0.18], [0.36, -0.18], [-0.36, 0.18], [0.36, 0.18]] as const) {
      const lb = p(lx, ly, 0);
      const lt = p(lx, ly, tH);
      g.rect(lb.x - 1.8 * s, lt.y, 3.6 * s, lb.y - lt.y)
        .fill({ color: 0x5e3c1f })
        .stroke({ color: ink, width: 1.0 * s });
    }
    // Beveled oak tabletop + SW/SE aprons
    const a0 = p(-0.42, 0.24, tH - 3);
    const a1 = p(0.42, 0.24, tH - 3);
    const a2 = p(0.42, -0.24, tH - 3);
    const t0 = p(-0.42, 0.24, tH);
    const t1 = p(0.42, 0.24, tH);
    const t2 = p(0.42, -0.24, tH);
    const t3 = p(-0.42, -0.24, tH);
    g.poly([a0.x, a0.y, a1.x, a1.y, t1.x, t1.y, t0.x, t0.y])
      .fill({ color: 0x734c28 })
      .stroke({ color: ink, width: 1.0 * s, join: 'round' });
    g.poly([a1.x, a1.y, a2.x, a2.y, t2.x, t2.y, t1.x, t1.y])
      .fill({ color: 0x54361b })
      .stroke({ color: ink, width: 1.0 * s, join: 'round' });
    g.poly([t0.x, t0.y, t1.x, t1.y, t2.x, t2.y, t3.x, t3.y])
      .fill({ color: 0x96683c })
      .stroke({ color: ink, width: 1.05 * s, join: 'round' });
    // Pyramid stack of 3 isometric gold-bronze ingots
    const drawIngot = (gx: number, gy: number, gz: number) => {
      const i0 = p(gx - 0.11, gy + 0.06, gz);
      const i1 = p(gx + 0.11, gy + 0.06, gz);
      const i2 = p(gx + 0.11, gy - 0.06, gz);
      const u0 = p(gx - 0.09, gy + 0.05, gz + 4);
      const u1 = p(gx + 0.09, gy + 0.05, gz + 4);
      const u2 = p(gx + 0.09, gy - 0.05, gz + 4);
      const u3 = p(gx - 0.09, gy - 0.05, gz + 4);
      g.poly([i0.x, i0.y, i1.x, i1.y, u1.x, u1.y, u0.x, u0.y]).fill({ color: 0xd4943a }).stroke({ color: ink, width: 0.8 * s });
      g.poly([i1.x, i1.y, i2.x, i2.y, u2.x, u2.y, u1.x, u1.y]).fill({ color: 0xa66d22 }).stroke({ color: ink, width: 0.8 * s });
      g.poly([u0.x, u0.y, u1.x, u1.y, u2.x, u2.y, u3.x, u3.y]).fill({ color: 0xf0b854 }).stroke({ color: ink, width: 0.8 * s });
    };
    drawIngot(-0.18, -0.02, tH);
    drawIngot(-0.02, 0.04, tH);
    drawIngot(-0.10, 0.01, tH + 4);
    // Crossed iron tongs
    const tg0 = p(0.14, 0.10, tH + 1);
    const tg1 = p(0.32, -0.10, tH + 1);
    const tg2 = p(0.12, -0.08, tH + 1);
    const tg3 = p(0.30, 0.12, tH + 1);
    g.moveTo(tg0.x, tg0.y).lineTo(tg1.x, tg1.y).stroke({ color: 0x475569, width: 2.0 * s, cap: 'round' });
    g.moveTo(tg2.x, tg2.y).lineTo(tg3.x, tg3.y).stroke({ color: 0x475569, width: 2.0 * s, cap: 'round' });
  } else if (kind === 'weapon_rack') {
    // 2:1 isometric timber weapon rack aligned along NW wall (x = 0)
    const r0 = p(-0.12, -0.40, 0);
    const r1 = p(-0.12, 0.40, 0);
    const r2 = p(0.12, 0.40, 0);
    const r3 = p(0.12, -0.40, 0);
    g.poly([r0.x, r0.y, r1.x, r1.y, r2.x, r2.y, r3.x, r3.y])
      .fill({ color: 0x4f321d })
      .stroke({ color: ink, width: 1.0 * s, join: 'round' });
    const postT0 = p(-0.06, -0.36, 30);
    const postT1 = p(-0.06, 0.36, 30);
    const postB0 = p(-0.06, -0.36, 0);
    const postB1 = p(-0.06, 0.36, 0);
    for (const [pb, pt] of [[postB0, postT0], [postB1, postT1]] as const) {
      g.moveTo(pb.x, pb.y).lineTo(pt.x, pt.y).stroke({ color: ink, width: 4.4 * s, cap: 'round' });
      g.moveTo(pb.x, pb.y).lineTo(pt.x, pt.y).stroke({ color: 0x704926, width: 2.6 * s, cap: 'round' });
    }
    const bar0 = p(-0.06, -0.38, 22);
    const bar1 = p(-0.06, 0.38, 22);
    g.moveTo(bar0.x, bar0.y).lineTo(bar1.x, bar1.y).stroke({ color: ink, width: 4.2 * s });
    g.moveTo(bar0.x, bar0.y).lineTo(bar1.x, bar1.y).stroke({ color: 0x704926, width: 2.4 * s });
    // Broadsword
    const sw = p(0.02, -0.22, 2);
    g.poly([sw.x - 2 * s, sw.y, sw.x, sw.y - 26 * s, sw.x + 2 * s, sw.y]).fill({ color: 0x94a3b8 }).stroke({ color: ink, width: 0.9 * s });
    g.moveTo(sw.x - 4.5 * s, sw.y - 24 * s).lineTo(sw.x + 4.5 * s, sw.y - 24 * s).stroke({ color: ink, width: 4.0 * s, cap: 'round' });
    g.moveTo(sw.x - 4.5 * s, sw.y - 24 * s).lineTo(sw.x + 4.5 * s, sw.y - 24 * s).stroke({ color: 0x6e4726, width: 2.0 * s, cap: 'butt' });
    g.moveTo(sw.x, sw.y - 24 * s).lineTo(sw.x, sw.y - 31 * s).stroke({ color: ink, width: 4.0 * s, cap: 'round' });
    g.moveTo(sw.x, sw.y - 24 * s).lineTo(sw.x, sw.y - 31 * s).stroke({ color: 0x6e4726, width: 2.0 * s, cap: 'butt' });
    // Battle axe
    const ax = p(0.02, 0.0, 2);
    g.moveTo(ax.x, ax.y).lineTo(ax.x, ax.y - 34 * s).stroke({ color: ink, width: 4.0 * s, cap: 'round' });
    g.moveTo(ax.x, ax.y).lineTo(ax.x, ax.y - 34 * s).stroke({ color: 0x6e4726, width: 2.0 * s, cap: 'butt' });
    g.poly([ax.x, ax.y - 32 * s, ax.x + 8 * s, ax.y - 35 * s, ax.x + 7 * s, ax.y - 23 * s, ax.x, ax.y - 26 * s])
      .fill({ color: 0x94a3b8 })
      .stroke({ color: ink, width: 0.95 * s, join: 'round' });
    // Spear
    const sp = p(0.02, 0.22, 2);
    g.moveTo(sp.x, sp.y).lineTo(sp.x, sp.y - 36 * s).stroke({ color: ink, width: 4.0 * s, cap: 'round' });
    g.moveTo(sp.x, sp.y).lineTo(sp.x, sp.y - 36 * s).stroke({ color: 0x6e4726, width: 2.0 * s, cap: 'butt' });
    g.poly([sp.x - 2.6 * s, sp.y - 34 * s, sp.x, sp.y - 43 * s, sp.x + 2.6 * s, sp.y - 34 * s])
      .fill({ color: 0x94a3b8 })
      .stroke({ color: ink, width: 0.9 * s });
  } else if (kind === 'workbench') {
    // 2:1 isometric smith's workbench aligned along NW wall (x = 0)
    const tH = 17;
    const sL = p(0.18, -0.36, 5);
    const sR = p(0.18, 0.36, 5);
    g.moveTo(sL.x, sL.y).lineTo(sR.x, sR.y).stroke({ color: ink, width: 3.4 * s });
    g.moveTo(sL.x, sL.y).lineTo(sR.x, sR.y).stroke({ color: 0x54361b, width: 1.8 * s });
    for (const [lx, ly] of [[-0.18, -0.36], [0.18, -0.36], [-0.18, 0.36], [0.18, 0.36]] as const) {
      const lb = p(lx, ly, 0);
      const lt = p(lx, ly, tH);
      g.rect(lb.x - 1.8 * s, lt.y, 3.6 * s, lb.y - lt.y)
        .fill({ color: 0x5e3c1f })
        .stroke({ color: ink, width: 1.0 * s });
    }
    const a0 = p(-0.24, 0.42, tH - 3);
    const a1 = p(0.24, 0.42, tH - 3);
    const a2 = p(0.24, -0.42, tH - 3);
    const t0 = p(-0.24, 0.42, tH);
    const t1 = p(0.24, 0.42, tH);
    const t2 = p(0.24, -0.42, tH);
    const t3 = p(-0.24, -0.42, tH);
    g.poly([a0.x, a0.y, a1.x, a1.y, t1.x, t1.y, t0.x, t0.y])
      .fill({ color: 0x734c28 })
      .stroke({ color: ink, width: 1.0 * s, join: 'round' });
    g.poly([a1.x, a1.y, a2.x, a2.y, t2.x, t2.y, t1.x, t1.y])
      .fill({ color: 0x54361b })
      .stroke({ color: ink, width: 1.0 * s, join: 'round' });
    g.poly([t0.x, t0.y, t1.x, t1.y, t2.x, t2.y, t3.x, t3.y])
      .fill({ color: 0x96683c })
      .stroke({ color: ink, width: 1.05 * s, join: 'round' });
    // Cream parchment blueprint scroll
    const sc0 = p(-0.12, 0.08, tH + 0.5);
    const sc1 = p(0.12, 0.14, tH + 0.5);
    const sc2 = p(0.10, -0.14, tH + 0.5);
    const sc3 = p(-0.14, -0.20, tH + 0.5);
    g.poly([sc0.x, sc0.y, sc1.x, sc1.y, sc2.x, sc2.y, sc3.x, sc3.y])
      .fill({ color: 0xefe3c8 })
      .stroke({ color: ink, width: 0.85 * s });
    // Smith hammer
    const hm = p(-0.02, 0.25, tH + 1);
    g.moveTo(hm.x - 4 * s, hm.y + 3 * s).lineTo(hm.x + 5 * s, hm.y - 3 * s).stroke({ color: 0x5e3c1f, width: 2.0 * s });
    g.roundRect(hm.x - 7 * s, hm.y + 1 * s, 6.5 * s, 4 * s, 1 * s).fill({ color: 0x475569 }).stroke({ color: ink, width: 0.85 * s });
    // Compact dark-iron vise clamped to front edge
    const vs = p(0.20, -0.28, tH + 1);
    g.rect(vs.x - 3.5 * s, vs.y - 6 * s, 7 * s, 7 * s).fill({ color: 0x475569 }).stroke({ color: ink, width: 0.9 * s });
    g.moveTo(vs.x + 3.5 * s, vs.y - 3 * s).lineTo(vs.x + 7 * s, vs.y - 1 * s).stroke({ color: 0x334155, width: 1.8 * s });
  } else {
    // Curved 3D wooden quench barrel with bowed iron hoops & calm teal water
    const topY = c.y - 22 * s;
    const botY = c.y + 3 * s;
    const topR = 11 * s;
    const midR = 14 * s;
    const botR = 10.5 * s;

    // Main barrel body (lit left + full curve)
    g.moveTo(c.x - topR, topY)
      .quadraticCurveTo(c.x - midR, (topY + botY) * 0.5, c.x - botR, botY)
      .quadraticCurveTo(c.x, botY + 7 * s, c.x + botR, botY)
      .quadraticCurveTo(c.x + midR, (topY + botY) * 0.5, c.x + topR, topY)
      .closePath()
      .fill({ color: 0x754c29 });

    // Shaded right half drawn inside before outer stroke
    g.moveTo(c.x + 1 * s, topY)
      .lineTo(c.x + 1 * s, botY + 3.5 * s)
      .quadraticCurveTo(c.x + botR * 0.65, botY + 3.2 * s, c.x + botR, botY)
      .quadraticCurveTo(c.x + midR, (topY + botY) * 0.5, c.x + topR, topY)
      .closePath()
      .fill({ color: 0x57361b });

    // Subtle curved stave seams
    for (const k of [-0.46, 0, 0.46]) {
      g.moveTo(c.x + topR * k, topY)
        .quadraticCurveTo(c.x + midR * k, (topY + botY) * 0.5, c.x + botR * k, botY + (1 - Math.abs(k)) * 3.5 * s)
        .stroke({ color: 0x3b2312, width: 0.85 * s, alpha: 0.68 });
    }

    // Two curved dark-iron hoop bands bowing downward in front
    for (const hy of [c.y - 14.5 * s, c.y - 4.5 * s]) {
      const hr = hy < c.y - 10 * s ? 13.0 * s : 12.6 * s;
      const bow = 4.2 * s;
      const hhBand = 3.2 * s;
      g.moveTo(c.x - hr, hy)
        .quadraticCurveTo(c.x, hy + bow, c.x + hr, hy)
        .lineTo(c.x + hr * 0.98, hy + hhBand)
        .quadraticCurveTo(c.x, hy + hhBand + bow, c.x - hr * 0.98, hy + hhBand)
        .closePath()
        .fill({ color: 0x3a404a })
        .stroke({ color: ink, width: 0.9 * s, join: 'round' });
    }

    // Outer barrel outline drawn last so right shade never covers it
    g.moveTo(c.x - topR, topY)
      .quadraticCurveTo(c.x - midR, (topY + botY) * 0.5, c.x - botR, botY)
      .quadraticCurveTo(c.x, botY + 7 * s, c.x + botR, botY)
      .quadraticCurveTo(c.x + midR, (topY + botY) * 0.5, c.x + topR, topY)
      .stroke({ color: ink, width: 1.15 * s, join: 'round' });

    // Open top with dark slate-teal water & crescent reflection
    g.ellipse(c.x, topY, topR, 5.2 * s).fill({ color: 0x57361b }).stroke({ color: ink, width: 1.15 * s });
    g.ellipse(c.x, topY, 8.6 * s, 3.9 * s).fill({ color: 0x2f5f73 });
    g.ellipse(c.x - 2.2 * s, topY - 0.8 * s, 4.4 * s, 1.7 * s).fill({ color: 0x67b0c9, alpha: 0.78 });
  }
}
