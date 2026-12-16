// Character = spec + palette + rig systems. draw(pose) -> { items: DrawList, defs, diag }.
import { mv, rotY, add } from "./math.js";
import { Painter, smoothClosed, ellipsePts } from "./drawlist.js";
import { clampPose, defaultPose } from "./pose.js";
import { skeleton, REST, SHAPE, applyShape } from "../systems/body.js";
import { dataErrors, assertData } from "./validate.js";
import { useHead, setJaw } from "../parts/head.js";
import { drawClothing } from "../systems/clothing.js";
import { drawWardrobe, hemWidth } from "../systems/wardrobe.js";
import { drawHands } from "../systems/hands.js";
import { drawHead, drawNeck } from "../systems/head.js";
import { drawEyes } from "../systems/eyes.js";
import { drawMouth } from "../systems/mouth.js";
import { drawEffects } from "../systems/effects.js";
import { lockRoots } from "../systems/hair.js";

export const DEFAULT_CAMERA = { x: 0, y: -320, zoom: 1, cx: 640, cy: 360 };

export function createCharacter(spec, palette, { id = spec.id } = {}) {
  const wearShape = () => applyShape(spec.shape, spec.body, spec.figure, spec.figure && hemWidth(spec.outfit), spec.stoop);
  assertData(id, dataErrors(spec, palette));
  wearShape(); // body sliders saved in spec.json ("shape"); missing keys = 1
  const pal = palette;
  // outfit options (spec.outfit object; an array there is only the text description): missing keys = school uniform
  const outfit = { top: "vest", bottom: "skirt", skirtPattern: "plain", tie: true, socks: "knee", shoes: "loafers", ...(Array.isArray(spec.outfit) ? {} : spec.outfit) };
  const defs = [{ id: `${id}.irisGrad`, type: "linear", x1: 0, y1: 0, x2: 0, y2: 1, stops: [[0, pal.irisTop], [0.55, pal.iris], [1, pal.irisBottom]] }];

  function setup(pose, camera = DEFAULT_CAMERA) {
    // shape sliders are module state: re-apply this character's before each use, so several characters can share a scene
    wearShape();
    useHead(spec.head);
    const p = { ...defaultPose(), ...pose };
    // an old back bends forward while the face still looks ahead
    if (spec.stoop && spec.figure) { p["body.leanFwd"] -= 7 * spec.stoop; p["head.pitch"] -= 8 * spec.stoop; } // negative leanFwd is forward
    else if (spec.stoop) { p["body.leanFwd"] += 9 * spec.stoop; p["head.pitch"] -= 5 * spec.stoop; }
    // old lids hang a little over the eye, most at the outer corner
    if (spec.figure && spec.face.wrinkles) for (const s of ["L", "R"]) { p[`eye.lid.${s}`] = Math.max(-1, p[`eye.lid.${s}`] - 0.28 * spec.face.wrinkles); p[`eye.open.${s}`] *= 1 - 0.08 * spec.face.wrinkles; }
    const corrections = clampPose(p);
    const skel = skeleton(p);
    const viewM = rotY(p["body.yaw"]);
    const s = p["root.scale"] * SHAPE.size * camera.zoom, sq = p["body.squash"];
    const ox = camera.cx + (p["root.x"] - camera.x) * camera.zoom, oy = camera.cy + (p["root.y"] - camera.y) * camera.zoom;
    // squash/stretch the body about the feet, but carry the head rigidly on the neck (otherwise the face stretches)
    const yn = skel.neckBase[1];
    const toScreen = (b) => {
      const above = b[1] < yn, y = above ? yn * (1 - sq) + (b[1] - yn) : b[1] * (1 - sq), w = above ? 1 : 1 + sq * 0.5;
      const q = mv(viewM, [b[0] * w, y, b[2] * w]);
      return [ox + q[0] * s, oy + q[1] * s, q[2]];
    };
    return { p, corrections, skel, viewM, toScreen, s, ox, oy };
  }

  /** opts: { camera, time, phys: { hair(name)->[dx,dy,dz], hem()->[dx,dy,dz] } } */
  function draw(pose, opts = {}) {
    const { p, corrections, skel, viewM, toScreen, s, ox, oy } = setup(pose, opts.camera);
    setJaw(spec.figure ? 6.5 * p["mouth.open"] : 0);
    const P = new Painter(id);
    P.group("root"); P.group("body", "root"); P.group("head", "root"); P.group("hair", "head");
    const ctx = { id, spec, pose: p, pal, P, k: s, skel, headXf: skel.head, toScreen, viewM, phys: opts.phys, outfit, beard: spec.face.beard, wrinkles: spec.face.wrinkles, glasses: spec.face.glasses, time: opts.time ?? 0 };
    // contact shadow on the ground
    const gx = ox + p["body.hipShift"] * s, sh = Math.max(0.25, 1 - p["body.lift"] / 300);
    P.path("groundShadow", smoothClosed(ellipsePts(gx, oy, 70 * s * sh, 11 * s * sh, 20), 1), { fill: "#000000", opacity: 0.16 * sh, z: -1e4, parent: "root" });
    (spec.figure ? drawWardrobe : drawClothing)(ctx);
    drawNeck(ctx);
    drawHands(ctx);
    drawHead(ctx);
    drawEyes(ctx);
    drawMouth(ctx);
    drawEffects(ctx);
    return { items: P.items(), defs, diag: corrections.concat(skel.diag) };
  }

  /** Anchor points the physics bake follows (body-local, before yaw). */
  function anchors(pose) {
    const { skel } = setup(pose);
    const { Hm, center } = skel.head, roots = lockRoots(), out = {};
    for (const n in roots) out[n] = add(center, mv(Hm, roots[n]));
    out.hem = skel.pelvis;
    return out;
  }

  /** Landmarks for consistency checks, body-local units. */
  function landmarks(pose = {}) {
    const { skel } = setup(pose);
    const { Hm, center } = skel.head;
    const H = (q) => add(center, mv(Hm, q));
    const top = H([0, -59, -3])[1], chin = H([0, 55, 26.5])[1], skull = H([0, -53, -2])[1];
    const eyeR = H([-21, 6, 37.5]), eyeL = H([21, 6, 37.5]);
    return {
      headUnit: chin - skull, height: -top, heightHeads: -top / (chin - skull),
      eyeSpacing: eyeL[0] - eyeR[0], eyeY: eyeL[1], chinY: chin,
      shoulderWidth: skel.shoulderL[0] - skel.shoulderR[0], hipWidth: skel.hipL[0] - skel.hipR[0],
      armLength: REST.upperArm + REST.foreArm, legLength: REST.thigh + REST.shin,
    };
  }

  return { id, spec, palette: pal, draw, anchors, landmarks, setup };
}
