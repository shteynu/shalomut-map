import type { CSSProperties } from "react";
import {
  badgeOf,
  edgeIdOf,
  type ArchitectureLayout,
  type EdgeLayout,
  type LabelLayout,
} from "@/lib/architecture/layout";
import type { ArchitectureData, StepEdge } from "@/lib/architecture/types";
import { ArchitectureIcon } from "./architecture-icon";

/** Units of the drawing per second, so that every dot moves at one speed. */
const DOT_SPEED = 60;
const ARROW = 7;
const BOLD_ARROW = 11;

export const layerStyle = (data: ArchitectureData, layerId: string) =>
  ({
    "--arch-color": `var(--arch-layer-${data.layers.findIndex(({ id }) => id === layerId)})`,
  }) as CSSProperties;

function arrowhead(edge: EdgeLayout, atStart: boolean, size: number) {
  const points = atStart ? [...edge.points].reverse() : edge.points;
  const tip = points[points.length - 1];
  const before = points[points.length - 2];
  const dx = Math.sign(tip.x - before.x);
  const dy = Math.sign(tip.y - before.y);
  const back = { x: tip.x - dx * size, y: tip.y - dy * size };
  const half = size / 2 + 0.5;
  return `M${tip.x} ${tip.y}L${back.x - dy * half} ${back.y - dx * half}L${back.x + dy * half} ${back.y + dx * half}Z`;
}

function Dot({ edge, reverse, delay }: { edge: EdgeLayout; reverse: boolean; delay: number }) {
  const seconds = Math.max(1.2, edge.length / DOT_SPEED);
  return (
    <circle className="arch-dot" r="2.6">
      <animateMotion
        path={edge.path}
        dur={`${seconds.toFixed(2)}s`}
        begin={`${(-delay * seconds).toFixed(2)}s`}
        repeatCount="indefinite"
        calcMode="linear"
        keyPoints={reverse ? "1;0" : "0;1"}
        keyTimes="0;1"
      />
    </circle>
  );
}

export function ArchitectureMap({
  data,
  layout,
  activeNodes,
  activeEdges,
  doneNodes,
  labels,
  stepNumber,
  selected,
  moving,
  onSelect,
}: {
  data: ArchitectureData;
  layout: ArchitectureLayout;
  activeNodes: readonly string[];
  activeEdges: readonly StepEdge[];
  doneNodes: readonly string[];
  labels: readonly LabelLayout[];
  /** The number on the badge of an active node; without it there is no badge. */
  stepNumber?: number;
  selected: string | null;
  moving: boolean;
  onSelect: (nodeId: string) => void;
}) {
  const layerOf = (nodeId: string) => data.nodes.find(({ id }) => id === nodeId)!.layer;
  const active = new Map(activeEdges.map((reference) => [edgeIdOf(reference), reference]));
  // Bold edges are painted last, so that no ordinary line crosses over them.
  const edges = [...data.edges].sort(
    (a, b) => Number(active.has(a.id)) - Number(active.has(b.id)),
  );

  return (
    <div className="arch-map" tabIndex={-1}>
      <svg
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        preserveAspectRatio="xMidYMin meet"
        role="group"
        aria-label="Architecture map"
      >
        {layout.lanes.map((lane) => (
          <g key={lane.id} style={layerStyle(data, lane.id)}>
            <rect className="arch-lane" x={lane.x} y={lane.y} width={lane.width} height={lane.height} rx="10" />
            <text className="arch-lane-label" x="12" y={lane.y + 20}>
              {lane.label}
            </text>
          </g>
        ))}

        {layout.groups.map((group) => (
          <g key={group.id}>
            <rect className="arch-group" x={group.x} y={group.y} width={group.width} height={group.height} rx="18" />
          </g>
        ))}

        {edges.map((edge) => {
          const placed = layout.edges[edge.id];
          const reference = active.get(edge.id);
          const reversed = typeof reference === "object";
          const forward = !reversed;
          const arrow = reference ? BOLD_ARROW : ARROW;
          const backward = reference ? reversed : Boolean(edge.both);
          return (
            <g
              key={edge.id}
              className={reference ? "arch-edge arch-edge-active" : "arch-edge"}
              style={layerStyle(data, layerOf(edge.from))}
              data-edge={edge.id}
            >
              <path className="arch-edge-line" d={placed.path} />
              {forward ? <path className="arch-arrow" d={arrowhead(placed, false, arrow)} /> : null}
              {backward ? <path className="arch-arrow" d={arrowhead(placed, true, arrow)} /> : null}
              {moving && forward ? <Dot edge={placed} reverse={false} delay={0} /> : null}
              {moving && forward && (reference || !edge.both) ? (
                <Dot edge={placed} reverse={false} delay={0.5} />
              ) : null}
              {moving && backward ? <Dot edge={placed} reverse delay={0.25} /> : null}
              {moving && backward && reference ? <Dot edge={placed} reverse delay={0.75} /> : null}
            </g>
          );
        })}

        {layout.groups.map((group) => (
          <g key={group.id} className="arch-group-label">
            <rect {...group.labelBox} rx="4" />
            <text x={group.labelBox.x + group.labelBox.width / 2} y={group.labelBox.y + 9.5}>
              {group.label}
            </text>
          </g>
        ))}

        {data.nodes.map((node) => {
          const box = layout.nodes[node.id];
          const badge = badgeOf(box);
          const isActive = activeNodes.includes(node.id);
          const isDone = !isActive && doneNodes.includes(node.id);
          const state = isActive
            ? stepNumber
              ? `, part of step ${stepNumber}`
              : ", part of this concept"
            : isDone
              ? ", visited in an earlier step"
              : "";
          return (
            <g
              key={node.id}
              className={`arch-node${isActive ? " arch-node-active" : ""}${selected === node.id ? " arch-node-selected" : ""}`}
              style={layerStyle(data, node.layer)}
              role="button"
              tabIndex={0}
              aria-label={`${node.label}${state}`}
              aria-expanded={selected === node.id}
              data-node={node.id}
              onClick={() => onSelect(node.id)}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                onSelect(node.id);
              }}
            >
              <rect className="arch-node-focus" x={box.x - 4} y={box.y - 4} width={box.width + 8} height={box.height + 8} rx="17" />
              <rect className="arch-node-box" {...box} rx="14" />
              <g className="arch-node-icon">
                <ArchitectureIcon name={node.icon} x={box.x + 10} y={box.y + 15} size={18} />
              </g>
              <text className="arch-node-label" x={box.x + 34} y={box.y + 28.5}>
                {node.label}
              </text>
              {(isActive && stepNumber) || isDone ? (
                <g className={isDone ? "arch-badge arch-badge-done" : "arch-badge"}>
                  <circle cx={badge.x + 10} cy={badge.y + 10} r="9.5" />
                  {isDone ? (
                    <path d={`M${badge.x + 6} ${badge.y + 10.3}l2.800 2.800 5.200-5.800`} />
                  ) : (
                    <text x={badge.x + 10} y={badge.y + 14}>
                      {stepNumber}
                    </text>
                  )}
                </g>
              ) : null}
            </g>
          );
        })}

        {labels.map((label) => {
          const edge = data.edges.find(({ id }) => id === label.edgeId)!;
          return (
            <g key={label.edgeId} className="arch-pill" style={layerStyle(data, layerOf(edge.from))}>
              <rect x={label.x} y={label.y} width={label.width} height={label.height} rx="9" />
              <text x={label.x + label.width / 2} y={label.y + 12.7}>
                {label.text}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
