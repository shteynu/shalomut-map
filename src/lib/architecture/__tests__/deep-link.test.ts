import assert from 'node:assert/strict';
import test from 'node:test';
import { architecture } from '../index';
import { readArchitectureLink, writeArchitectureLink } from '../deep-link';

const read = (query: string) =>
  readArchitectureLink(Object.fromEntries(new URLSearchParams(query)), architecture);

test('a link to a view, flow, step and node survives the round trip', () => {
  const flow = architecture.flows[1];
  const link = { ...read(''), flow: flow.id, step: 2, node: architecture.nodes[3].id };
  assert.deepEqual(read(writeArchitectureLink(link)), link);

  const concept = { ...read('view=concepts'), concept: architecture.concepts[4].id };
  assert.deepEqual(read(writeArchitectureLink(concept)), concept);
});

test('an address that names nothing real opens the default view', () => {
  const link = read('view=ghost&flow=ghost&step=99&node=ghost&concept=ghost');
  assert.deepEqual(link, {
    view: 'play',
    flow: architecture.flows[0].id,
    step: null,
    node: null,
    concept: architecture.concepts[0].id,
  });
  assert.equal(read('step=0').step, null);
  assert.equal(read('step=1').step, 0);
});
