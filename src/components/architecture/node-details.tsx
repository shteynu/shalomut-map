import { X } from "lucide-react";
import type { ArchitectureData } from "@/lib/architecture/types";
import { layerStyle } from "./architecture-map";

function List({ title, items, code }: { title: string; items: string[]; code?: boolean }) {
  if (items.length === 0) return null;
  return (
    <section>
      <h3>{title}</h3>
      <ul>
        {items.map((item) => (
          <li key={item}>{code ? <code>{item}</code> : item}</li>
        ))}
      </ul>
    </section>
  );
}

export function NodeDetails({
  data,
  nodeId,
  side,
  onClose,
}: {
  data: ArchitectureData;
  nodeId: string;
  side: "left" | "right";
  onClose: () => void;
}) {
  const node = data.nodes.find(({ id }) => id === nodeId)!;
  const labelOf = (id: string) => data.nodes.find((candidate) => candidate.id === id)!.label;
  const connections = data.edges
    .filter(({ from, to }) => from === nodeId || to === nodeId)
    .map((edge) => {
      const outgoing = edge.from === nodeId;
      const other = labelOf(outgoing ? edge.to : edge.from);
      const direction = edge.both ? "↔" : outgoing ? "→" : "←";
      return `${direction} ${other}: ${edge.label}`;
    });

  return (
    <aside
      className={`arch-panel arch-details arch-panel-${side}`}
      style={layerStyle(data, node.layer)}
      aria-label={`Details: ${node.label}`}
    >
      <header>
        <div>
          <p className="arch-eyebrow">
            {data.layers.find(({ id }) => id === node.layer)!.label}
          </p>
          <h2>{node.label}</h2>
        </div>
        <button type="button" className="arch-icon-button" onClick={onClose} aria-label="Close details">
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      <div className="arch-panel-body" key={nodeId} tabIndex={0} role="group" aria-label={`About ${node.label}`}>
        <p>{node.does}</p>
        {node.why ? (
          <section>
            <h3>Why</h3>
            <p>{node.why}</p>
          </section>
        ) : null}
        <section>
          <h3>Runs on</h3>
          <p>{node.runs_on}</p>
        </section>
        <List
          title="Technologies"
          items={node.tech.map((tech) => (tech.version ? `${tech.name} ${tech.version}` : tech.name))}
        />
        <List title="Inputs" items={node.inputs} />
        <List title="Outputs" items={node.outputs} />
        <List title="Connections" items={connections} />
        <List
          title="Concepts"
          items={data.concepts.filter(({ nodes }) => nodes.includes(nodeId)).map(({ name }) => name)}
        />
        <List title="Files" items={node.files} code />
      </div>
    </aside>
  );
}
