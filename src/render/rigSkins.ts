import { Texture } from 'pixi.js';
import type { RigPartAsset, RigPartId, RigSkin } from './rigTypes.ts';

const INK = '#261c15';
const FUR_INK = '#4a3b2a';
const SKIN_BASE = '#f2c49b';
const SKIN_SHADE = '#d69f74';
const HAIR_BASE = '#f3ebd3';
const HAIR_SHADE = '#d8cba8';
const HAIR_DEEP = '#c2b38c';
const FUR_BODY = '#7c5c3e';
const FUR_SHADE = '#61452d';
const FUR_RIM = '#a88a68';
const FUR_COLLAR = '#c9bfa6';
const FUR_COLLAR_SHADE = '#b4a78b';
const PANT_BASE = '#4d463c';
const PANT_SHADE = '#363129';
const BUCKLE_BASE = '#d4a64a';
const BOOT_BASE = '#5c3820';
const BOOT_SHADE = '#3e2413';
const BOOT_CUFF = '#7a4f30';
const WRAP_BASE = '#4e321e';

function bakeVectorPart(
  w: number,
  h: number,
  anchorX: number,
  anchorY: number,
  drawFn: (ctx: CanvasRenderingContext2D) => void,
  createdTextures: Texture[],
): RigPartAsset {
  const ss = 2; // 2x supersampling for crisp Flash-vector outlines
  const canvas = document.createElement('canvas');
  canvas.width = w * ss;
  canvas.height = h * ss;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(ss, ss);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    drawFn(ctx);
  }
  const tex = Texture.from(canvas);
  createdTextures.push(tex);
  return { texture: tex, anchorX, anchorY, scale: 1 / ss };
}

