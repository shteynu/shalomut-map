import source from './architecture.json';
import { layOutArchitecture } from './layout';
import type { ArchitectureData } from './types';

/**
 * The architecture page's data. `scripts/check-architecture-map.mjs` holds the
 * rules the compiler cannot: ids that resolve, files that exist, versions that
 * match their manifests, and nothing that looks like a secret.
 */
export const architecture = source as unknown as ArchitectureData;

export const architectureLayout = layOutArchitecture(architecture);
