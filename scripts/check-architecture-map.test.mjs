import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findFileProblems,
  findReferenceProblems,
  findSecretProblems,
  findVersionProblems,
} from './check-architecture-map.mjs';

const sample = () => ({
  layers: [{ id: 'api' }],
  nodes: [
    { id: 'a', layer: 'api', col: 0, files: ['a.ts'], tech: [] },
    { id: 'b', layer: 'api', col: 1, files: ['b.ts'], tech: [] },
  ],
  edges: [{ id: 'a-b', from: 'a', to: 'b', label: 'Answers' }],
  groups: [{ id: 'g', nodes: ['a'] }],
  flows: [{ id: 'f', steps: [{ nodes: ['a', 'b'], edges: ['a-b'] }] }],
  concepts: [{ id: 'c', nodes: ['b'], files: ['b.ts'] }],
});

test('a consistent map passes every rule', () => {
  assert.deepEqual(findReferenceProblems(sample()), []);
  assert.deepEqual(findFileProblems(sample(), () => true), []);
  assert.deepEqual(findSecretProblems(sample()), []);
});

test('an unknown id is refused wherever it is named', () => {
  const breakages = [
    (map) => (map.edges[0].to = 'ghost'),
    (map) => (map.groups[0].nodes = ['ghost']),
    (map) => (map.concepts[0].nodes = ['ghost']),
    (map) => map.flows[0].steps[0].nodes.push('ghost'),
    (map) => map.flows[0].steps[0].edges.push('ghost'),
    (map) => (map.nodes[0].layer = 'ghost'),
  ];
  for (const damage of breakages) {
    const map = sample();
    damage(map);
    assert.match(findReferenceProblems(map).join('\n'), /unknown .*"ghost"/u);
  }
});

test('duplicates, stacked nodes and half-lit edges are refused', () => {
  const twice = sample();
  twice.nodes.push({ ...twice.nodes[0], col: 5 });
  assert.match(findReferenceProblems(twice).join(), /declared twice/u);

  const stacked = sample();
  stacked.nodes[1].col = 0;
  assert.match(findReferenceProblems(stacked).join(), /sits on top of/u);

  const halfLit = sample();
  halfLit.flows[0].steps[0].nodes = ['a'];
  assert.match(findReferenceProblems(halfLit).join(), /not its end "b"/u);
});

test('only a two-way edge may be played in reverse', () => {
  const map = sample();
  map.flows[0].steps[0].edges = [{ id: 'a-b', reverse: true }];
  assert.match(findReferenceProblems(map).join(), /one-way edge/u);
  map.edges[0].both = true;
  assert.deepEqual(findReferenceProblems(map), []);
});

test('a missing file and an entry with no file are refused', () => {
  const map = sample();
  map.concepts[0].files = [];
  const problems = findFileProblems(map, (file) => file !== 'a.ts').join('\n');
  assert.match(problems, /missing file "a\.ts"/u);
  assert.match(problems, /concept "c" lists no file/u);
});

test('a version must equal its manifest, and must have one', () => {
  const check = (tech) =>
    findVersionProblems(
      { nodes: [{ id: 'a', tech: [tech] }] },
      { resolveVersion: () => '2.0.0', deployConfig: 'model: real-model' },
    ).join();
  assert.equal(check({ name: 'React', version: '2.0.0' }), '');
  assert.equal(check({ name: 'PostgreSQL', kind: 'database' }), '');
  assert.match(check({ name: 'React', version: '1.0.0' }), /manifest says 2\.0\.0/u);
  assert.match(check({ name: 'Unknown', version: '1.0' }), /no manifest backs/u);
  assert.equal(check({ name: 'real-model', kind: 'model' }), '');
  assert.match(check({ name: 'imagined', kind: 'model' }), /render\.yaml does not/u);
});

test('secrets and withheld details are refused without being printed', () => {
  // Assembled at run time so that no scanner reads this file as a leak.
  const key = ['AI', 'za', 'x'.repeat(30)].join('');
  for (const value of [
    key,
    'https://service.example/health',
    'service.example.com',
    'person@example.org',
    'postgres://db/x',
    'DATABASE_URL',
    'eu-central-1',
    'a1'.repeat(20),
    '123e4567-e89b-12d3-a456-426614174000',
  ]) {
    const problems = findSecretProblems({ nodes: [{ does: `see ${value}` }] });
    assert.ok(problems.length > 0, `let through: ${value.slice(0, 12)}`);
    assert.ok(!problems.join().includes(value));
    assert.match(problems[0], /^data\.nodes\.0\.does looks like/u);
  }
});

test('ordinary paths, versions and prose are not mistaken for secrets', () => {
  for (const value of [
    'src/lib/repositories/prisma/prisma-ai-analysis-run.repository.ts',
    'src/app/api/rounds/[roundId]/ai-insights/route.ts',
    'gemini-3.5-flash',
    'Next.js 16.2.9',
    'Upstash Redis (if configured)',
  ]) {
    assert.deepEqual(findSecretProblems(value), []);
  }
});
