import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

const IMG = "output/dev/ref-imgzara2.jpg"; // licence unknown, so the GitHub copy does not have it

// newref.py analysis on the imgzara2 turnaround: three figures, the profile in the middle
test("newref: imgzara2 gives front, side, back with side in the middle", { skip: !existsSync(IMG) && `${IMG} is not in this copy` }, () => {
  const py = `import sys, json; sys.path.insert(0, 'tools'); import newref as n; r = n.analyse('${IMG}'); print(json.dumps([f['view'] for f in r[4]]))`;
  const views = JSON.parse(execFileSync("python", ["-W", "ignore", "-c", py], { encoding: "utf8" }));
  assert.deepEqual(views, ["front", "side", "back"]);
});
