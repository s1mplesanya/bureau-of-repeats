import test from "node:test";
import assert from "node:assert/strict";
import { categories, imprintFaces, makeImprint } from "../src/lib/imprint.ts";

const day = "2026-11-27";
test("plates account for every repository in its own category", () => {
  for (const values of [[0,0,0],[1,0,0],[56,38,62],[700,0,800],[501,500,500],[33333,22222,44444]]) {
    const counts = Object.fromEntries(categories.map((category,i) => [category,values[i]]));
    const result = makeImprint(day,counts);
    const total = values.reduce((sum,value)=>sum+value,0);
    if (total <= 1500) assert.equal(result.plates.length,total);
    assert.ok(result.plates.length <= 1502);
    for (const category of categories) {
      assert.equal(result.plates.filter(plate=>plate.category===category).reduce((sum,plate)=>sum+plate.weight,0),counts[category]);
    }
    assert.ok(imprintFaces(result.plates,1).every(face=>face.points.flat().every(Number.isFinite)));
  }
});

test("a growing day keeps existing plate centers and reproduces its geometry", () => {
  const counts = {habit:56,expense:38,todo:62};
  const first = makeImprint(day,counts);
  const next = makeImprint(day,{...counts,habit:57});
  assert.deepEqual(makeImprint(day,counts),first);
  for (const [i, {ridge}] of first.plates.entries()) {
    const other = next.plates[i<counts.habit ? i : i+1].ridge;
    assert.deepEqual([other.x,other.y,other.z],[ridge.x,ridge.y,ridge.z]);
  }
});
