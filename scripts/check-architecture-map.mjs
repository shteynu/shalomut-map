import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Fitness check for the architecture page's one data file.
 *
 * `/admin/architecture` renders `src/lib/architecture/architecture.json` and
 * nothing else, so a wrong entry there is a wrong statement about the system
 * that no compiler and no test of the product would notice: rename a file and
 * the page goes on naming the old one, upgrade a package and it goes on showing
 * the old version. Four rules:
 *
 * 1. Every id is unique, and every id an edge, step, group or concept names
 *    exists. A step's nodes include both ends of each edge it lights, because a
 *    bold edge that ends at an ordinary node reads as a drawing fault.
 * 2. Every listed file exists, spelled the way the disk spells it.
 * 3. A version is backed by a manifest and equal to it, and a model name
 *    appears in the deployment config. A version with no known source fails
 *    instead of being trusted.
 * 4. Nothing in the file looks like a secret or like a detail the owner asked
 *    to keep off the page: addresses, hostnames, e-mails, keys, environment
 *    variable names, hosting regions.
 *
 * What it cannot see: whether a sentence is true, whether an edge that should
 * be here is missing, and whether a new component deserves a node. Being green
 * says the map is consistent, never that it is complete.
 */

export const DATA_FILE = 'src/lib/architecture/architecture.json';

/** Where each displayed version is read from. */
const VERSION_SOURCES = {
  'Next.js': { npm: 'next' },
  React: { npm: 'react' },
  TypeScript: { npm: 'typescript' },
  'Tailwind CSS': { npm: 'tailwindcss' },
  'Lucide React': { npm: 'lucide-react' },
  Prisma: { npm: 'prisma' },
  'node-postgres': { npm: 'pg' },
  Playwright: { npm: '@playwright/test' },
  FastAPI: { pip: 'fastapi' },
  Uvicorn: { pip: 'uvicorn' },
  Pydantic: { pip: 'pydantic' },
  HTTPX: { pip: 'httpx' },
  Python: { image: 'python' },
};

const FORBIDDEN = [
  ['an address', /\b[a-z][a-z0-9+.-]*:\/\/\S+/iu],
  ['an e-mail address', /[\w.+-]+@[\w-]+\.[\w.-]+/u],
  [
    'a hostname',
    /\b(?:[a-z0-9-]+\.)+(?:com|net|org|io|co|app|dev|cloud|il)\b|\blocalhost\b|\b\d{1,3}(?:\.\d{1,3}){3}\b/iu,
  ],
  ['a private key', /-----BEGIN [A-Z ]+-----/u],
  [
    'a credential',
    /\b(?:AIza[\w-]{20,}|sk-[\w-]{16,}|gh[opsu]_\w{20,}|github_pat_\w{20,}|AKIA[A-Z0-9]{12,}|xox[abpr]-[\w-]{10,}|eyJ[\w-]{10,}\.[\w-]+)/u,
  ],
  ['a token-like string', /\b(?=[A-Za-z0-9+]*\d)(?=[A-Za-z0-9+]*[A-Za-z])[A-Za-z0-9+]{28,}={0,2}/u],
  [
    'an account or project id',
    /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/iu,
  ],
  ['an environment variable name', /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/u],
  [
    'a hosting region',
    /\b(?:frankfurt|seoul|(?:us|eu|ap|sa|ca|me|af|il)-(?:north|south|east|west|central)[a-z]*-\d)\b/iu,
  ],
];

const list = (value) => (Array.isArray(value) ? value : []);

function duplicates(items, kind) {
  const seen = new Set();
  return items.flatMap(({ id }) => {
    if (!id) return [`${kind} without an id`];
    if (seen.has(id)) return [`${kind} "${id}" is declared twice`];
    seen.add(id);
    return [];
  });
}

export function findReferenceProblems(data) {
  const problems = [];
  for (const [kind, key] of [
    ['layer', 'layers'],
    ['node', 'nodes'],
    ['edge', 'edges'],
    ['group', 'groups'],
    ['flow', 'flows'],
    ['concept', 'concepts'],
  ]) {
    if (!Array.isArray(data[key])) problems.push(`"${key}" is not a list`);
    problems.push(...duplicates(list(data[key]), kind));
  }

  const layers = new Set(list(data.layers).map(({ id }) => id));
  const nodes = new Set(list(data.nodes).map(({ id }) => id));
  const edges = new Map(list(data.edges).map((edge) => [edge.id, edge]));
  const needNode = (id, where) => {
    if (!nodes.has(id)) problems.push(`${where} names unknown node "${id}"`);
  };

  const cells = new Map();
  for (const node of list(data.nodes)) {
    if (!layers.has(node.layer)) {
      problems.push(`node "${node.id}" names unknown layer "${node.layer}"`);
    }
    const cell = `${node.layer}:${node.row ?? 0}:${node.col}`;
    if (cells.has(cell)) {
      problems.push(`node "${node.id}" sits on top of node "${cells.get(cell)}"`);
    }
    cells.set(cell, node.id);
  }
  for (const edge of edges.values()) {
    needNode(edge.from, `edge "${edge.id}"`);
    needNode(edge.to, `edge "${edge.id}"`);
  }
  for (const group of list(data.groups)) {
    for (const id of list(group.nodes)) needNode(id, `group "${group.id}"`);
  }
  for (const concept of list(data.concepts)) {
    for (const id of list(concept.nodes)) needNode(id, `concept "${concept.id}"`);
  }
  for (const flow of list(data.flows)) {
    list(flow.steps).forEach((step, index) => {
      const where = `flow "${flow.id}" step ${index + 1}`;
      if (list(step.nodes).length === 0) problems.push(`${where} visits no node`);
      for (const id of list(step.nodes)) needNode(id, where);
      for (const reference of list(step.edges)) {
        const id = typeof reference === 'string' ? reference : reference.id;
        const edge = edges.get(id);
        if (!edge) {
          problems.push(`${where} names unknown edge "${id}"`);
          continue;
        }
        if (typeof reference !== 'string' && reference.reverse && !edge.both) {
          problems.push(`${where} plays one-way edge "${id}" in reverse`);
        }
        for (const end of [edge.from, edge.to]) {
          if (!list(step.nodes).includes(end)) {
            problems.push(`${where} lights edge "${id}" but not its end "${end}"`);
          }
        }
      }
    });
  }
  return problems;
}

