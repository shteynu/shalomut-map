import assert from "node:assert/strict";
import test from "node:test";
import { architecture } from "@/lib/architecture";
import { ARCHITECTURE_ICONS } from "../architecture-icon";

test("every node names a glyph that is drawn, since a missing one renders nothing", () => {
  for (const node of architecture.nodes) {
    assert.ok(ARCHITECTURE_ICONS.includes(node.icon), `${node.id}: ${node.icon}`);
  }
});
