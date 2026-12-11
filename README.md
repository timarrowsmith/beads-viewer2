# Beads Viewer 2

A web interface for humans to interact with [Beads](https://github.com/steveyegge/beads) - the dependency-aware issue tracker made for agents.

> **🔖 Version Compatibility:** Built for Beads CLI **v1.3.4**
> If you're using a newer version of Beads, some features may not work as expected. Please check for updates or [open an issue](https://github.com/timarrowsmith/beads-viewer2/issues).

<p align="center">
  <strong>Visual Project Management</strong> • <strong>Real-time Collaboration</strong> • <strong>Dependency Tracking</strong>
</p>

## Overview

Beads Viewer 2 provides a full-featured web application for managing your Beads projects with:

- **Kanban Board** - Drag-and-drop interface for visual workflow management
- **Dependency Graph** - Interactive visualization of issue relationships
- **Smart Filtering** - Ready Work view shows unblocked, actionable issues
- **Real-time Sync** - WebSocket updates keep all clients in sync
- **CLI Integration** - Works seamlessly with the Beads CLI via shell commands

## Quick Start

### Prerequisites

1. **Install the Beads CLI** - Follow the [Beads installation guide](https://github.com/steveyegge/beads#installation)
2. **Install Node.js (v20+)** - Download from [nodejs.org](https://nodejs.org/)
3. **Initialize a Beads project** - Run `bd init` in your project directory

### Installation

```bash
# Clone the repository
git clone https://github.com/timarrowsmith/beads-viewer2.git
cd beads-viewer2

# Install dependencies
npm install

# Start the application
npm run full
```

Open your browser to **http://localhost:4567**

### What Just Happened?

- Frontend dev server started on port **4567**
- Backend API server started on port **3003**
- Server connected to the `bd` CLI in your current directory
- File watcher monitoring `.beads/issues.jsonl` for external changes

## Screenshots

### Issue List View
![Issue List with sortable columns](docs/list-view.png)

### Kanban Board
![Drag-and-drop Kanban board](docs/kanban.png)

### Dependency Graph
![Interactive dependency visualization](docs/graph.png)

## Features

### 📋 Multiple Views

**Issue List**
- Sortable table with all your issues
- Filter by status, priority, assignee
- Click any row to view/edit details

**Kanban Board**
- Visual board with 4 columns: Open, In Progress, Blocked, Closed
- Drag-and-drop to update status
- Color-coded cards with priority indicators

**Dependency Graph**
- Interactive network visualization
- Shows blocking relationships (red animated edges)
- Related dependencies (dotted edges)
- Drag nodes to rearrange, positions are saved

**Ready Work**
- Smart filter showing only unblocked issues
- Sorted by priority, then creation date
- Perfect for "what should I work on next?"

### ✏️ Issue Management

**Create Issues**
- Click "New Issue" button in header
- Rich metadata: priority (P0-P4), type, assignee, estimated time
- Multiple content sections: Description, Design Notes, Acceptance Criteria, Notes
- Add blocking dependencies

**Edit Issues**
- Click any issue to open side panel
- View mode shows all details
- Edit mode enables inline editing
- Auto-save on close (Escape key)
- Click dependencies to navigate to related issues

**Manage Dependencies**
- Add/remove blocking dependencies
- Multiple types: blocks, related, parent-child, discovered-from
- Visual display of dependents (issues that depend on this one)
- Cycle detection to prevent dependency loops

### 🔄 Real-time Collaboration

- **WebSocket Integration** - Changes broadcast to all connected clients instantly
- **Optimistic Updates** - UI updates immediately, no waiting for server
- **Auto-reconnect** - Connection restored automatically after 5 seconds
- **External Changes** - Detects when CLI modifies files and syncs all clients

### 🔧 CLI Integration

The server **shells out to the `bd` CLI** for all operations:

```bash
bd create "New issue" --json    # Create
bd update TEST-123 --json       # Update
bd close TEST-123 --json        # Close
bd list --json                  # List
bd ready --json                 # Ready work
bd blocked --json               # Blocked issues
```

**Why?**
- Full compatibility with the Beads CLI
- Direct access to Beads' embedded Dolt storage for fast queries (<100ms)
- Proper dependency resolution
- Both UI and CLI can be used simultaneously

## Architecture

```
┌─────────────────┐      HTTP/WS       ┌─────────────────┐    shell exec    ┌──────────────┐
│                 │ ◄──────────────────►│                 │ ◄───────────────►│              │
│  React Frontend │                     │  Express Server │                  │  `bd` CLI    │
│   (Port 4567)   │                     │   + WebSocket   │                  │              │
│                 │                     │   (Port 3003)   │                  │              │
└─────────────────┘                     └─────────────────┘                  └──────┬───────┘
        ↑                                        ↑                                   │
        │                                        │                                   ↓
        └──────── Zustand Store ────────────────┘                          ┌────────────────┐
         (Optimistic Updates + Rollback)                                   │  Dolt + JSONL  │
                                                                            │  .beads/ dir   │
                                                                            └────────────────┘
```

### Data Flow

1. **User Action** → UI (e.g., "Create Issue")
2. **Optimistic Update** → Zustand store updates immediately
3. **HTTP Request** → Express server
4. **CLI Execution** → Server runs `bd create --json ...`
5. **Persistence** → `bd` CLI updates `.beads/` storage (Dolt + JSONL)
6. **WebSocket Broadcast** → All clients receive update
7. **Confirmation** → Store confirms or rolls back on error

## Technology Stack

### Frontend
- **React 18** - UI framework with hooks
- **JavaScript (ES Modules & JSX)** - Modern JavaScript
- **Vite 5.4** - Lightning-fast build tool
- **Tailwind CSS 3.4** - Utility-first styling with dark mode
- **Zustand 5.0** - Lightweight state management
- **TanStack Table 8.20** - Powerful data tables
- **React Flow 12.3** - Interactive graphs
- **@dnd-kit 6.1** - Accessible drag-and-drop
- **Lucide React** - Beautiful icons

### Backend
- **Express 5.1** - Web server
- **ws 8.18** - WebSocket server
- **Node.js (v20+)** - JavaScript runtime
- **Beads CLI** - Go binary for data operations

### Testing
- **Vitest 3.2** - Fast unit test framework
- **Testing Library** - Component testing

## Development

### Running the Application

```bash
# Both frontend and backend together (recommended)
npm run full

# OR run separately:
npm run server    # Backend only (terminal 1)
npm run dev       # Frontend only (terminal 2)
```

### Testing

```bash
# Run tests in watch mode
npm test

# Run tests once (CI mode)
npm run test:run

# Run tests with UI
npm run test:ui
```

### Build for Production

```bash
# Build frontend assets
npm run build

# Preview production build
npm run preview

# Lint
npm run lint
```

### Project Structure

```
beads-viewer2/
├── server/                          # Express backend
│   ├── index.js                     # HTTP + WebSocket server
│   ├── bd-cli.js                    # CLI wrapper (shells out to bd)
│   └── bd-cli.test.js               # CLI integration tests (5 tests)
│
├── src/                             # React frontend
│   ├── components/
│   │   ├── boards/
│   │   │   └── KanbanBoard.jsx      # Drag-and-drop Kanban
│   │   ├── graphs/
│   │   │   └── DependencyGraph.jsx  # React Flow graph
│   │   ├── issues/
│   │   │   ├── IssueList.jsx        # TanStack Table
│   │   │   ├── IssueSidePanel.jsx   # Create/view/edit
│   │   │   └── ReadyWorkView.jsx    # Ready work queue
│   │   └── layout/
│   │       ├── Header.jsx           # Top nav
│   │       └── ViewSwitcher.jsx     # View tabs
│   ├── store/
│   │   └── useIssueStore.js         # Zustand store (optimistic updates)
│   ├── lib/
│   │   ├── jsonl.js                 # JSONL parsing
│   │   └── utils.js                 # Helpers
│   └── App.jsx                      # Main component
│
├── .beads/                          # Data directory (gitignored)
│   └── issues.jsonl                 # Primary data file
│
├── package.json                     # Dependencies & scripts
├── jsconfig.json                    # Path alias configuration
├── vite.config.js                   # Vite configuration
├── vitest.config.js                 # Test configuration
├── eslint.config.js                 # ESLint configuration
├── tailwind.config.js               # Tailwind CSS config
└── AGENTS.md                        # Developer guidance for AI assistants
```

## API Reference

### REST Endpoints

```
GET    /api/health              Health check
GET    /api/issues              List all issues
GET    /api/issues/:id          Get single issue
POST   /api/issues              Create issue
PATCH  /api/issues/:id          Update issue
DELETE /api/issues/:id          Close issue
GET    /api/ready               Get ready work
GET    /api/blocked             Get blocked issues
```

### WebSocket Events

```
issue:created      New issue added
issue:updated      Issue modified
issue:deleted      Issue closed (legacy)
issues:refresh     External CLI change detected, refetch
```

## Configuration

The application uses sensible defaults and requires no configuration. For custom setups:

### Environment Variables

Create a `.env` file (optional):

```env
# Backend
PORT=3003

# Frontend
VITE_API_URL=http://localhost:3003/api
```

### Port Configuration

```bash
# Custom backend port
PORT=4000 npm run server

# Custom frontend API URL
VITE_API_URL=http://localhost:4000/api npm run dev
```

## Keyboard Shortcuts

- **Escape** - Close side panel
- **Ctrl/Cmd + K** - Quick command (planned)

## Troubleshooting

### Backend won't start

**Issue:** `Error: bd command not found`

**Solution:** Ensure the Beads CLI is installed and in your PATH:
```bash
which bd
# If not found, install from https://github.com/steveyegge/beads
```

### Issues not loading

**Issue:** Frontend shows "Failed to load issues"

**Solutions:**
1. Check that backend is running: `curl http://localhost:3003/api/health`
2. Verify `.beads/issues.jsonl` exists: `ls -la .beads/`
3. Check server logs for errors

### WebSocket disconnected

**Issue:** "WebSocket disconnected" message in UI

**Solutions:**
1. Check that backend is running on port 3003
2. Check browser console for errors
3. UI auto-reconnects after 5 seconds - wait a moment

### Drag-and-drop not working

**Issue:** Can't drag cards on Kanban board

**Solution:** Minimum drag distance is 8px. Click and drag more decisively.

## Browser Support

- Chrome/Edge (latest 2 versions)
- Firefox (latest 2 versions)
- Safari (latest 2 versions)

## Contributing

Contributions are welcome! Please see [CONTRIBUTING.md](./CONTRIBUTING.md) for guidelines.

## Roadmap

- [ ] Advanced filtering and search
- [ ] Bulk operations
- [ ] Time tracking
- [ ] Comments and activity history
- [ ] File attachments
- [ ] Custom fields
- [ ] Team collaboration features
- [ ] Mobile-responsive design improvements

## License

GPLv3

## Related Projects

- **[Beads](https://github.com/steveyegge/beads)** - The core issue tracker CLI
- **[Beads MCP](https://github.com/steveyegge/beads/tree/main/integrations/beads-mcp)** - MCP server
- **[beads-viewer](https://github.com/mgalpert/beads-viewer)** - The base design for this project.

## Acknowledgments

Built with modern web technologies and designed to complement the excellent [Beads](https://github.com/steveyegge/beads) CLI by Steve Yegge.
Inspiration and design for this project from Michael Galpert.
This is not a fork, but it has a lot in common.

## Support

- **Issues:** https://github.com/timarrowsmith/beads-viewer2/issues
- **Discussions:** https://github.com/timarrowsmith/beads-viewer2/discussions
- **Main Beads Project:** https://github.com/steveyegge/beads
