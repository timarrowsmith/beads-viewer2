import { useMemo, useCallback, useState, useEffect } from "react";
import {
	ReactFlow,
	Background,
	Controls,
	MiniMap,
	useNodesState,
	useEdgesState,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import "@xyflow/react/dist/base.css";
import { RotateCcw } from "lucide-react";
import { API_BASE_URL, STATUS_BADGE_COLORS } from "@/constants";
import { useIssueStore } from "@/store/useIssueStore";

const GRID_COLUMNS = 5;
const NODE_X_SPACING = 250;
const NODE_Y_SPACING = 150;

export function DependencyGraph() {
	const storeIssues = useIssueStore(state => state.issues);
	const [issuesWithDeps, setIssuesWithDeps] = useState([]);
	const [isLoading, setIsLoading] = useState(true);

	// Fetch issues with dependencies on mount and whenever store issues update
	useEffect(() => {
		const fetchIssuesWithDeps = async () => {
			try {
				const response = await fetch(`${API_BASE_URL}/issues?includeDeps=true`);
				if (!response.ok) {
					throw new Error("Failed to fetch issues with dependencies");
				}
				const data = await response.json();
				setIssuesWithDeps(Array.isArray(data) ? data : []);
			} catch (error) {
				console.error("Failed to fetch issues with dependencies:", error);
				setIssuesWithDeps(storeIssues);
			} finally {
				setIsLoading(false);
			}
		};

		fetchIssuesWithDeps();
	}, [storeIssues]);

	const issues = issuesWithDeps;

	// Create initial nodes and edges from issues
	const initialNodesAndEdges = useMemo(() => {
		const nodes = [];
		const edges = [];
		const seenEdges = new Set();
		const nodeIds = new Set(issues.map(i => i.id));

		issues.forEach((issue, index) => {
			nodes.push({
				id: issue.id,
				type: "default",
				position: {
					x: (index % GRID_COLUMNS) * NODE_X_SPACING,
					y: Math.floor(index / GRID_COLUMNS) * NODE_Y_SPACING,
				},
				data: {
					label: (
						<div className="text-xs">
							<div className="font-mono text-[10px] text-white/80">{issue.id}</div>
							<div className="font-medium">{issue.title}</div>
							<div className="text-white/90 capitalize">{issue.status.replace("_", " ")}</div>
						</div>
					),
				},
				style: {
					background: STATUS_BADGE_COLORS[issue.status] || "#64748b",
					color: "white",
					border: "2px solid #222",
					borderRadius: "8px",
					padding: "10px",
					width: 200,
					cursor: "grab",
				},
				draggable: true,
			});

			if (Array.isArray(issue.dependencies) && issue.dependencies.length > 0) {
				issue.dependencies.forEach(dependency => {
					const depId = typeof dependency === "object"
						? (dependency.depends_on_id || dependency.id)
						: dependency;
					const depType = typeof dependency === "object"
						? (dependency.type || dependency.dependency_type || "blocks")
						: "blocks";

					if (!depId || !nodeIds.has(depId)) {
						return;
					}

					const edgeKey = `${depId}->${issue.id}:${depType}`;
					if (seenEdges.has(edgeKey)) {
						return;
					}
					seenEdges.add(edgeKey);

					const isBlocking = depType === "blocks";
					edges.push({
						id: `edge-${depType}-${depId}-${issue.id}`,
						source: depId,
						target: issue.id,
						type: isBlocking ? "default" : "smoothstep",
						animated: isBlocking,
						style: isBlocking
							? {
								stroke: "#ef4444",
								strokeWidth: 3,
							}
							: {
								stroke: "#94a3b8",
								strokeWidth: 2,
								strokeDasharray: "5,5",
							},
						label: isBlocking ? "blocks" : depType,
						labelStyle: {
							fontSize: 10,
							fill: "#666",
						},
					});
				});
			}
		});

		return { nodes, edges };
	}, [issues]);

	// Load saved positions from localStorage
	const savedPositions = useMemo(() => {
		const saved = localStorage.getItem("beads-graph-positions");
		return saved ? JSON.parse(saved) : {};
	}, []);

	// Apply saved positions to nodes
	const nodesWithSavedPositions = useMemo(() => {
		return initialNodesAndEdges.nodes.map(node => {
			if (savedPositions[node.id]) {
				return { ...node, position: savedPositions[node.id] };
			}
			return node;
		});
	}, [initialNodesAndEdges.nodes, savedPositions]);

	// Use ReactFlow state management for nodes and edges
	const [nodes, setNodes, onNodesChange] = useNodesState(nodesWithSavedPositions);
	const [edges, setEdges, onEdgesChange] = useEdgesState(initialNodesAndEdges.edges);

	// Update nodes and edges when issues change
	useEffect(() => {
		setNodes(nodesWithSavedPositions);
		setEdges(initialNodesAndEdges.edges);
	}, [nodesWithSavedPositions, initialNodesAndEdges.edges, setNodes, setEdges]);

	// Save positions to localStorage when nodes change
	const handleNodesChange = useCallback((changes) => {
		onNodesChange(changes);

		// Save positions after drag ends
		const dragChanges = changes.filter(change => change.type === "position" && !change.dragging);
		if (dragChanges.length > 0) {
			const positions = {};
			nodes.forEach(node => {
				const change = dragChanges.find(c => c.id === node.id);
				if (change && change.type === "position" && change.position) {
					positions[node.id] = change.position;
				} else {
					positions[node.id] = node.position;
				}
			});

			const existingSaved = localStorage.getItem("beads-graph-positions");
			const existing = existingSaved ? JSON.parse(existingSaved) : {};
			localStorage.setItem("beads-graph-positions", JSON.stringify({ ...existing, ...positions }));
		}
	}, [nodes, onNodesChange]);

	const handleResetLayout = useCallback(() => {
		localStorage.removeItem("beads-graph-positions");
		setNodes(initialNodesAndEdges.nodes);
	}, [initialNodesAndEdges.nodes, setNodes]);

	// Early returns AFTER all hooks
	if (isLoading) {
		return (
			<div className="flex items-center justify-center h-96 text-muted-foreground">
				Loading dependency graph...
			</div>
		);
	}

	if (issues.length === 0) {
		return (
			<div className="flex items-center justify-center h-96 text-muted-foreground">
				No issues to display
			</div>
		);
	}

	if (nodes.length === 0) {
		return (
			<div className="flex items-center justify-center h-96 text-muted-foreground">
				Failed to process issues for graph visualization
			</div>
		);
	}

	return (
		<div>
			<div className="mb-6 flex items-start justify-between">
				<div>
					<h2 className="text-2xl font-bold mb-2">Dependency Graph</h2>
					<p className="text-muted-foreground">
						Visualize issue dependencies and relationships ({nodes.length} nodes, {edges.length} edges)
					</p>
				</div>
				<button
					onClick={handleResetLayout}
					className="flex items-center gap-2 px-3 py-2 text-sm border rounded-lg hover:bg-muted transition-colors"
					title="Reset layout to default positions"
				>
					<RotateCcw className="w-4 h-4" />
					Reset Layout
				</button>
			</div>

			<div className="border rounded-lg bg-white" style={{ width: "100%", height: "600px", position: "relative" }}>
				<ReactFlow
					nodes={nodes}
					edges={edges}
					onNodesChange={handleNodesChange}
					onEdgesChange={onEdgesChange}
					fitView
					fitViewOptions={{ padding: 0.2 }}
					attributionPosition="bottom-left"
					minZoom={0.1}
					maxZoom={4}
					defaultViewport={{ x: 0, y: 0, zoom: 1 }}
					nodesDraggable={true}
					nodesConnectable={false}
					elementsSelectable={true}
				>
					<Background color="#aaa" gap={16} />
					<Controls />
					<MiniMap
						nodeColor={(node) => {
							return node.style?.background || "#64748b";
						}}
					/>
				</ReactFlow>
			</div>

			<div className="mt-4 flex gap-4 text-sm">
				<div className="flex items-center gap-2">
					<div className="w-4 h-4 bg-blue-500 rounded"></div>
					<span>Open</span>
				</div>
				<div className="flex items-center gap-2">
					<div className="w-4 h-4 bg-yellow-500 rounded"></div>
					<span>In Progress</span>
				</div>
				<div className="flex items-center gap-2">
					<div className="w-4 h-4 bg-red-500 rounded"></div>
					<span>Blocked</span>
				</div>
				<div className="flex items-center gap-2">
					<div className="w-4 h-4 bg-purple-500 rounded"></div>
					<span>Deferred</span>
				</div>
				<div className="flex items-center gap-2">
					<div className="w-4 h-4 bg-green-500 rounded"></div>
					<span>Closed</span>
				</div>
			</div>
		</div>
	);
}