function drawHitBurst(ctx: CanvasRenderingContext2D): void {
  // Sharp red comic starburst + bold orange exclamation mark (Sacrieur reference)
  const cx = 42;
  const cy = 42;
  const spikes = 10;
  ctx.fillStyle = '#ef231c';
  ctx.strokeStyle = '#9a110d';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i * Math.PI) / spikes - Math.PI / 2;
    const isOuter = i % 2 === 0;
    const r = isOuter ? (i % 4 === 0 ? 35 : 28) : 14;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Bold tilted orange "!" with darker bevel
  ctx.save();
  ctx.translate(cx + 1, cy + 2);
  ctx.rotate(0.22);
  // Shadow
  ctx.fillStyle = '#9a3412';
  ctx.beginPath();
  ctx.moveTo(-4, -22);
  ctx.lineTo(8, -22);
  ctx.lineTo(5, 5);
  ctx.lineTo(-1, 5);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(3, 14, 5.2, 0, Math.PI * 2);
  ctx.fill();
  // Main orange fill
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(-6, -24);
  ctx.lineTo(6, -24);
  ctx.lineTo(3, 3);
  ctx.lineTo(-3, 3);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(1, 12, 5.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function buildBerserkerSkin(): RigSkin {
  const textures: Texture[] = [];
  const bake = (w: number, h: number, ax: number, ay: number, fn: (c: CanvasRenderingContext2D) => void) =>
    bakeVectorPart(w, h, ax, ay, fn, textures);

  // Shared pelvis / hips (w=32, h=18, pivot center) — raised waistband so pants sit snugly under the thick belt
  const pelvisFront = bake(32, 18, 0.5, 0.45, (ctx) => {
    ctx.fillStyle = PANT_BASE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(6, 1.5, 20, 14, 4);
    ctx.fill();
    ctx.stroke();
    // Cel shadow
    ctx.fillStyle = PANT_SHADE;
    ctx.beginPath();
    ctx.roundRect(6, 2.5, 7, 12, 3);
    ctx.fill();
  });

  const pelvisBack = bake(32, 18, 0.5, 0.45, (ctx) => {
    ctx.fillStyle = PANT_BASE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(6, 1.5, 20, 14, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PANT_SHADE;
    ctx.beginPath();
    ctx.roundRect(18, 2.5, 8, 12, 3);
    ctx.fill();
    // Matching dark-leather belt band visible beneath back jerkin hem
    ctx.fillStyle = WRAP_BASE;
    ctx.fillRect(5, 1.5, 22, 6.2);
    ctx.strokeRect(5, 1.5, 22, 6.2);
  });

  // Thighs (w=18, h=24, hip pivot at (9, 3.84), rounded knee cap centered at (9, 18.84) with no seam stroke)
  const makeThigh = (isBackLimb: boolean) =>
    bake(18, 24, 0.5, 0.16, (ctx) => {
      ctx.fillStyle = isBackLimb ? PANT_SHADE : PANT_BASE;
      ctx.beginPath();
      ctx.moveTo(4.5, 2.5);
      ctx.lineTo(13.5, 2.5);
      ctx.lineTo(13.0, 18.84);
      ctx.arc(9, 18.84, 4.0, 0, Math.PI, false);
      ctx.closePath();
      ctx.fill();
      if (!isBackLimb) {
        ctx.fillStyle = PANT_SHADE;
        ctx.beginPath();
        ctx.moveTo(4.8, 3.5);
        ctx.lineTo(7.8, 3.5);
        ctx.lineTo(7.8, 22.0);
        ctx.arc(9, 18.84, 4.0, Math.PI * 0.62, Math.PI, false);
        ctx.closePath();
        ctx.fill();
      }
      // Stroke only top & outer sides (leave bottom knee cap open for seamless overlap)
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(5.0, 18.84);
      ctx.lineTo(4.5, 2.5);
      ctx.lineTo(13.5, 2.5);
      ctx.lineTo(13.0, 18.84);
      ctx.stroke();
    });

  // Shins + cuffed brown leather boots (w=22, h=26, knee pivot at (9.9, 4.16) matching thigh cap)
  const makeShin = (isBackLimb: boolean) =>
    bake(22, 26, 0.45, 0.16, (ctx) => {
      // Lower pant leg with rounded top knee cap (no horizontal seam stroke)
      ctx.fillStyle = isBackLimb ? PANT_SHADE : PANT_BASE;
      ctx.beginPath();
      ctx.arc(9.9, 4.16, 4.0, Math.PI, 0, false);
      ctx.lineTo(14.0, 10.5);
      ctx.lineTo(5.8, 10.5);
      ctx.closePath();
      ctx.fill();
      if (!isBackLimb) {
        ctx.fillStyle = PANT_SHADE;
        ctx.beginPath();
        ctx.moveTo(5.9, 4.16);
        ctx.lineTo(8.5, 4.16);
        ctx.lineTo(8.5, 10.5);
        ctx.lineTo(5.8, 10.5);
        ctx.closePath();
        ctx.fill();
      }
      // Stroke only left & right pant edges
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(5.9, 4.16);
      ctx.lineTo(5.8, 10.5);
      ctx.moveTo(13.9, 4.16);
      ctx.lineTo(14.0, 10.5);
      ctx.stroke();

      // Boot shaft + foot
      ctx.fillStyle = isBackLimb ? BOOT_SHADE : BOOT_BASE;
      ctx.beginPath();
      ctx.moveTo(5.8, 9.5);
      ctx.lineTo(14.3, 9.5);
      ctx.lineTo(14.3, 19);
      ctx.quadraticCurveTo(19, 19.5, 19.5, 22.5);
      ctx.lineTo(19.5, 24);
      ctx.lineTo(5.5, 24);
      ctx.lineTo(5.5, 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Boot folded cuff
      ctx.fillStyle = isBackLimb ? BOOT_BASE : BOOT_CUFF;
      ctx.beginPath();
      ctx.roundRect(4.9, 7.6, 10.3, 4.0, 1.4);
      ctx.fill();
      ctx.stroke();
    });

  // Upper arms (bare lean skin, w=14, h=20, shoulder pivot at (7, 4), rounded elbow cap at (7, 15))
  const makeUpperArm = (isBackLimb: boolean) =>
    bake(14, 20, 0.5, 0.2, (ctx) => {
      ctx.fillStyle = isBackLimb ? SKIN_SHADE : SKIN_BASE;
      ctx.beginPath();
      ctx.arc(7, 4.2, 3.2, Math.PI, 0, false);
      ctx.lineTo(10.2, 15.0);
      ctx.arc(7, 15.0, 3.2, 0, Math.PI, false);
      ctx.closePath();
      ctx.fill();
      if (!isBackLimb) {
        ctx.fillStyle = SKIN_SHADE;
        ctx.beginPath();
        ctx.moveTo(3.8, 4.2);
        ctx.lineTo(6.1, 4.2);
        ctx.lineTo(6.1, 17.5);
        ctx.arc(7, 15.0, 3.2, Math.PI * 0.65, Math.PI, false);
        ctx.closePath();
        ctx.fill();
      }
      // Stroke only top shoulder arc & outer sides (leave bottom elbow cap open)
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(3.8, 15.0);
      ctx.lineTo(3.8, 4.2);
      ctx.arc(7, 4.2, 3.2, Math.PI, 0, false);
      ctx.lineTo(10.2, 15.0);
      ctx.stroke();
    });

  // Forearms (bare skin + leather wrist wraps + fist, w=16, h=20, elbow pivot at (8, 3.6) matching upper arm)
  const makeForearm = (isBackLimb: boolean) =>
    bake(16, 20, 0.5, 0.18, (ctx) => {
      ctx.fillStyle = isBackLimb ? SKIN_SHADE : SKIN_BASE;
      ctx.beginPath();
      ctx.arc(8, 3.6, 3.1, Math.PI, 0, false);
      ctx.lineTo(11.1, 12.2);
      ctx.lineTo(4.9, 12.2);
      ctx.closePath();
      ctx.fill();
      if (!isBackLimb) {
        ctx.fillStyle = SKIN_SHADE;
        ctx.beginPath();
        ctx.moveTo(4.9, 3.6);
        ctx.lineTo(7.1, 3.6);
        ctx.lineTo(7.1, 12.2);
        ctx.lineTo(4.9, 12.2);
        ctx.closePath();
        ctx.fill();
      }
      // Stroke only left & right outer forearm edges (no elbow seam)
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(4.9, 3.6);
      ctx.lineTo(4.9, 12.2);
      ctx.moveTo(11.1, 3.6);
      ctx.lineTo(11.1, 12.2);
      ctx.stroke();

      // Leather wrist wrap
      ctx.fillStyle = WRAP_BASE;
      ctx.beginPath();
      ctx.roundRect(4.4, 9.2, 7.2, 4.4, 1.2);
      ctx.fill();
      ctx.stroke();
      // Closed bare fist
      ctx.fillStyle = isBackLimb ? SKIN_SHADE : SKIN_BASE;
      ctx.beginPath();
      ctx.arc(8.1, 15.6, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

  // Torso FRONT (canonical 3/4 SE, facing down-right): lean bare chest + untied brown fur jerkin
  const torsoFront = bake(40, 38, 0.5, 0.88, (ctx) => {
    // Bare torso base angled slightly toward SE; stops at belt top so no skin shows below the belt
    ctx.fillStyle = SKIN_BASE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(9, 8.5);
    ctx.lineTo(29.5, 7.5);
    ctx.lineTo(28.3, 30.5);
    ctx.lineTo(10.8, 30.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Minimalist chest & ab cel lines shifted toward viewer-right for 3/4 SE turn
    ctx.fillStyle = SKIN_SHADE;
    ctx.beginPath();
    ctx.moveTo(11.5, 16);
    ctx.lineTo(21, 17);
    ctx.lineTo(21, 30.0);
    ctx.lineTo(11.8, 30.0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = SKIN_SHADE;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(17, 18.5);
    ctx.lineTo(27, 18.0);
    ctx.moveTo(22.5, 18.5);
    ctx.lineTo(22.5, 28.5);
    ctx.stroke();

    // Thick dark-leather belt (same color as wrist wraps) spanning lower torso into pants, UNDER the jerkin
    ctx.fillStyle = WRAP_BASE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.roundRect(10.2, 29.0, 18.6, 7.2, 1.5);
    ctx.fill();
    ctx.stroke();
    // Cel-shade on viewer-left side of belt
    ctx.fillStyle = '#362113';
    ctx.beginPath();
    ctx.roundRect(10.8, 29.7, 6.2, 5.8, 1);
    ctx.fill();
    // Subtle buckle shifted slightly right for 3/4 SE centerline
    ctx.fillStyle = BUCKLE_BASE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.fillRect(19.5, 29.2, 5.0, 6.8);
    ctx.strokeRect(19.5, 29.2, 5.0, 6.8);

    // Untied brown fur jerkin - NEAR (character's right / viewer-left) panel clearly visible
    ctx.fillStyle = FUR_BODY;
    ctx.strokeStyle = FUR_INK;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(7.5, 8);
    ctx.lineTo(19, 7.5);
    ctx.lineTo(18.5, 17.5);
    ctx.lineTo(16.5, 21);
    ctx.lineTo(18.5, 25);
    ctx.lineTo(16.5, 30.5);
    ctx.lineTo(19, 35.5);
    ctx.lineTo(9.5, 36.5);
    ctx.lineTo(7, 30);
    ctx.lineTo(8.5, 25.5);
    ctx.lineTo(6.5, 20.5);
    ctx.lineTo(8, 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Untied brown fur jerkin - FAR (character's left / viewer-right) panel wrapping the far edge
    ctx.fillStyle = FUR_SHADE;
    ctx.beginPath();
    ctx.moveTo(26.5, 7);
    ctx.lineTo(31.5, 7.5);
    ctx.lineTo(33, 15);
    ctx.lineTo(31.5, 21.5);
    ctx.lineTo(33, 27);
    ctx.lineTo(30.5, 34.5);
    ctx.lineTo(26, 35.5);
    ctx.lineTo(27.5, 28.5);
    ctx.lineTo(26, 23.5);
    ctx.lineTo(27.5, 17.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle light tuft highlight strokes along fur sides
    ctx.strokeStyle = FUR_RIM;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(9.5, 20);
    ctx.lineTo(11, 32.5);
    ctx.moveTo(15.5, 19);
    ctx.lineTo(14.5, 32);
    ctx.moveTo(30.5, 22);
    ctx.lineTo(29.5, 32.5);
    ctx.stroke();

    // Lighter pale-tan jagged fur collar / shoulder trim (matching uploaded fur reference)
    ctx.fillStyle = FUR_COLLAR;
    ctx.strokeStyle = FUR_INK;
    ctx.lineWidth = 1.25;
    // Near (right) shoulder tuft
    ctx.beginPath();
    ctx.moveTo(6.5, 11);
    ctx.lineTo(10.5, 5.5);
    ctx.lineTo(19, 6.5);
    ctx.lineTo(19, 12);
    ctx.lineTo(15.5, 10.5);
    ctx.lineTo(12, 14);
    ctx.lineTo(8, 12.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Far (left) shoulder tuft
    ctx.beginPath();
    ctx.moveTo(25.5, 6);
    ctx.lineTo(30, 5);
    ctx.lineTo(32.8, 9.5);
    ctx.lineTo(31.5, 12.5);
    ctx.lineTo(29.2, 10.5);
    ctx.lineTo(27, 13);
    ctx.lineTo(25.5, 11.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  // Torso BACK (canonical 3/4 NE, facing up-right): angled shoulders & jagged hem matching NE stance
  const torsoBack = bake(42, 42, 0.5, 0.85, (ctx) => {
    ctx.fillStyle = FUR_BODY;
    ctx.strokeStyle = FUR_INK;
    ctx.lineWidth = 1.35;
    // Far left shoulder slightly higher (x=10, y=7), near right shoulder lower/broader (x=32, y=9.5)
    ctx.beginPath();
    ctx.moveTo(10, 7);
    ctx.lineTo(32, 9.5);
    ctx.lineTo(34.5, 19);
    ctx.lineTo(32.5, 22);
    ctx.lineTo(35, 29.5);
    ctx.lineTo(32, 32.5);
    ctx.lineTo(33.5, 39.5);
    ctx.lineTo(26.5, 36.5);
    ctx.lineTo(23.5, 40.5);
    ctx.lineTo(18.5, 36);
    ctx.lineTo(14, 38.5);
    ctx.lineTo(11, 33);
    ctx.lineTo(8, 35.5);
    ctx.lineTo(9.5, 27.5);
    ctx.lineTo(7.5, 23.5);
    ctx.lineTo(9.5, 17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner shade fold shifted toward viewer-left spine edge for 3/4 NE turn
    ctx.fillStyle = FUR_SHADE;
    ctx.beginPath();
    ctx.moveTo(16.5, 13);
    ctx.lineTo(27.5, 14.5);
    ctx.lineTo(30, 31);
    ctx.lineTo(24, 35.5);
    ctx.lineTo(17.5, 30);
    ctx.closePath();
    ctx.fill();

    // Crisp lighter highlight edge strokes on jagged fur tufts
    ctx.strokeStyle = FUR_RIM;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(10.5, 20);
    ctx.lineTo(12, 26);
    ctx.lineTo(10.5, 31);
    ctx.moveTo(30.5, 21.5);
    ctx.lineTo(32, 27.5);
    ctx.lineTo(29.5, 33.5);
    ctx.stroke();

    // Cream-tan jagged upper shoulder fur mantle angled along 3/4 NE slope
    ctx.fillStyle = FUR_COLLAR;
    ctx.strokeStyle = FUR_INK;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(8, 9.5);
    ctx.lineTo(11.5, 4.5);
    ctx.lineTo(16.5, 4.5);
    ctx.lineTo(21.5, 6);
    ctx.lineTo(27, 5.5);
    ctx.lineTo(32.5, 7.5);
    ctx.lineTo(34.5, 13);
    ctx.lineTo(31, 16.5);
    ctx.lineTo(28.5, 13.5);
    ctx.lineTo(25, 17.5);
    ctx.lineTo(21.5, 13.5);
    ctx.lineTo(18, 17);
    ctx.lineTo(14.5, 12);
    ctx.lineTo(11.5, 14.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle collar shade edge
    ctx.strokeStyle = FUR_COLLAR_SHADE;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(12, 11);
    ctx.lineTo(15.5, 10);
    ctx.lineTo(19, 13.5);
    ctx.lineTo(23, 11.5);
    ctx.lineTo(27, 14);
    ctx.stroke();
  });

  // Head FRONT (clean Dofus-style jawline, minimal fierce eyes)
  const headFront = bake(28, 28, 0.5, 0.82, (ctx) => {
    // Neck stub
    ctx.fillStyle = SKIN_SHADE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.fillRect(10.5, 19, 7, 6);
    ctx.strokeRect(10.5, 19, 7, 6);
    // Face
    ctx.fillStyle = SKIN_BASE;
    ctx.beginPath();
    ctx.moveTo(6.5, 10);
    ctx.quadraticCurveTo(6.5, 3, 14.5, 3);
    ctx.quadraticCurveTo(22.5, 3, 22, 11);
    ctx.quadraticCurveTo(21.5, 18.5, 15.5, 22);
    ctx.quadraticCurveTo(8, 20.5, 6.5, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cel cheek/chin shadow
    ctx.fillStyle = SKIN_SHADE;
    ctx.beginPath();
    ctx.moveTo(7.2, 13);
    ctx.quadraticCurveTo(8.5, 19.5, 15.5, 21.3);
    ctx.lineTo(11.5, 17);
    ctx.closePath();
    ctx.fill();
    // Ear
    ctx.fillStyle = SKIN_BASE;
    ctx.beginPath();
    ctx.ellipse(6.5, 13, 2.2, 2.8, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Crisp fierce 3/4 SE eyes (clean Flash-vector style)
    ctx.fillStyle = '#fffdf8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(12.0, 13.3);
    ctx.quadraticCurveTo(13.8, 12.6, 15.5, 13.6);
    ctx.quadraticCurveTo(13.8, 15.4, 12.0, 14.9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(17.8, 13.6);
    ctx.quadraticCurveTo(19.4, 12.6, 21.0, 13.2);
    ctx.quadraticCurveTo(19.6, 15.3, 17.8, 14.9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bold dark irises + crisp catchlights
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(14.0, 14.0, 1.15, 1.35, 0, 0, Math.PI * 2);
    ctx.ellipse(19.3, 13.9, 1.05, 1.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffdf8';
    ctx.beginPath();
    ctx.arc(14.4, 13.5, 0.45, 0, Math.PI * 2);
    ctx.arc(19.7, 13.4, 0.45, 0, Math.PI * 2);
    ctx.fill();

    // Angled stern brows
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(11.4, 11.4);
    ctx.lineTo(15.6, 12.3);
    ctx.moveTo(21.2, 11.2);
    ctx.lineTo(17.5, 12.2);
    ctx.stroke();

    // Minimal 3/4 nose tick & grim mouth
    ctx.strokeStyle = '#5c3b28';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(17.5, 16.4);
    ctx.lineTo(18.0, 17.2);
    ctx.moveTo(14.5, 19.3);
    ctx.lineTo(18.2, 19.0);
    ctx.stroke();
  });

  // Head BACK (neck + subtle ear)
  const headBack = bake(28, 28, 0.5, 0.82, (ctx) => {
    ctx.fillStyle = SKIN_SHADE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.fillRect(10.5, 19, 7, 6);
    ctx.strokeRect(10.5, 19, 7, 6);
    ctx.fillStyle = SKIN_BASE;
    ctx.beginPath();
    ctx.ellipse(14, 12.5, 7.6, 8.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  // Hair BACK: long, unkempt white-blonde locks hanging past shoulders
  const hairBack = bake(36, 44, 0.52, 0.25, (ctx) => {
    ctx.fillStyle = HAIR_SHADE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(9, 10);
    ctx.quadraticCurveTo(18, 2, 27, 10);
    ctx.lineTo(31, 24);
    ctx.lineTo(27.5, 22);
    ctx.lineTo(29.5, 34);
    ctx.lineTo(24.5, 31);
    ctx.lineTo(23.5, 41);
    ctx.lineTo(18.5, 35);
    ctx.lineTo(15.5, 42);
    ctx.lineTo(12, 33);
    ctx.lineTo(7.5, 38);
    ctx.lineTo(9, 26);
    ctx.lineTo(5.5, 29);
    ctx.lineTo(7.5, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Brighter upper unkempt crown layer
    ctx.fillStyle = HAIR_BASE;
    ctx.beginPath();
    ctx.moveTo(8, 12);
    ctx.quadraticCurveTo(17, 3, 27, 10);
    ctx.lineTo(28, 21);
    ctx.lineTo(24, 19);
    ctx.lineTo(21.5, 26);
    ctx.lineTo(18, 21);
    ctx.lineTo(13.5, 27);
    ctx.lineTo(11, 20);
    ctx.lineTo(7.5, 22);
    ctx.closePath();
    ctx.fill();
    // Minimal strand shadow ticks
    ctx.strokeStyle = HAIR_DEEP;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(13, 18);
    ctx.lineTo(12, 32);
    ctx.moveTo(22, 17);
    ctx.lineTo(23, 33);
    ctx.stroke();
  });

  // Hair FRONT: messy jagged white-blonde bangs framing forehead & side locks (brows/eyes clear)
  const hairFront = bake(34, 30, 0.5, 0.36, (ctx) => {
    ctx.fillStyle = HAIR_BASE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(5, 14);
    ctx.lineTo(2.5, 9);
    ctx.lineTo(7, 7);
    ctx.lineTo(8.5, 2.5);
    ctx.lineTo(13, 5.5);
    ctx.lineTo(17.5, 2);
    ctx.lineTo(20.5, 6);
    ctx.lineTo(25.5, 4);
    ctx.lineTo(26, 9);
    ctx.lineTo(30, 11);
    ctx.lineTo(26.5, 15.5);
    ctx.lineTo(27, 24); // long right side lock
    ctx.lineTo(23.5, 19);
    ctx.lineTo(23, 10.2);
    ctx.lineTo(19.5, 8.6);
    ctx.lineTo(16.5, 10.5);
    ctx.lineTo(13.5, 8.5);
    ctx.lineTo(11, 10.4);
    ctx.lineTo(8, 25); // long left side lock
    ctx.lineTo(5.5, 19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Subtle cel shadow lock
    ctx.fillStyle = HAIR_SHADE;
    ctx.beginPath();
    ctx.moveTo(6, 11);
    ctx.lineTo(10.5, 8);
    ctx.lineTo(9.5, 13.5);
    ctx.lineTo(7.5, 21);
    ctx.closePath();
    ctx.fill();
  });

  const hairFrontEmpty = bake(4, 4, 0.5, 0.5, () => {
    // Back view uses hairBack over head; keep front bangs empty
  });

  const hitBurstTex = bake(84, 84, 0.5, 0.5, drawHitBurst).texture;

  const front: Record<RigPartId, RigPartAsset> = {
    pelvis: pelvisFront,
    torso: torsoFront,
    head: headFront,
    hairBack,
    hairFront,
    // Front 3/4 SE: viewer-left (thighBack/shinBack) is the character's right leg (closer to camera)
    thighFront: makeThigh(true),
    shinFront: makeShin(true),
    thighBack: makeThigh(false),
    shinBack: makeShin(false),
    upperArmFront: makeUpperArm(false),
    forearmFront: makeForearm(false),
    upperArmBack: makeUpperArm(true),
    forearmBack: makeForearm(true),
  };

  const back: Record<RigPartId, RigPartAsset> = {
    pelvis: pelvisBack,
    torso: torsoBack,
    head: headBack,
    hairBack,
    hairFront: hairFrontEmpty,
    thighFront: makeThigh(false),
    shinFront: makeShin(false),
    thighBack: makeThigh(true),
    shinBack: makeShin(true),
    // Back 3/4 NE: viewer-left (upperArmFront) is the far left arm; viewer-right (upperArmBack) is the closer right arm
    upperArmFront: makeUpperArm(true),
    forearmFront: makeForearm(true),
    upperArmBack: makeUpperArm(false),
    forearmBack: makeForearm(false),
  };

  const attackWeaponTex = bake(32, 74, 0.5, 0.7, drawTwoHandedAxe).texture;

  return {
    id: 'berserker',
    front,
    back,
    hitBurstTex,
    attackWeaponTex,
    destroy() {
      for (const tex of textures) tex.destroy(true);
    },
  };
}

function drawTwoHandedAxe(ctx: CanvasRenderingContext2D): void {
  // Long dark wood haft (32x74 logical canvas, grip anchor around y=58)
  ctx.fillStyle = '#5c3a21';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(13.8, 6, 4.4, 64, 1.8);
  ctx.fill();
  ctx.stroke();

  // Haft shade stripe
  ctx.fillStyle = '#3e2413';
  ctx.fillRect(14.2, 7, 1.6, 62);

  // Leather grip wraps (lower grip + mid-shaft grip)
  ctx.fillStyle = WRAP_BASE;
  ctx.fillRect(13.2, 46, 5.6, 8);
  ctx.strokeRect(13.2, 46, 5.6, 8);
  ctx.fillRect(13.2, 28, 5.6, 10);
  ctx.strokeRect(13.2, 28, 5.6, 10);

  // Heavy bearded double-edged steel axe head
  ctx.fillStyle = '#9aa5b1';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.moveTo(13.5, 14);
  ctx.quadraticCurveTo(5, 12, 2, 6);
  ctx.quadraticCurveTo(0.8, 17, 2.2, 29);
  ctx.quadraticCurveTo(6.5, 24, 13.5, 22);
  ctx.lineTo(18.5, 22);
  ctx.quadraticCurveTo(25.5, 24, 29.8, 29);
  ctx.quadraticCurveTo(31.2, 17, 30, 6);
  ctx.quadraticCurveTo(27, 12, 18.5, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner steel cel-shadow
  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.moveTo(14.2, 15.5);
  ctx.lineTo(17.8, 15.5);
  ctx.lineTo(17.8, 22);
  ctx.lineTo(14.2, 22);
  ctx.closePath();
  ctx.fill();

  // Sharp blade edge glint strokes
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(3.8, 9.5);
  ctx.quadraticCurveTo(2.8, 17.5, 4.0, 26);
  ctx.moveTo(28.2, 9.5);
  ctx.quadraticCurveTo(29.2, 17.5, 28.0, 26);
  ctx.stroke();
}

const skinCache = new Map<string, RigSkin>();

export function getRigSkin(classId: string): RigSkin | null {
  if (classId !== 'berserker') return null;
  let skin = skinCache.get(classId);
  if (!skin) {
    skin = buildBerserkerSkin();
    skinCache.set(classId, skin);
  }
  return skin;
}

export function destroyAllRigSkins(): void {
  for (const skin of skinCache.values()) {
    skin.destroy();
  }
  skinCache.clear();
}
