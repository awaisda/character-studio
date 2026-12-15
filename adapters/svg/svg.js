// DrawList -> SVG. Two adapters: a string serializer (Node, sheets) and a DOM renderer that only
// touches attributes that changed (browser preview, video frames).
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const ATTRS = [["d", "d"], ["fill", "fill"], ["stroke", "stroke"], ["sw", "stroke-width"], ["opacity", "opacity"]];

export function defsSvg(defs) {
  return defs.map((g) => `<linearGradient id="${esc(g.id)}" x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}">` +
    g.stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("") + "</linearGradient>").join("");
}

/** layers: array of { items, defs }. hidden: set of id prefixes to skip. */
export function toSvg(layers, { width = 1280, height = 720, background = null, extra = "", hidden = new Set(), only = null, overlay = "" } = {}) {
  let defs = "", body = "";
  const seen = new Set();
  for (const L of layers) {
    for (const g of L.defs || []) if (!seen.has(g.id)) { seen.add(g.id); defs += defsSvg([g]); }
    for (const it of L.items) if (it.kind === "clip") defs += `<clipPath id="${esc(it.id)}"><path d="${it.d}"/></clipPath>`;
    for (const it of L.items) {
      if (it.kind !== "path" || isHidden(it, hidden)) continue;
      if (only && ![...only].some((o) => it.id.includes(o))) continue;
      let a = `<path id="${esc(it.id)}" d="${it.d}" fill="${it.fill}"`;
      if (it.stroke) a += ` stroke="${it.stroke}" stroke-width="${round(it.sw)}" stroke-linejoin="round" stroke-linecap="round"`;
      if (it.opacity !== undefined) a += ` opacity="${it.opacity}"`;
      if (it.clip) a += ` clip-path="url(#${esc(it.clip)})"`;
      body += a + "/>";
    }
  }
  const bg = background ? `<rect width="${width}" height="${height}" fill="${background}"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs>${defs}</defs>${bg}${extra}${body}${overlay}</svg>`;
}
const round = (n) => Math.round(n * 100) / 100;
function isHidden(it, hidden) {
  for (const h of hidden) if (it.id.startsWith(h) || (it.parent && it.parent.startsWith(h))) return true;
  return false;
}

/** Keyed DOM renderer: creates each node once, then updates only changed attributes and order. */
export class DomRenderer {
  constructor(svg) {
    this.svg = svg; this.ns = "http://www.w3.org/2000/svg";
    this.defs = svg.querySelector("defs") || svg.appendChild(document.createElementNS(this.ns, "defs"));
    this.layer = svg.appendChild(document.createElementNS(this.ns, "g"));
    this.nodes = new Map(); this.clips = new Map(); this.order = ""; this.writes = 0; this.gradients = new Set();
  }
  render(layers, hidden = new Set()) {
    const live = new Set(), seq = [];
    for (const L of layers) {
      for (const g of L.defs || []) if (!this.gradients.has(g.id)) {
        this.gradients.add(g.id);
        this.defs.insertAdjacentHTML("beforeend", defsSvg([g]));
      }
      for (const it of L.items) {
        if (it.kind === "clip") {
          let c = this.clips.get(it.id);
          if (!c) { c = document.createElementNS(this.ns, "clipPath"); c.id = it.id; c.appendChild(document.createElementNS(this.ns, "path")); this.defs.appendChild(c); this.clips.set(it.id, c); }
          const pth = c.firstChild;
          if (pth.getAttribute("d") !== it.d) { pth.setAttribute("d", it.d); this.writes++; }
          continue;
        }
        if (it.kind !== "path") continue;
        live.add(it.id);
        let n = this.nodes.get(it.id);
        if (!n) { n = document.createElementNS(this.ns, "path"); n.id = it.id; n.setAttribute("stroke-linejoin", "round"); n.setAttribute("stroke-linecap", "round"); this.nodes.set(it.id, n); n._v = {}; }
        const vis = isHidden(it, hidden) ? "none" : "";
        if (n._v.display !== vis) { n.style.display = vis; n._v.display = vis; this.writes++; }
        for (const [k, attr] of ATTRS) {
          const v = it[k] === undefined ? null : k === "sw" ? round(it[k]) : it[k];
          if (n._v[k] !== v) { if (v === null) n.removeAttribute(attr); else n.setAttribute(attr, v); n._v[k] = v; this.writes++; }
        }
        const cp = it.clip ? `url(#${it.clip})` : null;
        if (n._v.clip !== cp) { if (cp) n.setAttribute("clip-path", cp); else n.removeAttribute("clip-path"); n._v.clip = cp; this.writes++; }
        seq.push(it.id);
      }
    }
    for (const [id, n] of this.nodes) if (!live.has(id)) { n.remove(); this.nodes.delete(id); this.order = ""; }
    const key = seq.join("|");
    if (key !== this.order) { for (const id of seq) this.layer.appendChild(this.nodes.get(id)); this.order = key; }
    return seq.length;
  }
}
