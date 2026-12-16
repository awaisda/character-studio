// Scene: characters + layered tracks -> poseAt(id, t) -> drawAt(t). Pure in t once baked.
import { lerp, clamp, ease, smooth, mv, rotY, add, DEG } from "./math.js";
import { compose, defaultPose, SCHEMA } from "./pose.js";
import { bakeLag, bakeChain } from "./physics.js";
import { expressionParams, FACE_KEYS, GAZE_KEYS } from "../systems/expressions.js";
import { VISEMES } from "../systems/mouth.js";
import { GESTURES, ACTIONS } from "../systems/gestures.js";
import { planAutopilot, autopilotPose, idlePose } from "./autopilot.js";
import { LOCK_PHYS, lockRoots, hairColliders } from "../systems/hair.js";
import { DEFAULT_CAMERA } from "./character.js";
import { createHuman, humanPose, plantFeet, bodyAt, ACTS } from "../systems/human.js";
import { REST } from "../systems/body.js";

export const PRIORITY = { constraints: 1, scripted: 2, dialogue: 3, expression: 4, gesture: 5, autopilot: 6, idle: 7 };
const MOUTH_KEYS = Object.keys(VISEMES.X);

function evalKeys(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) { const [t0, v0] = keys[i - 1], [t1, v1, e = "inOut"] = keys[i]; return lerp(v0, v1, ease[e]((t - t0) / (t1 - t0))); }
  }
  return keys[keys.length - 1][1];
}
const envelope = (t, at, dur, fade) => clamp(Math.min((t - at) / fade, (at + dur - t) / fade, 1));

