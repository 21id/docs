// The verifiers published in the docs must give the published results.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { verifyLaunch } from "../snippets/verify.mjs";

const vectors = JSON.parse(readFileSync("snippets/vectors.json", "utf8"));

test("Node.js sample holds for the test vectors", async () => {
  for (const { data, appId, now, expect, name } of vectors.cases) {
    const result = await verifyLaunch(data, { appId, now, keys: vectors.keys }).then(() => "ok", (error) => error.message);
    assert.equal(result, expect, name);
  }
});

test("Python sample holds for the test vectors", () => {
  const script = `
import json, sys
sys.path.insert(0, "snippets")
from verify import verify_launch
v = json.load(open("snippets/vectors.json"))
for c in v["cases"]:
    try:
        verify_launch(c["data"], c["appId"], v["keys"], c["now"]); result = "ok"
    except ValueError as error:
        result = str(error)
    assert result == c["expect"], c["name"]
`;
  execFileSync(process.env.PYTHON ?? "python3", ["-B", "-c", script]);
});
