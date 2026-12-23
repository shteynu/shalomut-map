export type Side = 'top' | 'right' | 'bottom' | 'left';

export interface ArchitectureTech {
  name: string;
  version?: string;
  kind: string;
}

export interface ArchitectureNode {
  id: string;
  layer: string;
  label: string;
  icon: string;
  col: number;
  row?: number;
  does: string;
  /** Written by the owner. Empty means unwritten, and the page then hides it. */
  why: string;
  runs_on: string;
  tech: ArchitectureTech[];
  inputs: string[];
  outputs: string[];
  files: string[];
}

export interface ArchitectureEdge {
  id: string;
  from: string;
  to: string;
  /** What is passed, not what the call is named. */
  label: string;
  both?: boolean;
  /** Optional anchors; without them the layout chooses. Positions are 0–1. */
  from_side?: Side;
  to_side?: Side;
  from_at?: number;
  to_at?: number;
  label_at?: number;
}

export type StepEdge = string | { id: string; reverse: true };

export interface ArchitectureStep {
  title: string;
  caption: string;
  nodes: string[];
  edges: StepEdge[];
}

export interface ArchitectureFlow {
  id: string;
  title: string;
  about: string;
  steps: ArchitectureStep[];
}

export interface ArchitectureConcept {
  id: string;
  name: string;
  what: string;
  how: string;
  why: string;
  nodes: string[];
  files: string[];
}

export interface ArchitectureData {
  layers: { id: string; label: string }[];
  nodes: ArchitectureNode[];
  edges: ArchitectureEdge[];
  groups: { id: string; label: string; nodes: string[] }[];
  flows: ArchitectureFlow[];
  concepts: ArchitectureConcept[];
}