export function createScene({ duration = 10, fps = 24 } = {}) {
  const chars = new Map();
  const camKeys = { x: [[0, DEFAULT_CAMERA.x]], y: [[0, DEFAULT_CAMERA.y]], zoom: [[0, DEFAULT_CAMERA.zoom]] };
  let baked = false;
  const get = (id) => { const c = chars.get(id); if (!c) throw new Error(`no character "${id}"`); return c; };
  const dirty = () => { baked = false; };

  const human = (id) => get(id).human || (() => { throw new Error(`"${id}" has no figure body: move, watch, act, nod and hop need spec.figure`); })();
  const aim = (t) => (typeof t === "string" ? human(t) : t);

  const scene = {
    duration, fps,
    addCharacter(character, { base = {}, seed = 1, autopilot = {} } = {}) {
      let human = null;
      if (character.spec.figure) { const q = character.setup(base); human = createHuman(character.spec, { base, seed, size: q.s, leg: REST.thigh + REST.shin, hipW: REST.hipW, headY: q.skel.head.center[1] * q.s }); }
      chars.set(character.id, { human, character, base, seed, keys: {}, look: {}, expr: [], cues: [], lines: [], gestures: [], actions: [], blinks: [], plan: planAutopilot(seed, duration + 1, autopilot), phys: null });
      dirty(); return scene;
    },
    /** scripted keyframes for any pose key: [[t, value, ease?], ...] (priority 2, override) */
    key(id, key, keys) {
      if (!(key in SCHEMA) && !key.endsWith(".pose")) throw new Error(`unknown pose key "${key}"`);
      get(id).keys[key] = keys.slice().sort((a, b) => a[0] - b[0]); dirty(); return scene;
    },
    setExpression(id, name, intensity = 1, duration = 0.3, { at = 0 } = {}) {
      expressionParams(name, intensity); // validates the name
      const c = get(id); c.expr.push({ at, name, intensity, dur: Math.max(0.02, duration) }); c.expr.sort((a, b) => a.at - b.at); dirty(); return scene;
    },
    setViseme(id, viseme, duration = 0.1, { at = 0 } = {}) {
      if (!VISEMES[viseme]) throw new Error(`unknown viseme "${viseme}"`);
      const c = get(id); c.cues.push({ start: at, end: at + duration, value: viseme }); c.cues.sort((a, b) => a.start - b.start); return scene;
    },
    setVisemeTrack(id, cues, offset = 0) {
      for (const q of cues) if (!VISEMES[q.value]) throw new Error(`unknown viseme "${q.value}"`);
      get(id).cues = cues.map((q) => ({ start: q.start + offset, end: q.end + offset, value: q.value })).sort((a, b) => a.start - b.start); return scene;
    },
    /** one more spoken line: between lines the face goes back to the expression instead of a resting mouth */
    addLine(id, cues, offset = 0) {
      for (const q of cues) if (!VISEMES[q.value]) throw new Error(`unknown viseme "${q.value}"`);
      get(id).lines.push(cues.map((q) => ({ start: q.start + offset, end: q.end + offset, value: q.value }))); return scene;
    },
    gesture(id, name, { at = 0, duration = 2, fade = 0.35, ...params } = {}) {
      if (!GESTURES[name]) throw new Error(`unknown gesture "${name}"`);
      get(id).gestures.push({ name, at, duration, fade, params }); return scene;
    },
    action(id, name, { at = 0, duration = 2, fade = 0.2, hold = false, ...params } = {}) {
      if (!ACTIONS[name]) throw new Error(`unknown action "${name}"`);
      get(id).actions.push({ name, at, duration, fade, hold, params }); dirty(); return scene;
    },
    blink(id, { at = 0, type = "natural" } = {}) { get(id).blinks.push({ at, type }); return scene; },
    /** gaze leads, head follows ~0.12 s later (eyes lead the head) */
    lookAt(id, { at = 0, yaw = 0, pitch = 0, gx = 0, gy = 0, duration = 0.5 } = {}) {
      // additive "look" track: autopilot saccades and micro head motion keep running on top
      const c = get(id), add = (k, v, t0, d) => { const ks = c.look[k] || [[0, 0]]; const cur = evalKeys(ks, t0); ks.push([t0, cur], [t0 + d, v]); c.look[k] = ks.sort((a, b) => a[0] - b[0]); };
      add("gaze.x", gx, at, 0.12); add("gaze.y", gy, at, 0.12);
      add("head.yaw", yaw, at + 0.1, duration); add("head.pitch", pitch, at + 0.1, duration);
      dirty(); return scene;
    },
    // ---- human movement (figures only, systems/human.js): data events, every time in seconds
    /** walk to x (and depth y), end turned to yaw; without x a turn on the spot, with steps */
    move(id, { at = 0, x, y, yaw, speed } = {}) { const h = human(id); h.moves.push({ at, x, y, yaw, speed }); h.path = null; dirty(); return scene; },
    /** keep looking at a character (id) or a point { x, y }: eyes, then head, then chest; a blink goes with a large turn */
    watch(id, { at = 0, target = null, yaw, pitch } = {}) { const h = human(id); h.watch.push({ at, yaw, pitch, target: aim(target) }); h.watch.sort((a, b) => a.at - b.at); const c = get(id), near = (l, d) => l.some((b) => Math.abs(b.at - at) < d); if (at > 0.2 && !near(c.blinks, 3.2) && !near(c.plan.blinks, 1.3)) c.blinks.push({ at: at - 0.02, type: "natural" }); dirty(); return scene; },
    /** gesture with preparation, strokes on the beats, hold and release */
    act(id, { name, at = 0, duration = 2, s = "R", beats, target = null } = {}) { if (!ACTS[name]) throw new Error(`unknown act "${name}"`); human(id).acts.push({ name, at, duration, s, beats, target: aim(target) }); dirty(); return scene; },
    nod(id, { times, amp = 6, brow = 0, shake = 0 }) { human(id).nods.push({ times, amp, brow, shake }); dirty(); return scene; },
    hop(id, { at, height = 26 }) { human(id).hops.push({ at, height }); dirty(); return scene; },
    /** Where a figure stands at t: { x, y, yaw, act (0 = standing .. 1 = walking), headY }. */
    placeAt(id, t) { const h = human(id), b = bodyAt(h, t); return { ...b, headY: b.y + h.headY }; },
    camera(keys) { for (const k of ["x", "y", "zoom"]) if (keys[k]) camKeys[k] = keys[k]; return scene; },
    cameraAt(t) { return { x: evalKeys(camKeys.x, t), y: evalKeys(camKeys.y, t), zoom: evalKeys(camKeys.zoom, t), cx: 640, cy: 360 }; },

    /** Layers active at t, highest priority first after sorting in compose(). */
    layersAt(id, t) {
      const c = get(id), L = [];
      const hp = c.human && humanPose(c.human, t);
      L.push({ priority: PRIORITY.idle, mode: "additive", weight: 1, pose: hp ? hp.idle : idlePose(t, c.seed), name: "idle" });
      if (hp) L.push({ priority: PRIORITY.dialogue, mode: "additive", weight: 1, order: -1, pose: hp.act, name: "human" });
      L.push({ priority: PRIORITY.autopilot, mode: "additive", weight: 1, pose: autopilotPose(c.plan, t, c.seed, c.blinks), name: "autopilot" });
      c.gestures.forEach((g, i) => {
        const w = envelope(t, g.at, g.duration, g.fade);
        if (w > 0) L.push({ priority: PRIORITY.gesture, mode: "override", weight: smooth(w), order: i, pose: GESTURES[g.name]({ u: (t - g.at) / g.duration, t: t - g.at, ...g.params }), name: `gesture:${g.name}` });
      });
      if (c.expr.length) {
        const fp = exprAt(c.expr, t, !!c.human), gaze = {}, face = {};
        for (const k in fp) (GAZE_KEYS.includes(k) ? gaze : face)[k] = fp[k];
        L.push({ priority: PRIORITY.expression, mode: "override", weight: 1, pose: face, name: "expression" });
        L.push({ priority: PRIORITY.expression, mode: "additive", weight: 1, pose: gaze, name: "expression-gaze" });
      }
      for (const cues of [c.cues, ...c.lines]) if (cues.length) {
        const first = cues[0].start, last = cues[cues.length - 1].end;
        const w = clamp(Math.min((t - first + 0.06) / 0.06, (last + 0.06 - t) / 0.06));
        if (w > 0) L.push({ priority: PRIORITY.dialogue, mode: "override", weight: w, pose: mouthAt(cues, t), name: "dialogue" });
      }
      const scripted = {};
      for (const k in c.keys) scripted[k] = typeof c.keys[k][0][1] === "string" ? c.keys[k].filter((q) => q[0] <= t).pop()?.[1] ?? c.keys[k][0][1] : evalKeys(c.keys[k], t);
      if (Object.keys(scripted).length) L.push({ priority: PRIORITY.scripted, mode: "override", weight: 1, pose: scripted, name: "keys" });
      const look = {};
      for (const k in c.look) look[k] = evalKeys(c.look[k], t);
      if (Object.keys(look).length) L.push({ priority: PRIORITY.scripted, mode: "additive", weight: 1, order: 50, pose: look, name: "look" });
      c.actions.forEach((a, i) => {
        // hold: true keeps the end pose for good; a number keeps it that many seconds, then fades out
        const end = a.at + a.duration, hs = a.hold === true ? 99 : +a.hold || 0, w = a.hold === true && t > end ? 1 : envelope(t, a.at, a.duration + hs, a.fade);
        if (w > 0) L.push({ priority: PRIORITY.scripted, mode: "override", weight: smooth(w), order: 100 + i, pose: ACTIONS[a.name]({ u: clamp((t - a.at) / a.duration), ...a.params }), name: `action:${a.name}` });
      });
      return L;
    },
    poseAt(id, t) {
      const c = get(id);
      if (chars.size > 1) c.character.setup({}); // gestures that touch the body read the arm length of the active character
      const pose = compose({ ...defaultPose(), ...c.base }, scene.layersAt(id, t));
      for (const k of FACE_KEYS) if (!(k in pose)) pose[k] = SCHEMA[k][0];
      // an action (sit, jump, the old walk) moves the legs itself
      if (c.human && !c.actions.some((a) => t >= a.at && (a.hold === true || t <= a.at + a.duration + (+a.hold || 0)))) plantFeet(pose, c.human, t);
      return pose;
    },
    /** Bake secondary motion (hair locks, jacket hem) for every character at 60 Hz. */
    bake() {
      for (const [id, c] of chars) {
        c.character.setup({}); // makes this character's head tables active: lockRoots reads them
        const cache = new Map(), roots = lockRoots(), chains = {};
        for (const n in roots) { const ch = n.slice(0, n.lastIndexOf(".")); (chains[ch] ||= []).push(roots[n]); }
        // world space (inertial frame): hair chain points rigid with the head, the same chains on an upright head (gravity), body colliders
        const world = (t) => {
          const key = Math.round(t * 600);
          if (!cache.has(key)) {
            const p = scene.poseAt(id, t), { skel } = c.character.setup(p), M = rotY(p["body.yaw"]), W = (v) => { const q = mv(M, v); return [q[0] + p["root.x"], q[1] + p["root.y"], q[2]]; };
            const { Hm, center } = skel.head, f = mv(Hm, [0, 0, 1]), S = Math.hypot(Hm[0], Hm[3], Hm[6]), Hup = rotY(Math.atan2(f[0], f[2]) / DEG).map((x) => x * S);
            const out = { __yaw: p["body.yaw"], hem: W(skel.pelvis), wind: p["hair.wind"], colliders: hairColliders(skel).map(([q, r]) => [W(q), r]), rest: {}, hang: {} };
            for (const ch in chains) { out.rest[ch] = chains[ch].map((q) => W(add(center, mv(Hm, q)))); out.hang[ch] = chains[ch].map((q) => W(mv(Hup, q))); }
            cache.set(key, out);
          }
          return cache.get(key);
        };
        const lag = { hem: bakeLag((t) => world(t).hem, { k: 60, d: 7, duration: duration + 0.5, gain: 1.2, maxOffset: 18 }) }, hair = {};
        Object.keys(chains).forEach((ch, i) => (hair[ch] = bakeChain((t) => { const w = world(t); return { rest: w.rest[ch], hang: w.hang[ch], colliders: w.colliders, wind: w.wind }; }, { ...LOCK_PHYS(ch), seed: c.seed * 50 + i, duration: duration + 0.5 })));
        c.phys = { lag, hair, yaw: (t) => world(t).__yaw };
      }
      baked = true; return scene;
    },
    physAt(id, t) {
      const c = get(id);
      if (!c.phys) return undefined;
      const Minv = rotY(-c.phys.yaw(t)), toBody = (v) => mv(Minv, v);
      // hair("<chain>.<index>") -> body-local offset of one chain point; one chain sample per frame is cached
      const memo = {}, chain = (ch) => (memo[ch] ||= c.phys.hair[ch] ? c.phys.hair[ch](t).map(toBody) : null);
      return { hair: (name) => chain(name.slice(0, name.lastIndexOf(".")))?.[+name.slice(name.lastIndexOf(".") + 1)] || [0, 0, 0], hem: () => toBody(c.phys.lag.hem(t)) };
    },
    drawAt(t) {
      if (!baked) scene.bake();
      const camera = scene.cameraAt(t), out = [];
      for (const [id, c] of chars) out.push({ ...c.character.draw(scene.poseAt(id, t), { camera, time: t, phys: scene.physAt(id, t) }), near: c.human ? bodyAt(c.human, t).y : 0 });
      return out.sort((a, b) => a.near - b.near); // who stands nearer to the viewer is drawn over the others
    },
    characters: () => [...chars.keys()],
  };
  return scene;
}

