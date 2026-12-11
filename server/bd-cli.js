import { spawn } from "child_process";

// Serialize bd CLI invocations so concurrent HTTP requests do not contend
// on embedded Dolt's workspace lock (.beads/embeddeddolt.gate.lock).
let commandQueue = Promise.resolve();
let activeCommandCount = 0;
let lastCommandFinishedAt = 0;

/**
 * Returns true if the server is currently running (or just finished within 500ms)
 * a bd CLI command, so the file watcher can ignore self-triggered changes.
 */
export function isCliActive(graceMs = 500) {
	return activeCommandCount > 0 || (Date.now() - lastCommandFinishedAt) < graceMs;
}

/**
 * Execute a raw bd CLI command and return parsed JSON output
 */
function runBdProcess(args) {
	return new Promise((resolve, reject) => {
		const allArgs = [...args, "--json"];

		const proc = spawn("bd", allArgs, {
			stdio: ["ignore", "pipe", "pipe"],
			env: {
				...process.env,
				BD_LAST_TOUCHED_FALLBACK: "0"
			},
		});

		let stdout = "";
		let stderr = "";

		proc.stdout.on("data", (data) => {
			stdout += data.toString();
		});

		proc.stderr.on("data", (data) => {
			stderr += data.toString();
		});

		proc.on("close", (code) => {
			if (code !== 0) {
				reject(new Error(`bd command failed (exit ${code}): ${stderr.trim() || stdout.trim()}`));
				return;
			}

			const trimmed = stdout.trim();
			if (!trimmed) {
				resolve(null);
				return;
			}

			try {
				const result = JSON.parse(trimmed);
				resolve(result);
			} catch (err) {
				reject(new Error(`Failed to parse bd output: ${err}\nOutput: ${stdout}`));
			}
		});

		proc.on("error", (err) => {
			reject(new Error(`Failed to spawn bd command: ${err.message}`));
		});
	});
}

/**
 * Enqueue a bd CLI command so embedded Dolt runs sequentially
 */
async function execBd(args) {
	const runNext = async () => {
		activeCommandCount += 1;
		try {
			return await runBdProcess(args);
		} finally {
			activeCommandCount -= 1;
			lastCommandFinishedAt = Date.now();
		}
	};

	const resultPromise = commandQueue.then(runNext, runNext);
	// Keep the queue alive even if one command rejects
	commandQueue = resultPromise.catch(() => {});
	return await resultPromise;
}

/**
 * Unwrap single-item array responses returned by bd v1.3.4 (show, update, close, reopen)
 */
function unwrapSingle(result) {
	return Array.isArray(result) ? result[0] : result;
}

/**
 * Normalize dependency entries from either `bd list` ({ issue_id, depends_on_id, type })
 * or `bd show` ({ id, title, status, ..., dependency_type }) into a consistent shape
 * that exposes both sets of fields for the UI and dependency graph.
 */
function normalizeIssue(issue) {
	if (!issue || typeof issue !== "object") {
		return issue;
	}

	const normalized = { ...issue };

	if (Array.isArray(issue.dependencies)) {
		normalized.dependencies = issue.dependencies.map((dep) => {
			const dependsOnId = dep.depends_on_id || dep.id;
			const depType = dep.type || dep.dependency_type || "blocks";
			return {
				...dep,
				issue_id: dep.issue_id || issue.id,
				depends_on_id: dependsOnId,
				id: dep.id || dependsOnId,
				type: depType,
				dependency_type: depType,
			};
		});
	}

	if (Array.isArray(issue.dependents)) {
		normalized.dependents = issue.dependents.map((dep) => {
			const depId = dep.id || dep.issue_id;
			const depType = dep.dependency_type || dep.type || "blocks";
			return {
				...dep,
				id: depId,
				type: depType,
				dependency_type: depType,
			};
		});
	}

	return normalized;
}

/**
 * List all issues (including closed issues and without the default 50-row limit in bd v1.3.4)
 */
export async function listIssues() {
	const result = await execBd(["list", "--all", "--limit", "0"]);
	if (!Array.isArray(result)) {
		return [];
	}
	return result.map(normalizeIssue);
}

/**
 * Get a single issue by ID (including its dependencies and dependents)
 */
