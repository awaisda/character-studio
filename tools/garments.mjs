// What a character really wears, read from the drawn picture itself, so a sheet can never name a garment
// or a colour that is not on the figure.
const part = (it) => it.id.slice(it.id.indexOf(".") + 1);

/** Drawn items (character.draw(...).items) + spec.outfit -> [{ name, colour, has(item) }], only garments that are drawn. */
export function garments(items, outfit, figure) {
  if (figure) return named(items, [
    [{ tshirt: "T-shirt", shirt: "Shirt", kurta: "Kurta", frock: "Frock" }[outfit.top] + (outfit.pattern === "stripes" ? " (striped)" : outfit.pattern === "border" ? " (border)" : ""), outfit.over === "cardigan" ? /^top/ : /^(top|sleeve)/, "top"],
    [{ waistcoat: "Waistcoat", cardigan: "Open cardigan" }[outfit.over], outfit.over === "cardigan" ? /^(over|sleeve)/ : /^over/, "over"],
    ["Dupatta", /^scarf/, "scarfL"],
    [{ pants: "Trousers", shalwar: "Shalwar", shorts: "Shorts" }[outfit.bottom], outfit.bottom === "shorts" ? /^(pants|short)/ : /^(pants|leg)/, outfit.bottom === "shorts" ? "shortL" : "legL"],
    [outfit.socks === "knee" ? "Knee socks" : "Ankle socks", /^sock/, "sockL"],
    [outfit.shoes === "sneakers" ? "Sneakers" : "Loafers", /^shoe/, "shoeL"],
  ]);
  const o = Array.isArray(outfit) ? {} : outfit ?? {}, long = o.top === "cardigan", bare = o.top === "shirt", tee = o.top === "tshirt", whole = { hoodie: "Hoodie", kurta: "Kurta" }[o.top], pants = o.bottom === "pants";
  const all = [
    whole && [whole, /^(vest|hoodie|kurta|cloth|arm[LR]|sleeve|shirt\.collarBand)/, "vest.lit"],
    !whole && !bare && !tee && [long ? "Cardigan" : "Sweater vest", long ? /^(vest|cardigan|arm[LR]|sleeve)/ : /^vest/, "vest.lit"],
    !whole && [tee ? "T-shirt" : "Shirt", bare || tee ? /^(shirt|tshirt|cloth|sleeve|vest)/ : long ? /^shirt/ : /^(shirt|sleeve)/, bare || tee ? "vest.lit" : "shirt"],
    ["Ribbon tie", /^tie/, "tie.loopL"],
    pants ? ["Trousers", /^(pants|leg[LR])/, "legL.lit"] : [o.skirtPattern === "plaid" ? "Plaid skirt" : "Pleated skirt", /^skirt/, "skirt.lit"],
    [o.socks === "ankle" ? "Ankle socks" : "Knee socks", /^sock[LR]/, "sockL"],
    [o.shoes === "sneakers" ? "Sneakers" : "Loafers", /^shoe[LR]/, "shoeL"],
  ];
  return named(items, all.filter(Boolean));
}
/** Only the garments whose own item is drawn and which the rig can name. */
const named = (items, all) => all.filter(([name]) => name).flatMap(([name, re, id]) => {
    const it = items.find((i) => i.kind === "path" && part(i) === id);
    return it ? [{ name, colour: it.fill, has: (i) => i.kind !== "path" || re.test(part(i)) }] : [];
  });

/** Camera that fits the drawn paths of `items` (drawn with { x: 0, y: 0, zoom: 1, cx: 0, cy: 0 }) into a w x h cell. */
export function fitCamera(items, w, h, margin = 18) {
  const xs = [], ys = [];
  // the last two numbers of every path command are its end point
  for (const it of items) if (it.kind === "path") for (const c of it.d.match(/[A-Za-z][^A-Za-z]*/g) ?? []) { const n = c.match(/-?\d+(\.\d+)?/g); if (n?.length >= 2) { xs.push(+n.at(-2)); ys.push(+n.at(-1)); } }
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const zoom = Math.min((w - 2 * margin) / (x1 - x0), (h - 2 * margin - 26) / (y1 - y0)); // 26: the name strip at the bottom
  return { x: 0, y: 0, zoom, cx: w / 2 - (zoom * (x0 + x1)) / 2, cy: (h - 26) / 2 - (zoom * (y0 + y1)) / 2 };
}
