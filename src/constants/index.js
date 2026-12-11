// Issue Status Constants
export const ISSUE_STATUSES = ["open", "in_progress", "blocked", "deferred", "closed"];

export const STATUS_LABELS = {
	open: "Open",
	in_progress: "In Progress",
	blocked: "Blocked",
	deferred: "Deferred",
	closed: "Closed",
};

export const STATUS_COLORS = {
	open: "bg-blue-100 dark:bg-blue-900",
	in_progress: "bg-yellow-100 dark:bg-yellow-900",
	blocked: "bg-red-100 dark:bg-red-900",
	deferred: "bg-purple-100 dark:bg-purple-900",
	closed: "bg-green-100 dark:bg-green-900",
};

export const STATUS_BADGE_COLORS = {
	open: "#3b82f6",
	in_progress: "#eab308",
	blocked: "#ef4444",
	deferred: "#a855f7",
	closed: "#22c55e",
};

// Issue Type Constants
export const ISSUE_TYPES = ["bug", "feature", "task", "epic", "chore"];

export const ISSUE_TYPE_LABELS = {
	bug: "Bug",
	feature: "Feature",
	task: "Task",
	epic: "Epic",
	chore: "Chore",
};

// Priority Constants
export const PRIORITIES = [0, 1, 2, 3, 4];

export const PRIORITY_LABELS = {
	0: "P0 - Critical",
	1: "P1 - High",
	2: "P2 - Medium",
	3: "P3 - Low",
	4: "P4 - Backlog",
};

// Dependency Type Constants
export const DEPENDENCY_TYPES = ["blocks", "related", "parent-child", "discovered-from"];

// API Constants
export const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3003/api";
export const WS_RECONNECT_DELAY = 5000; // milliseconds
