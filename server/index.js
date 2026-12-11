import express from "express";
import cors from "cors";
import { createServer } from "http";
import { WebSocketServer } from "ws";
import { existsSync, watch } from "fs";
import { join } from "path";
import * as bd from "./bd-cli.js";

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ server });

const HTTP_OK_CREATED = 201;
const HTTP_NOT_FOUND = 404;
const HTTP_INTERNAL_ERROR = 500;
const DEFAULT_PORT = 3003;
const WATCH_DEBOUNCE_MS = 300;

// Middleware
app.use(cors());
app.use(express.json());

// Beads directory path (bd v1.3.4 uses embedded Dolt inside .beads/ and updates last-touched / issues.jsonl)
const BEADS_DIR = join(process.cwd(), ".beads");

// Helper: Broadcast to all WebSocket clients
function broadcast(message) {
	const data = JSON.stringify(message);
	wss.clients.forEach((client) => {
		if (client.readyState === 1) { // OPEN
			client.send(data);
		}
	});
}

// File watcher for external CLI changes (start after server is running)
let watcher = null;
let refreshTimer = null;

function startFileWatcher() {
	if (!existsSync(BEADS_DIR)) {
		console.warn(`Could not start file watcher: ${BEADS_DIR} does not exist yet`);
		return;
	}

	try {
		watcher = watch(BEADS_DIR, { persistent: false }, (_eventType, filename) => {
			// Ignore lockfiles and changes triggered by our own bd CLI invocations
			if (filename && filename.endsWith(".lock")) {
				return;
			}
			if (bd.isCliActive()) {
				return;
			}

			if (
				!filename ||
				filename === "last-touched" ||
				filename === "issues.jsonl" ||
				filename === "embeddeddolt" ||
				filename === "dolt"
			) {
				if (refreshTimer) {
					clearTimeout(refreshTimer);
				}
				refreshTimer = setTimeout(() => {
					if (!bd.isCliActive()) {
						console.log("🔄 Detected external Beads CLI change");
						broadcast({ type: "issues:refresh" });
					}
				}, WATCH_DEBOUNCE_MS);
			}
		});
		console.log("👀 Watching .beads/ for external CLI changes");
	} catch (error) {
		console.warn("Could not start file watcher:", error instanceof Error ? error.message : String(error));
	}
}

// Cleanup on process exit
process.on("SIGTERM", () => {
	if (refreshTimer) {
		clearTimeout(refreshTimer);
	}
	watcher?.close();
	server.close();
});

// WebSocket connection handler
wss.on("connection", (ws) => {
	console.log("Client connected");

	ws.on("message", (message) => {
		console.log("Received:", message.toString());
	});

	ws.on("close", () => {
		console.log("Client disconnected");
	});
});

// Routes

// GET /api/issues - List all issues
app.get("/api/issues", async (req, res) => {
	try {
		const includeDeps = req.query.includeDeps === "true";

		const issues = includeDeps
			? await bd.listIssuesWithDependencies()
			: await bd.listIssues();

		res.json(issues);
	} catch (error) {
		console.error("Error fetching issues:", error instanceof Error ? error.message : String(error));
		res.status(HTTP_INTERNAL_ERROR).json({ error: "Failed to fetch issues" });
	}
});

// GET /api/issues/:id - Get single issue
app.get("/api/issues/:id", async (req, res) => {
	try {
		const issue = await bd.getIssue(req.params.id);
		res.json(issue);
	} catch (error) {
		console.error("Error fetching issue:", error instanceof Error ? error.message : String(error));
		res.status(HTTP_NOT_FOUND).json({ error: "Issue not found" });
	}
});

// POST /api/issues - Create new issue
app.post("/api/issues", async (req, res) => {
	try {
		const issue = await bd.createIssue({
			title: req.body.title,
			description: req.body.description,
			design: req.body.design,
			acceptance: req.body.acceptance_criteria,
			notes: req.body.notes,
			status: req.body.status,
			priority: req.body.priority ?? 2,
			type: req.body.issue_type || "task",
			assignee: req.body.assignee,
			estimatedMinutes: req.body.estimated_minutes,
			labels: req.body.labels,
			externalRef: req.body.external_ref,
			deps: req.body.dependencies,
		});

		// Broadcast to all clients
		broadcast({ type: "issue:created", data: issue });

		res.status(HTTP_OK_CREATED).json(issue);
	} catch (error) {
		console.error("Error creating issue:", error instanceof Error ? error.message : String(error));
		res.status(HTTP_INTERNAL_ERROR).json({ error: "Failed to create issue" });
	}
});

// PATCH /api/issues/:id - Update issue
app.patch("/api/issues/:id", async (req, res) => {
	try {
		const issue = await bd.updateIssue({
			id: req.params.id,
			title: req.body.title,
			description: req.body.description,
			status: req.body.status,
			priority: req.body.priority,
			type: req.body.issue_type,
			assignee: req.body.assignee,
			estimatedMinutes: req.body.estimated_minutes,
			design: req.body.design,
			acceptanceCriteria: req.body.acceptance_criteria,
			externalRef: req.body.external_ref,
			notes: req.body.notes,
			labels: req.body.labels,
			dependencies: req.body.dependencies,
		});

		// Broadcast to all clients
		broadcast({ type: "issue:updated", data: issue });

		res.json(issue);
	} catch (error) {
		console.error("Error updating issue:", error instanceof Error ? error.message : String(error));
		res.status(HTTP_INTERNAL_ERROR).json({ error: "Failed to update issue" });
	}
});

// DELETE /api/issues/:id - Close issue (changed from delete to match CLI behavior)
app.delete("/api/issues/:id", async (req, res) => {
	try {
		const issue = await bd.closeIssue(req.params.id);

		// Broadcast to all clients
		broadcast({ type: "issue:updated", data: issue });

		res.json(issue);
	} catch (error) {
		console.error("Error closing issue:", error instanceof Error ? error.message : String(error));
		res.status(HTTP_INTERNAL_ERROR).json({ error: "Failed to close issue" });
	}
});

// GET /api/ready - Get ready work (issues with no open blockers)
app.get("/api/ready", async (_req, res) => {
	try {
		const issues = await bd.getReadyIssues();
		res.json(issues);
	} catch (error) {
		console.error("Error fetching ready issues:", error instanceof Error ? error.message : String(error));
		res.status(HTTP_INTERNAL_ERROR).json({ error: "Failed to fetch ready issues" });
	}
});

// GET /api/blocked - Get blocked issues
app.get("/api/blocked", async (_req, res) => {
	try {
		const issues = await bd.getBlockedIssues();
		res.json(issues);
	} catch (error) {
		console.error("Error fetching blocked issues:", error instanceof Error ? error.message : String(error));
		res.status(HTTP_INTERNAL_ERROR).json({ error: "Failed to fetch blocked issues" });
	}
});

// Health check
app.get("/api/health", (_req, res) => {
	res.json({ status: "ok" });
});

const PORT = process.env.PORT || DEFAULT_PORT;
server.listen(PORT, () => {
	console.log(`✅ Server running on http://localhost:${PORT}`);
	console.log(`🔌 WebSocket server running on ws://localhost:${PORT}`);

	// Start file watcher after server is up
	startFileWatcher();
});