/** `exists` answers for a repository-relative path. */
export function findFileProblems(data, exists) {
  return [
    ...list(data.nodes).map((entry) => ['node', entry]),
    ...list(data.concepts).map((entry) => ['concept', entry]),
  ].flatMap(([kind, entry]) => {
    const files = list(entry.files);
    if (files.length === 0) {
      return [`${kind} "${entry.id}" lists no file that proves it`];
    }
    return files
      .filter((file) => !exists(file))
      .map((file) => `${kind} "${entry.id}" lists missing file "${file}"`);
  });
}

/** `resolveVersion` returns what the manifest says, or undefined. */
export function findVersionProblems(data, { resolveVersion, deployConfig }) {
  return list(data.nodes).flatMap((node) =>
    list(node.tech).flatMap((tech) => {
      if (tech.kind === 'model') {
        return deployConfig.includes(tech.name)
          ? []
          : [`node "${node.id}" names model "${tech.name}", which render.yaml does not`];
      }
      if (tech.version === undefined) return [];
      const source = VERSION_SOURCES[tech.name];
      if (!source) {
        return [`node "${node.id}" gives "${tech.name}" a version no manifest backs`];
      }
      const actual = resolveVersion(source);
      return actual === tech.version
        ? []
        : [`node "${node.id}" shows ${tech.name} ${tech.version}, the manifest says ${actual}`];
    }),
  );
}

export function findSecretProblems(value, where = 'data') {
  if (typeof value === 'string') {
    return FORBIDDEN.filter(([, pattern]) => pattern.test(value)).map(
      // The value itself is not printed: a CI log is one more place to leak it.
      ([what]) => `${where} looks like ${what}`,
    );
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, child]) =>
      findSecretProblems(child, `${where}.${key}`),
    );
  }
  return [];
}

/** Case matters on the deployment's file system even where it does not here. */
function existsExactly(root, file) {
  let directory = root;
  for (const part of file.split('/')) {
    if (part === '..' || !fs.existsSync(directory)) return false;
    if (!fs.statSync(directory).isDirectory()) return false;
    if (!fs.readdirSync(directory).includes(part)) return false;
    directory = path.join(directory, part);
  }
  return fs.statSync(directory).isFile();
}

function manifestReader(root) {
  const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
  const lock = JSON.parse(read('package-lock.json')).packages;
  const requirements = read('ai-analytics-service/requirements.txt');
  const dockerfile = read('Dockerfile');
  return ({ npm, pip, image }) => {
    if (npm) return lock[`node_modules/${npm}`]?.version;
    if (pip) return requirements.match(new RegExp(`^${pip}==([^\\s;]+)`, 'mu'))?.[1];
    return dockerfile.match(new RegExp(`^FROM ${image}:([\\d.]+)`, 'mu'))?.[1];
  };
}

function main() {
  const root = process.cwd();
  const data = JSON.parse(fs.readFileSync(path.join(root, DATA_FILE), 'utf8'));
  const problems = [
    ...findReferenceProblems(data),
    ...findFileProblems(data, (file) => existsExactly(root, file)),
    ...findVersionProblems(data, {
      resolveVersion: manifestReader(root),
      deployConfig: fs.readFileSync(path.join(root, 'render.yaml'), 'utf8'),
    }),
    ...findSecretProblems(data),
  ];

  if (problems.length > 0) {
    console.error('Architecture map check failed:');
    for (const problem of problems) console.error(`- ${DATA_FILE}: ${problem}`);
    process.exit(1);
  }

  const emptyWhys = [...data.nodes, ...data.concepts].filter(({ why }) => !why).length;
  console.log(
    `Architecture map check passed: ${data.nodes.length} nodes, ` +
      `${data.edges.length} edges, ${data.flows.length} flows and ` +
      `${data.concepts.length} concepts; ${emptyWhys} "why" texts are still the owner's to write.`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
