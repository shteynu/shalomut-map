import type { ArchitectureData, ArchitectureTech } from "@/lib/architecture/types";
import { layerStyle } from "./architecture-map";

export function TechStack({
  data,
  onSelect,
}: {
  data: ArchitectureData;
  onSelect: (nodeId: string) => void;
}) {
  return (
    <div className="arch-stack" tabIndex={0} role="region" aria-label="Tech stack">
      <table>
        <thead>
          <tr>
            <th scope="col">Technology</th>
            <th scope="col">Version</th>
            <th scope="col">Kind</th>
            <th scope="col">Used by</th>
          </tr>
        </thead>
        {data.layers.map((layer) => {
          const rows = new Map<string, { tech: ArchitectureTech; nodes: string[] }>();
          for (const node of data.nodes) {
            if (node.layer !== layer.id) continue;
            for (const tech of node.tech) {
              const row = rows.get(tech.name) ?? { tech, nodes: [] };
              row.nodes.push(node.id);
              rows.set(tech.name, row);
            }
          }
          return (
            <tbody key={layer.id} style={layerStyle(data, layer.id)}>
              <tr>
                <th colSpan={4} scope="rowgroup" className="arch-stack-layer">
                  {layer.label}
                </th>
              </tr>
              {[...rows.values()].map(({ tech, nodes }) => (
                <tr key={tech.name}>
                  <th scope="row">{tech.name}</th>
                  <td>{tech.version ?? <span aria-label="Not stated in the repository">–</span>}</td>
                  <td>{tech.kind}</td>
                  <td>
                    <span className="arch-chips">
                      {nodes.map((id) => (
                        <button type="button" key={id} className="arch-chip" onClick={() => onSelect(id)}>
                          {data.nodes.find((node) => node.id === id)!.label}
                        </button>
                      ))}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
