import test from "node:test";
import assert from "node:assert/strict";
import { propose,evaluate } from "./classify.mjs";

const implementation = {
  full_name:"owner/habit-tracker",
  description:"Habit tracker",
  category:"habit",
  evidence:{readme:"Habit tracker features and installation",files:["src/app.tsx","src/model.ts"]},
};

test("recognizes an implementation while leaving ambiguous and scaffold matches pending",()=>{
  assert.equal(propose(implementation),"habit");
  assert.equal(propose({...implementation,description:"Todo app and habit tracker"}),null);
  assert.equal(propose({...implementation,evidence:{...implementation.evidence,files:["README.md","vite.config.ts"]}}),null);
  assert.equal(propose({...implementation,category:null}),null);
});
test("validation only uses independently labeled holdout and counts incorrect categories",()=>{
  const row={...implementation,split:"holdout"};
  assert.deepEqual(evaluate([
    {...row,review:{status:"verified",category:"habit"}},
    {...row,review:{status:"verified",category:"todo"}},
    {...row,split:"training",review:{status:"verified",category:"habit"}},
    {...row,review:null},
  ]),{reviewed:2,predicted:2,precision:0.5});
});