export async function getIssue(id) {
	const result = await execBd(["show", id, "--include-dependents"]);
	const issue = unwrapSingle(result);
	if (!issue) {
		throw new Error(`Issue ${id} not found`);
	}
	return normalizeIssue(issue);
}

/**
 * Add a dependency (issueId depends on / is blocked by dependsOnId)
 */
export async function addDependency(issueId, dependsOnId, type = "blocks") {
	return await execBd(["dep", "add", issueId, dependsOnId, "--type", type]);
}

/**
 * Remove a dependency between issueId and dependsOnId
 */
export async function removeDependency(issueId, dependsOnId) {
	return await execBd(["dep", "remove", issueId, dependsOnId]);
}

/**
 * Sync an issue's dependencies array ([{ depends_on_id, type }] or string IDs)
 * against its currently stored dependencies in bd.
 */
async function syncDependencies(issueId, desiredDeps, currentDeps = []) {
	const desiredMap = new Map();
	for (const dep of desiredDeps) {
		if (typeof dep === "string") {
			desiredMap.set(dep, "blocks");
		} else if (dep && (dep.depends_on_id || dep.id)) {
			const targetId = dep.depends_on_id || dep.id;
			desiredMap.set(targetId, dep.type || dep.dependency_type || "blocks");
		}
	}

	const currentMap = new Map();
	for (const dep of currentDeps) {
		const targetId = dep.depends_on_id || dep.id;
		if (targetId) {
			currentMap.set(targetId, dep.type || dep.dependency_type || "blocks");
		}
	}

	// Remove dependencies no longer present or whose type changed
	for (const [targetId, currentType] of currentMap.entries()) {
		if (!desiredMap.has(targetId) || desiredMap.get(targetId) !== currentType) {
			await removeDependency(issueId, targetId);
		}
	}

	// Add newly added dependencies or re-add ones whose type changed
	for (const [targetId, desiredType] of desiredMap.entries()) {
		if (!currentMap.has(targetId) || currentMap.get(targetId) !== desiredType) {
			await addDependency(issueId, targetId, desiredType);
		}
	}
}

/**
 * Create a new issue
 */
export async function createIssue(options) {
	const args = ["create", options.title];

	if (options.description) {
		args.push("--description", options.description);
	}
	if (options.design) {
		args.push("--design", options.design);
	}
	if (options.acceptance) {
		args.push("--acceptance", options.acceptance);
	}
	if (options.notes) {
		args.push("--notes", options.notes);
	}
	if (options.priority !== undefined) {
		args.push("--priority", String(options.priority));
	}
	if (options.type) {
		args.push("--type", options.type);
	}
	if (options.status && options.status !== "open" && options.status !== "closed") {
		args.push("--status", options.status);
	}
	if (options.assignee) {
		args.push("--assignee", options.assignee);
	}
	if (options.estimatedMinutes !== undefined && options.estimatedMinutes !== null && options.estimatedMinutes !== "") {
		args.push("--estimate", String(options.estimatedMinutes));
	}
	if (options.labels && options.labels.length > 0) {
		args.push("--labels", options.labels.join(","));
	}
	if (options.externalRef) {
		args.push("--external-ref", options.externalRef);
	}

	const created = unwrapSingle(await execBd(args));

	// Wire dependencies via `bd dep add` so direction and type are always exact
	if (created && Array.isArray(options.deps) && options.deps.length > 0) {
		await syncDependencies(created.id, options.deps, []);
	}

	// If created directly in closed state, run bd close so closed_at is populated
	if (created && options.status === "closed") {
		await closeIssue(created.id);
	}

	return created ? await getIssue(created.id) : created;
}

/**
 * Update an existing issue
 */
