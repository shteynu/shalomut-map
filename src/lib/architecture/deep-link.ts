import type { ArchitectureData } from './types';

export type ArchitectureView = 'play' | 'concepts' | 'stack';

export interface ArchitectureLink {
  view: ArchitectureView;
  flow: string;
  /** Zero-based here, one-based in the address, as the reader counts. */
  step: number | null;
  node: string | null;
  concept: string;
}

const VIEWS: readonly ArchitectureView[] = ['play', 'concepts', 'stack'];

/** Reads the address, falling back wherever it names something unknown. */
export function readArchitectureLink(
  params: Record<string, string | string[] | undefined>,
  data: ArchitectureData,
): ArchitectureLink {
  const read = (key: string) => {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const flow = data.flows.find(({ id }) => id === read('flow')) ?? data.flows[0];
  const step = Number(read('step'));
  return {
    view: VIEWS.find((view) => view === read('view')) ?? 'play',
    flow: flow.id,
    step: Number.isInteger(step) && step >= 1 && step <= flow.steps.length ? step - 1 : null,
    node: data.nodes.find(({ id }) => id === read('node'))?.id ?? null,
    concept:
      data.concepts.find(({ id }) => id === read('concept'))?.id ?? data.concepts[0].id,
  };
}

export function writeArchitectureLink(link: ArchitectureLink): string {
  const params = new URLSearchParams({ view: link.view });
  if (link.view === 'play') {
    params.set('flow', link.flow);
    if (link.step !== null) params.set('step', String(link.step + 1));
  }
  if (link.view === 'concepts') params.set('concept', link.concept);
  if (link.node) params.set('node', link.node);
  return `?${params.toString()}`;
}
