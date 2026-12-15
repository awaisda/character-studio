// Reference eye crop | ours at the same scale. Usage: node output/dev/face/eyecmp.mjs (after facescore.mjs wrote ours.svg)
import { writeFileSync } from "node:fs";
// crop in ref px: x 170..216, y 46..69 ; ours.svg canvas = 4 px per ref px, origin ref (163.5,20.3)
const vb = "170 46 46 23", ox = (170 - 163.5) * 4, oy = (46 - 20.3) * 4;
writeFileSync("output/dev/face/eyecmp.svg", `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="270"><svg x="0" width="550" height="270" viewBox="${vb}"><image href="../ref-imgzara2.jpg" width="640" height="384"/></svg><svg x="555" width="550" height="270" viewBox="${ox} ${oy} 184 92"><image href="ours.svg" width="240" height="240"/></svg></svg>`);
