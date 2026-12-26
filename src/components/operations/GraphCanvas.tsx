import { useId, useMemo } from "react";

import type { GraphEdge, ProjectGraph } from "@/lib/api";

import { plural } from "./format";

interface GraphCanvasProps {
  graph: ProjectGraph;
}

const CARD_WIDTH = 200;
const CARD_HEIGHT = 80;
const GAP_X = 88;
const GAP_Y = 40;
const PADDING = 24;
const NAME_LENGTH = 21;

/** Line style as well as colour tells the edge types apart. `offset` keeps parallel edges from overlapping. */
const EDGE_STYLES: Record<GraphEdge["type"], { label: string; dash?: string; line: string; head: string; offset: number }> = {
  declared: { label: "Declared dependency", line: "stroke-foreground", head: "fill-foreground", offset: 0 },
  observed: { label: "Ran one after the other", dash: "8 5", line: "stroke-success", head: "fill-success", offset: 14 },
  fallback: {
    label: "Root tool to a tool without dependencies",
    dash: "2 4",
    line: "stroke-muted-foreground",
    head: "fill-muted-foreground",
    offset: -14,
  },
};
const EDGE_TYPES = Object.keys(EDGE_STYLES) as GraphEdge["type"][];

interface Point {
  x: number;
  y: number;
}

function edgePath(source: Point, target: Point, offset: number, isSelf: boolean): string {
  const startY = source.y + CARD_HEIGHT / 2 + offset;
  const endY = target.y + CARD_HEIGHT / 2 + offset;
  const right = source.x + CARD_WIDTH;

  if (isSelf) {
    return `M ${right} ${source.y + 24} C ${right + 44} ${source.y + 12}, ${right + 44} ${source.y + CARD_HEIGHT - 12}, ${right} ${source.y + CARD_HEIGHT - 24}`;
  }
  if (source.x === target.x) {
    return `M ${right} ${startY} C ${right + 52} ${startY}, ${right + 52} ${endY}, ${right} ${endY}`;
  }
  const startX = target.x > source.x ? right : source.x;
  const endX = target.x > source.x ? target.x : target.x + CARD_WIDTH;
  const midX = (startX + endX) / 2;
  return `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`;
}

function describeEdge(edge: GraphEdge, source: string, target: string) {
  const from = <span className="font-mono">{source}</span>;
  const to = <span className="font-mono">{target}</span>;
  if (edge.type === "declared") return <>{to} depends on {from}</>;
  if (edge.type === "observed") return <>{from} ran, then {to} ({plural(edge.weight, "time")})</>;
  return <>{from} is the root tool, and {to} has no declared dependencies</>;
}

