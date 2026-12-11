import { cn } from "@/lib/utils";

export function ViewSwitcher({ currentView, onViewChange }) {
	const views = [
		{ id: "list", label: "List" },
		{ id: "board", label: "Board" },
		{ id: "graph", label: "Graph" },
		{ id: "ready", label: "Ready Work" },
	];

	return (
		<div className="flex gap-2 border-b">
			{views.map(view => (
				<button
					key={view.id}
					onClick={() => onViewChange(view.id)}
					className={cn(
						"px-4 py-2 hover:bg-accent transition-colors",
						currentView === view.id && "border-b-2 border-primary font-medium"
					)}
				>
					{view.label}
				</button>
			))}
		</div>
	);
}
