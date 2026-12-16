// Scene backdrops, plain SVG drawn in world units (ground y = 0), so they move with the camera. Original drawings.
const world = (cam, body) => `<rect width="1280" height="720" fill="#BFE3F2"/><g transform="translate(${cam.cx - cam.x * cam.zoom} ${cam.cy - cam.y * cam.zoom}) scale(${cam.zoom})">${body}</g>`;
const R = (x, y, w, h, fill, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;

/** A house courtyard: wall with a door and a window, a tree on the right with a kite caught in it. KITE is where people look. */
export const KITE = { x: 585, y: -520 };
// the air moves everything loose: t in seconds, slow gusts under quicker flutter
const gust = (t, d = 0) => 0.6 * Math.sin(t * 1.1 + d) + 0.4 * Math.sin(t * 2.7 + d * 1.7), f1 = (v) => v.toFixed(2);
const kite = (t) => `<g transform="translate(${f1(KITE.x + 5 * gust(t))} ${f1(KITE.y + 3 * gust(t, 1))}) rotate(${f1(18 + 7 * gust(t, 0.4))})"><path d="M0 46 C${f1(10 + 9 * gust(t, -0.5))} 80 ${f1(-16 + 14 * gust(t, -1))} 96 ${f1(-2 + 18 * gust(t, -1.5))} 132 C${f1(6 + 22 * gust(t, -1.9))} 150 ${f1(-8 + 24 * gust(t, -2.3))} 160 ${f1(-4 + 28 * gust(t, -2.7))} 176" fill="none" stroke="#8A3F63" stroke-width="2"/><path d="M0 -50 L42 0 L0 46 L-42 0 Z" fill="#E2483D" stroke="#5E1F1B" stroke-width="2.4"/><path d="M0 -50 L42 0 L0 0 Z M0 46 L-42 0 L0 0 Z" fill="#F7C948"/><path d="M0 -50 V46 M-42 0 Q0 -30 42 0" fill="none" stroke="#5E1F1B" stroke-width="1.8"/></g>`;
const bricks = Array.from({ length: 34 }, (_, i) => R(-880 + ((i * 317) % 1500), -455 + ((i * 97) % 11) * 36, 46, 14, "#E3C7A1", 'rx="2"')).join("");
const leaf = (t, d, k, body) => `<g transform="translate(${f1(k * gust(t, d))} ${f1(0.5 * k * gust(t, d + 1))}) rotate(${f1(0.16 * k * gust(t, d + 0.5))} 640 -430)">${body}</g>`;
const courtyard = (cam, t = 0) => world(cam, R(-1400, -2000, 3200, 1400, "#BFE3F2") +
  `<g fill="#FFFFFF" opacity=".85" transform="translate(${f1(6 * t)} 0)"><ellipse cx="-330" cy="-690" rx="90" ry="22"/><ellipse cx="-280" cy="-706" rx="56" ry="24"/><ellipse cx="230" cy="-720" rx="80" ry="20"/></g>` +
  R(-1400, -600, 3200, 560, "#EED9B8") + R(-1400, -612, 3200, 20, "#C58F5C") + bricks + R(-1400, -70, 3200, 40, "#D9B98F") +
  R(-90, -420, 150, 350, "#7A4B2E", 'rx="4"') + R(-78, -408, 60, 326, "#93603C") + R(-12, -408, 60, 326, "#93603C") + `<circle cx="-24" cy="-236" r="5" fill="#E3BE4F"/>` +
  R(-520, -440, 170, 150, "#7A4B2E", 'rx="4"') + R(-508, -428, 146, 126, "#9CCBDD") + R(-438, -428, 6, 126, "#7A4B2E") + R(-508, -370, 146, 6, "#7A4B2E") +
  R(-1400, -36, 3200, 900, "#D8CBB5") + R(-1400, -36, 3200, 3, "#B9A88B") + [120, 260, 440].map((y) => R(-1400, y, 3200, 2, "#C9BBA2")).join("") +
  `<path d="M600 -20 C612 -180 596 -300 610 -420 L650 -420 C640 -300 652 -180 668 -20 Z" fill="#7B5536"/><path d="M618 -330 C590 -380 570 -410 552 -430 L566 -440 C590 -420 616 -396 634 -360 Z" fill="#7B5536"/>` +
  `<g fill="#5E9C54">` + leaf(t, 0, 4, `<circle cx="640" cy="-560" r="120"/><circle cx="740" cy="-500" r="100"/>`) + leaf(t, 0.7, 7, `<circle cx="560" cy="-610" r="70"/><circle cx="700" cy="-640" r="100"/>`) + `</g><g fill="#74B267">` + leaf(t, 1.1, 8, `<circle cx="620" cy="-600" r="64"/><circle cx="710" cy="-560" r="56"/>`) + leaf(t, 1.6, 10, `<circle cx="560" cy="-625" r="40"/>`) + `</g>` + kite(t) +
  `<g><path d="M-640 -30 L-560 -30 L-572 30 L-628 30 Z" fill="#B8623B"/><g fill="#4F8C4A" transform="rotate(${f1(2.5 * gust(t, 2))} -600 -30)"><ellipse cx="-600" cy="-70" rx="14" ry="46"/><ellipse cx="-626" cy="-58" rx="12" ry="40" transform="rotate(-28 -626 -58)"/><ellipse cx="-574" cy="-58" rx="12" ry="40" transform="rotate(28 -574 -58)"/></g></g>`);
export const BACKDROPS = { courtyard };