/** Expression track: each event blends from the state at its start time to its target. */
export function exprAt(events, t, figure = false) {
  let from = expressionParams("neutral"), to = from, t0 = 0, d = 0.001;
  const mix = (a, b, u) => { const o = {}; for (const k in b) o[k] = lerp(a[k], b[k], u); return o; };
  for (const e of events) {
    if (e.at > t) break;
    from = mix(from, to, ease.inOut((e.at - t0) / d));
    to = expressionParams(e.name, e.intensity, figure); t0 = e.at; d = e.dur;
  }
  return mix(from, to, ease.inOut((t - t0) / d));
}

/** Viseme timeline -> mouth params, with 70 ms coarticulation around each boundary. */
export function mouthAt(cues, t, h = 0.035) {
  const P = (v) => VISEMES[v] || VISEMES.X;
  let i = cues.findIndex((q) => t >= q.start && t < q.end);
  const cur = i >= 0 ? cues[i].value : "X";
  let a = P(cur), b = null, u = 0;
  if (i >= 0) {
    const next = cues[i + 1] && Math.abs(cues[i + 1].start - cues[i].end) < 1e-6 ? cues[i + 1].value : "X";
    const prev = cues[i - 1] && Math.abs(cues[i - 1].end - cues[i].start) < 1e-6 ? cues[i - 1].value : "X";
    if (t > cues[i].end - h) { b = P(next); u = 0.5 * smooth((t - (cues[i].end - h)) / h); }
    else if (t < cues[i].start + h) { b = P(prev); u = 0.5 * (1 - smooth((t - cues[i].start) / h)); }
  }
  const o = {};
  for (const k of MOUTH_KEYS) o[k] = b ? lerp(a[k], b[k], u) : a[k];
  return o;
}