export function GraphCanvas({ graph }: GraphCanvasProps) {
  // useId contains colons, which are not safe inside url(#...).
  const id = useId().replace(/:/g, "");

  const layout = useMemo(() => {
    const known = new Set(graph.nodes.map((node) => node.node_id));
    const indegree = new Map<string, number>();
    const outgoing = new Map<string, string[]>();
    graph.nodes.forEach((node) => {
      indegree.set(node.node_id, 0);
      outgoing.set(node.node_id, []);
    });

    // Observed runs often go both ways, so only the configured edges decide the columns.
    graph.edges.forEach((edge) => {
      if (edge.type === "observed" || !known.has(edge.source) || !known.has(edge.target)) return;
      indegree.set(edge.target, indegree.get(edge.target)! + 1);
      outgoing.get(edge.source)!.push(edge.target);
    });

    const queue = graph.nodes.filter((node) => indegree.get(node.node_id) === 0).map((node) => node.node_id);
    const levels = new Map<string, number>();
    queue.forEach((nodeId) => levels.set(nodeId, 0));
    while (queue.length) {
      const current = queue.shift()!;
      const nextLevel = (levels.get(current) || 0) + 1;
      outgoing.get(current)!.forEach((child) => {
        levels.set(child, Math.max(levels.get(child) || 0, nextLevel));
        indegree.set(child, indegree.get(child)! - 1);
        if (indegree.get(child) === 0) queue.push(child);
      });
    }

    const columnSizes = new Map<number, number>();
    const positions = new Map<string, Point>();
    graph.nodes.forEach((node) => {
      const level = levels.get(node.node_id) || 0;
      const row = columnSizes.get(level) || 0;
      columnSizes.set(level, row + 1);
      positions.set(node.node_id, {
        x: PADDING + level * (CARD_WIDTH + GAP_X),
        y: PADDING + row * (CARD_HEIGHT + GAP_Y),
      });
    });

    const columns = Math.max(0, ...Array.from(columnSizes.keys())) + 1;
    const rows = Math.max(1, ...Array.from(columnSizes.values()));
    return {
      positions,
      width: PADDING * 2 + columns * (CARD_WIDTH + GAP_X),
      height: PADDING * 2 + rows * (CARD_HEIGHT + GAP_Y) - GAP_Y,
    };
  }, [graph]);

  const names = new Map(graph.nodes.map((node) => [node.node_id, node.name]));
  const edges = graph.edges.filter((edge) => names.has(edge.source) && names.has(edge.target));
  const usedTypes = EDGE_TYPES.filter((type) => edges.some((edge) => edge.type === type));

  return (
    <div className="min-w-0 space-y-3">
      {usedTypes.length > 0 ? (
        <ul aria-label="Line styles" className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
          {usedTypes.map((type) => (
            <li key={type} className="flex items-center gap-2">
              <svg width="36" height="8" aria-hidden="true" className="shrink-0">
                <line x1="0" y1="4" x2="36" y2="4" strokeWidth="2" strokeDasharray={EDGE_STYLES[type].dash} className={EDGE_STYLES[type].line} />
              </svg>
              {EDGE_STYLES[type].label}
            </li>
          ))}
        </ul>
      ) : null}

      <div
        role="region"
        aria-label="Dependency graph, scrollable"
        tabIndex={0}
        className="max-h-[36rem] overflow-auto rounded-lg border bg-background"
      >
        <svg width={layout.width} height={layout.height} role="img" aria-labelledby={`${id}-title ${id}-desc`} className="block max-w-none">
          <title id={`${id}-title`}>Tool dependency graph</title>
          <desc id={`${id}-desc`}>
            {`${plural(graph.nodes.length, "tool")} and ${plural(edges.length, "connection")}. The same information is listed as text below.`}
          </desc>
          <defs>
            {EDGE_TYPES.map((type) => (
              <marker
                key={type}
                id={`${id}-${type}`}
                markerWidth="10"
                markerHeight="8"
                refX="9"
                refY="4"
                orient="auto"
                markerUnits="userSpaceOnUse"
              >
                <path d="M0,0 L0,8 L10,4 z" className={EDGE_STYLES[type].head} />
              </marker>
            ))}
          </defs>

          {edges.map((edge, index) => {
            const style = EDGE_STYLES[edge.type];
            return (
              <path
                key={`${edge.source}-${edge.target}-${index}`}
                d={edgePath(layout.positions.get(edge.source)!, layout.positions.get(edge.target)!, style.offset, edge.source === edge.target)}
                fill="none"
                strokeWidth={Math.max(1.5, Math.min(4, edge.weight))}
                strokeDasharray={style.dash}
                markerEnd={`url(#${id}-${edge.type})`}
                className={style.line}
              />
            );
          })}

          {graph.nodes.map((node) => {
            const position = layout.positions.get(node.node_id)!;
            const shortName = node.name.length > NAME_LENGTH ? `${node.name.slice(0, NAME_LENGTH - 3)}...` : node.name;
            const outline = node.failure_count > 0 ? "stroke-destructive" : node.is_root ? "stroke-foreground" : "stroke-input";
            return (
              <g key={node.node_id} transform={`translate(${position.x}, ${position.y})`}>
                <title>{node.name}</title>
                <rect width={CARD_WIDTH} height={CARD_HEIGHT} rx="6" strokeWidth={node.is_root ? 2 : 1} className={`fill-card ${outline}`} />
                <text x="12" y="25" className="fill-foreground font-mono text-xs font-medium">
                  {shortName}
                </text>
                <text x="12" y="46" className="fill-muted-foreground text-xs">
                  {`${node.is_root ? "Root tool, " : ""}${plural(node.execution_count, "run")}`}
                </text>
                <text
                  x="12"
                  y="65"
                  className={node.failure_count > 0 ? "fill-destructive text-xs font-medium" : "fill-muted-foreground text-xs"}
                >
                  {node.failure_count > 0 ? `${node.failure_count.toLocaleString()} failed` : "No failures"}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <details>
        <summary className="flex min-h-11 w-fit items-center text-sm font-medium underline underline-offset-4 lg:min-h-8">
          Show the graph as text
        </summary>
        <div className="mt-2 grid gap-6 text-sm md:grid-cols-2">
          <div className="min-w-0">
            <h3>Tools</h3>
            <ul className="mt-2 space-y-1">
              {graph.nodes.map((node) => (
                <li key={node.node_id} className="break-words">
                  <span className="font-mono">{node.name}</span>
                  {node.is_root ? ", root tool" : ""}, {plural(node.execution_count, "run")}, {node.failure_count.toLocaleString()} failed
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0">
            <h3>Connections</h3>
            {edges.length > 0 ? (
              <ul className="mt-2 space-y-1">
                {edges.map((edge, index) => (
                  <li key={`${edge.source}-${edge.target}-${index}`} className="break-words">
                    {describeEdge(edge, names.get(edge.source)!, names.get(edge.target)!)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-muted-foreground">These tools are not connected.</p>
            )}
          </div>
        </div>
      </details>
    </div>
  );
}
