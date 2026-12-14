import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import Sigma from "sigma";
import { NodeImageProgram } from "@sigma/node-image";

function drawHover(context, data, settings) {
  if (!data.label) return;
  context.font = `${settings.labelWeight} 13px ${settings.labelFont}`;
  const width = context.measureText(data.label).width;
  const x = data.x + data.size + 6;
  context.fillStyle = "#1c1f2b";
  context.fillRect(x - 4, data.y - 11, width + 8, 22);
  context.fillStyle = "#fff";
  context.fillText(data.label, x, data.y + 4);
}

export default forwardRef(function GraphView({ graph, selected, onSelect, onHover }, ref) {
  const box = useRef(null);
  const sigma = useRef(null);
  const state = useRef({ selected: null, near: new Set(), edge: null });

  useEffect(() => {
    const renderer = new Sigma(graph, box.current, {
      nodeProgramClasses: { image: NodeImageProgram },
      labelColor: { color: "#e9ecef" },
      edgeLabelColor: { color: "#ffd43b" },
      edgeLabelSize: 11,
      labelRenderedSizeThreshold: 9,
      renderEdgeLabels: true,
      enableEdgeEvents: true,
      defaultDrawNodeHover: drawHover,
      zIndex: true,
      labelDensity: 0.5,
      zoomToSizeRatioFunction: (ratio) => Math.pow(ratio, 0.6), // posters grow as you zoom in, but slower than the gaps
      nodeReducer: (node, data) => {
        const { selected, near } = state.current;
        if (!selected) return data;
        if (node === selected) return { ...data, size: data.size * 2.5, forceLabel: true, zIndex: 2 };
        if (near.has(node)) return { ...data, size: data.size * 1.6, forceLabel: true, zIndex: 1 };
        return { ...data, type: "circle", color: "#232736", label: "" };
      },
      edgeReducer: (edge, data) => {
        const { selected, edge: hovered } = state.current;
        if (edge === hovered) return { ...data, color: "#ffd43b", size: 3, label: data.why, forceLabel: true };
        if (!selected) return data;
        return graph.hasExtremity(edge, selected) ? { ...data, color: "#748ffc", size: 2 } : { ...data, hidden: true };
      },
    });
    sigma.current = renderer;

    // open zoomed in, with roughly 130px of room per movie; scroll to see the rest
    const { width, height } = renderer.getDimensions();
    const gap = Math.sqrt((width * height) / Math.max(graph.order, 1));
    renderer.getCamera().setState({ ratio: Math.min(1, Math.max(gap / 130, 0.05)) });

    renderer.on("clickNode", ({ node }) => onSelect(Number(node)));
    renderer.on("clickStage", () => onSelect(null));
    renderer.on("enterNode", ({ node }) => onHover(graph.getNodeAttribute(node, "movie")));
    renderer.on("leaveNode", () => onHover(null));
    renderer.on("enterEdge", ({ edge }) => { state.current.edge = edge; renderer.refresh(); });
    renderer.on("leaveEdge", () => { state.current.edge = null; renderer.refresh(); });

    // scroll moves the map in both directions; Ctrl + scroll or pinch zooms
    const element = box.current;
    const onWheel = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const camera = renderer.getCamera();
      if (e.ctrlKey || e.metaKey) {
        camera.setState({ ratio: Math.min(Math.max(camera.ratio * Math.exp(e.deltaY * 0.004), 0.02), 3) });
        return;
      }
      const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
      const dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY;
      const from = renderer.viewportToFramedGraph({ x: 0, y: 0 });
      const to = renderer.viewportToFramedGraph({ x: dx, y: dy });
      camera.setState({ x: camera.x + to.x - from.x, y: camera.y + to.y - from.y });
    };
    element.addEventListener("wheel", onWheel, { capture: true, passive: false });
    return () => {
      element.removeEventListener("wheel", onWheel, { capture: true });
      renderer.kill();
    };
  }, [graph, onSelect, onHover]);

  useImperativeHandle(ref, () => ({
    focus(id) {
      const data = sigma.current?.getNodeDisplayData(String(id));
      if (data) sigma.current.getCamera().animate({ x: data.x, y: data.y, ratio: 0.12 }, { duration: 700 });
    },
    zoom(factor) {
      const camera = sigma.current.getCamera();
      camera.animate({ ratio: camera.ratio * factor }, { duration: 200 });
    },
    reset() { sigma.current.getCamera().animatedReset(); },
    refresh() { sigma.current?.refresh(); },
  }), []);

  useEffect(() => {
    const id = selected?.id != null ? String(selected.id) : null;
    const found = id && graph.hasNode(id);
    state.current.selected = found ? id : null;
    state.current.near = new Set(found ? graph.neighbors(id) : []);
    sigma.current?.refresh();
  }, [graph, selected]);

  return <div className="graph" ref={box} />;
});