/** Apply a JSON timeline (data, not code) to a scene. Events: expression, viseme-track, line, gesture, action, blink, look, key, and for figures move, watch, act, nod, hop. */
export function applyTimeline(scene, tl, { cues = {} } = {}) {
  if (tl.camera) scene.camera(tl.camera);
  for (const ch of tl.characters || []) for (const e of ch.events || []) {
    const id = ch.id;
    if (e.type === "expression") scene.setExpression(id, e.name, e.intensity ?? 1, e.duration ?? 0.3, { at: e.at });
    else if (e.type === "visemeTrack") scene.setVisemeTrack(id, cues[e.cues] || [], e.at + (e.offset ?? 0));
    else if (e.type === "line") scene.addLine(id, cues[e.cues] || [], e.at + (e.offset ?? 0));
    else if (e.type === "gesture") scene.gesture(id, e.name, e);
    else if (e.type === "action") scene.action(id, e.name, e);
    else if (e.type === "blink") scene.blink(id, { at: e.at, type: e.kind || "natural" });
    else if (["move", "watch", "act", "nod", "hop"].includes(e.type)) scene[e.type](id, e);
    else if (e.type === "look") scene.lookAt(id, e);
    else if (e.type === "key") scene.key(id, e.key, e.keys);
    else throw new Error(`unknown timeline event type "${e.type}"`);
  }
  return scene;
}
