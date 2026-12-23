import assert from 'node:assert/strict';
import test from 'node:test';
import { architecture, architectureLayout as layout } from '../index';
import { badgeOf, intersects, type Point, type Rect } from '../layout';

const nodes = Object.entries(layout.nodes);

test('no node overlaps another, and every node is inside its own lane', () => {
  nodes.forEach(([id, node], index) => {
    for (const [other, box] of nodes.slice(index + 1)) {
      assert.ok(!intersects(node, box), `${id} overlaps ${other}`);
    }
    const layer = architecture.nodes.find((candidate) => candidate.id === id)!.layer;
    const lane = layout.lanes.find((candidate) => candidate.id === layer)!;
    assert.ok(node.y >= lane.y && node.y + node.height <= lane.y + lane.height, id);
  });
});

test('every edge is right-angled, ends on its nodes and passes behind none', () => {
  for (const edge of architecture.edges) {
    const { points } = layout.edges[edge.id];
    const touches = (point: Point, box: Rect) =>
      intersects({ ...point, width: 0, height: 0 }, box, 0.5);
    assert.ok(touches(points[0], layout.nodes[edge.from]), edge.id);
    assert.ok(touches(points[points.length - 1], layout.nodes[edge.to]), edge.id);

    for (let index = 1; index < points.length; index += 1) {
      const a = points[index - 1];
      const b = points[index];
      assert.ok(a.x === b.x || a.y === b.y, `${edge.id} has a slanted segment`);
      const segment = {
        x: Math.min(a.x, b.x),
        y: Math.min(a.y, b.y),
        width: Math.abs(a.x - b.x),
        height: Math.abs(a.y - b.y),
      };
      for (const [id, node] of nodes) {
        const inside = {
          x: node.x + 1,
          y: node.y + 1,
          width: node.width - 2,
          height: node.height - 2,
        };
        assert.ok(!intersects(segment, inside), `${edge.id} passes behind ${id}`);
      }
    }
  }
});

test('no step label lies on a node, on a badge or on another label', () => {
  for (const flow of architecture.flows) {
    layout.labels[flow.id].forEach((labels, step) => {
      const where = `${flow.id} step ${step + 1}`;
      assert.equal(labels.length, new Set(labels.map((label) => label.edgeId)).size);
      labels.forEach((label, index) => {
        for (const [id, node] of nodes) {
          assert.ok(!intersects(label, node), `${where}: ${label.text} is on ${id}`);
          assert.ok(!intersects(label, badgeOf(node)), `${where}: ${label.text} is on a badge`);
        }
        for (const other of labels.slice(index + 1)) {
          assert.ok(!intersects(label, other), `${where}: ${label.text} is on ${other.text}`);
        }
      });
    });
  }
});
