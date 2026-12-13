import { useEffect, useRef } from "react";
import { Network } from "vis-network";
import { DataSet } from "vis-data";

export default function Graph({ data, onHover, onOpen }) {
  const box = useRef(null);
  useEffect(() => {
    const movies = [data.seed, ...data.picks];
    const nodes = new DataSet(movies.map((m, i) => ({
      id: m.id, label: `${m.title} (${m.year})`,
      shape: m.poster ? "image" : "dot", image: m.poster, size: i ? 30 : 55,
    })));
    const edges = new DataSet(data.picks.map((m) => ({
      from: data.seed.id, to: m.id, width: Math.max(1, Math.min(m.score / 2, 8)),
    })));
    const net = new Network(box.current, { nodes, edges }, {
      nodes: { font: { color: "#eee" } }, edges: { color: "#555", length: 220 },
      interaction: { hover: true }, physics: { barnesHut: { gravitationalConstant: -6000 } },
    });
    net.on("hoverNode", (e) => onHover(movies.find((m) => m.id === e.node)));
    net.on("blurNode", () => onHover(null));
    net.on("click", (e) => { if (e.nodes.length) onOpen(e.nodes[0]); });
    return () => net.destroy();
  }, [data, onHover, onOpen]);
  return <div className="graph" ref={box} />;
}
