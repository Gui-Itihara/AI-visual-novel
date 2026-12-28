import test from "node:test";
import assert from "node:assert/strict";
import { createNavigation } from "./navigation.js";
import { affordancesFor } from "./affordances.js";
import { LAB_LAYOUT, LAB_TILE, LAB_TREES, LAB_OBJECTS, LAB_SPAWN, labBoxes, labDestinations } from "../labWorld.js";

test("laboratório: todo objeto é alcançável e oferece suas ações", () => {
  const nav = createNavigation({ layout: LAB_LAYOUT, tile: LAB_TILE, circles: LAB_TREES, boxes: labBoxes() });
  const list = labDestinations(nav);
  assert.equal(list.length, LAB_OBJECTS.length + 2);
  for (const d of list) {
    assert.ok(nav.findPath(LAB_SPAWN, d).length, d.name);
    assert.ok(affordancesFor(d).length, d.name);
  }
});