export async function updateIssue(options) {
	const current = await getIssue(options.id);
	const args = ["update", options.id];
	let hasFieldUpdates = false;

	if (options.title !== undefined && options.title !== current.title) {
		args.push("--title", options.title);
		hasFieldUpdates = true;
	}
	if (options.description !== undefined && options.description !== (current.description || "")) {
		args.push("--description", options.description);
		hasFieldUpdates = true;
	}
	if (options.design !== undefined && options.design !== (current.design || "")) {
		args.push("--design", options.design);
		hasFieldUpdates = true;
	}
	if (options.acceptanceCriteria !== undefined && options.acceptanceCriteria !== (current.acceptance_criteria || "")) {
		// bd v1.3.4 uses --acceptance (not --acceptance-criteria)
		args.push("--acceptance", options.acceptanceCriteria);
		hasFieldUpdates = true;
	}
	if (options.notes !== undefined && options.notes !== (current.notes || "")) {
		args.push("--notes", options.notes);
		hasFieldUpdates = true;
	}
	if (options.priority !== undefined && Number(options.priority) !== current.priority) {
		args.push("--priority", String(options.priority));
		hasFieldUpdates = true;
	}
	if (options.type !== undefined && options.type !== current.issue_type) {
		args.push("--type", options.type);
		hasFieldUpdates = true;
	}
	if (options.assignee !== undefined && options.assignee !== (current.assignee || "")) {
		args.push("--assignee", options.assignee);
		args.push("--force");
		hasFieldUpdates = true;
	}
	if (
		options.estimatedMinutes !== undefined &&
		options.estimatedMinutes !== null &&
		options.estimatedMinutes !== "" &&
		Number(options.estimatedMinutes) !== current.estimated_minutes
	) {
		args.push("--estimate", String(options.estimatedMinutes));
		hasFieldUpdates = true;
	}
	if (options.externalRef !== undefined && options.externalRef !== (current.external_ref || "")) {
		args.push("--external-ref", options.externalRef);
		hasFieldUpdates = true;
	}
	if (Array.isArray(options.labels)) {
		const prevLabels = (current.labels || []).slice().sort().join(",");
		const nextLabels = options.labels.slice().sort().join(",");
		if (prevLabels !== nextLabels) {
			args.push("--set-labels", options.labels.join(","));
			hasFieldUpdates = true;
		}
	}

	// Handle status transitions cleanly across bd v1.3.4 lifecycle commands
	const statusChanged = options.status !== undefined && options.status !== current.status;
	if (statusChanged) {
		if (options.status === "closed") {
			if (hasFieldUpdates) {
				await execBd(args);
				hasFieldUpdates = false;
			}
			await execBd(["close", options.id, "--force"]);
		} else {
			if (current.status === "closed") {
				// Reopen first so closed_at is cleared properly
				await execBd(["reopen", options.id]);
			}
			if (options.status !== "open" || current.status !== "closed") {
				args.push("--status", options.status);
				hasFieldUpdates = true;
			}
		}
	}

	if (hasFieldUpdates) {
		await execBd(args);
	}

	// Sync dependency additions/removals/type changes if dependencies array was supplied
	if (Array.isArray(options.dependencies)) {
		await syncDependencies(options.id, options.dependencies, current.dependencies || []);
	}

	return await getIssue(options.id);
}

/**
 * Close an issue
 */
export async function closeIssue(id) {
	await execBd(["close", id, "--force"]);
	return await getIssue(id);
}

/**
 * Get ready work (issues with no open blockers)
 */
export async function getReadyIssues() {
	const result = await execBd(["ready", "--limit", "0"]);
	return Array.isArray(result) ? result.map(normalizeIssue) : [];
}

/**
 * Get blocked issues
 */
export async function getBlockedIssues() {
	const result = await execBd(["blocked"]);
	return Array.isArray(result) ? result.map(normalizeIssue) : [];
}

/**
 * Get all issues with both their dependencies and computed dependents
 * using a single `bd list --all --limit 0 --json` query instead of N+1 spawns.
 */
export async function listIssuesWithDependencies() {
	const issues = await listIssues();
	const byId = new Map(issues.map((issue) => [issue.id, { ...issue, dependents: [] }]));

	for (const issue of byId.values()) {
		if (Array.isArray(issue.dependencies)) {
			for (const dep of issue.dependencies) {
				const blocker = byId.get(dep.depends_on_id);
				if (blocker) {
					blocker.dependents.push({
						id: issue.id,
						title: issue.title,
						status: issue.status,
						priority: issue.priority,
						issue_type: issue.issue_type,
						type: dep.type || "blocks",
						dependency_type: dep.type || "blocks",
					});
				}
			}
		}
	}

	return Array.from(byId.values());
}
