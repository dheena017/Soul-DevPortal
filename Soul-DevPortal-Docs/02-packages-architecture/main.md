# Shared Packages Architecture — Master Technical Blueprint & Guide

> **Scope**: Monorepo Shared Libraries (`@workspace/*`) & Cross-Runtime Polyglot Tooling  
> **Applies to**: `@workspace/config`, `@workspace/logger`, `@workspace/runner`, and all future shared packages  
> **Status**: `AUTHORITATIVE ARCHITECTURE BLUEPRINT`

---

## Architecture Topology Overview

The Soul Monorepo centralizes all reusable functionality into `Soul-DevPortal-Packages/` (hosted in its own repository at `https://github.com/dheena017/Soul-DevPortal-Packages.git` and linked locally into `Soul-DevPortal`). These **3** packages are consumed polyglot across both TypeScript (via NPM workspaces) and Python (via pip editable packages):

```mermaid
graph TD
    subgraph Root["Soul Monorepo Root"]
        Packages["Soul-DevPortal-Packages/"]
        Projects["Soul-DevPortal-Projects/ + Games (20 Apps)"]
        DevPortal["DevPortal Hub (:5181 / :8008)"]
    end

    subgraph CorePackages["Shared Core Packages"]
        Config["@workspace/config<br/>• Central Ports Matrix<br/>• Tailwind v4 Presets<br/>• TSConfig Bases"]
        Logger["@workspace/logger<br/>• 5-Column ANSI Output<br/>• PII & Secret Masking<br/>• Client Console Bridge<br/>• Vite HMR Banner"]
        Runner["@workspace/runner<br/>• Dual-Stack Supervisor<br/>• Windows Job Objects<br/>• Active Socket Prober<br/>• Interactive Hotkeys"]
    end

    Packages --> Config & Logger & Runner
    Config & Logger & Runner --> Projects
    Config & Logger & Runner --> DevPortal
```

---

## 1. Deep Dive: The Three Core Workspace Packages

### 1.1 `@workspace/config` (Centralized Configuration & Presets)

#### Core Purpose
`@workspace/config` serves as the authoritative single source of truth for:
- Workspace port allocations and network topology.
- Standardized TypeScript compiler configurations (`tsconfig.json`).
- Tailwind CSS v4 design tokens and color scales.
- Code style rules (`prettier`, `eslint`, `pyproject.toml`).

#### Module Architecture & Exports
```text
Soul-DevPortal-Packages/config/
├── package.json                   # NPM manifest with subpath exports
├── pyproject.toml                 # PEP 621 Python manifest (workspace-config)
├── setup.py                       # Setuptools build compatibility
├── README.md                      # Package documentation
├── workspace_config.py            # Consumer compatibility facade
├── __init__.py                    # Root package re-exports
├── index.js                       # ESM entrypoint (tokens & Tailwind preset)
├── index.d.ts                     # TypeScript declarations for root export
├── bin/
│   └── soul-ports.js              # `soul-ports` CLI launcher
├── Preview/                       # Interactive / --demo / --json / --health
│   ├── preview.json
│   ├── run_config.py
│   ├── sample-tsconfig.json
│   └── USAGE.md
├── internal/                      # Tier 1: Core engines (ports, tokens, env)
│   ├── __init__.py
│   ├── env.py                     # Workspace root & project .env loader
│   ├── ports.py                   # 21-project registry + IPv4/IPv6 probing
│   └── tokens.py                  # Python design tokens
├── external/                      # Tier 2: Public facade, run_ports.py & presets/
│   ├── __init__.py
│   ├── run_ports.py               # Active IPv4/IPv6 TCP port conflict auditor CLI
│   └── presets/                   # Presets for tsconfig, tailwind, prettier, eslint, python
│       ├── eslint/                # base.js, react.js, next.js
│       ├── prettier/              # index.json, .prettierignore
│       ├── python/                # pytest.ini, ruff.toml
│       ├── tailwind/              # preset.js, tokens.js
│       └── tsconfig/              # base, library, next, node, react, test
└── tests/                         # Tier 3: Verification suite
    ├── __init__.py
    ├── test_ports_integrity.py    # Uniqueness, range & projects.json parity tests
    ├── test_internal.py           # Unit tests for internal logic
    └── test_external.py           # Facade, ESM & Preview runner tests
```

#### Consumption Patterns

**A. TypeScript Configuration (`client/tsconfig.json`)**:
```json
{
  "extends": "@workspace/config/tsconfig/react.json",
  "include": ["src"]
}
```

**B. Tailwind CSS v4 Integration (`client/src/index.css`)**:
```css
@import "tailwindcss";

@theme {
  --color-brand-primary: #3b82f6;
  --color-surface-obsidian: #09090c;
  --font-mono: 'JetBrains Mono', monospace;
}
```

**C. Port Conflict Scanner CLI**:
```bash
# Scan all monorepo ports for collisions or zombie processes
python Soul-DevPortal-Packages/config/external/run_ports.py

# Automatically terminate rogue processes holding workspace ports
python Soul-DevPortal-Packages/config/external/run_ports.py --kill-conflicts
```

---

### 1.2 `@workspace/logger` (5-Column Telemetry & PII Masking)

#### Core Purpose
`@workspace/logger` provides enterprise-grade structured observability across all client and server runtimes:
- Deterministic 5-column ANSI terminal logging.
- Automatic regular-expression masking of secrets, tokens, and passwords.
- Browser console logging bridge with colored tags and expandable JSON payloads.
- Vite plugin for injecting development server startup banners and HMR telemetry.
- FastAPI / Starlette request logging middleware with execution latency measurement.

#### Module Architecture & Exports
```text
Soul-DevPortal-Packages/logger/
├── package.json
├── pyproject.toml
├── setup.py
├── README.md
├── tsconfig.json
├── workspace_logger.py            # Consumer compatibility facade
├── __init__.py
├── Preview/
│   ├── preview.json
│   ├── run_logger.py
│   ├── sample-output.txt
│   └── USAGE.md
├── internal/                      # Tier 1: Core ANSI formatters, sanitizer, box renderer
│   ├── __init__.py
│   ├── box_renderer.py            # Unicode CLI banner frame renderer
│   ├── colors.py                  # ANSI palette & Windows VT setup
│   ├── formatter.py               # 5-column ANSI layout generator & Uvicorn filter
│   ├── network.py                 # LAN IP & TCP port probing
│   ├── sanitizer.py               # Secret, JWT, GitHub/AWS/Slack & dict masking
│   └── supervisor.py              # Process lifecycle engine
├── external/                      # Tier 2: Public Python facade & TS client/vite/server
│   ├── __init__.py                # Root facade exporting all public APIs
│   ├── ai_logger.py               # AI/LLM telemetry
│   ├── banners.py                 # Fullstack / client / server banners
│   ├── db_logger.py               # SQL query telemetry & slow warnings
│   ├── json_logger.py             # Structured cloud JSON formatter
│   ├── middleware.py              # FastAPI / Starlette logging middleware
│   ├── server_logger.py           # Universal 5-column server logging
│   ├── supervisor.py              # Port & process helpers
│   └── client/                    # TypeScript browser, Node & Vite HMR bridge
│       ├── index.ts               # Root TS re-exports
│       ├── client.ts              # Browser consoleLogger
│       ├── server.ts              # Node.js / Express 5-column middleware
│       └── vite-plugin.ts         # Workspace dev server banner Vite plugin
└── tests/                         # Tier 3: Unit tests
    ├── __init__.py
    ├── test_internal.py           # Tests sanitizer, dict masking and formatters
    └── test_external.py           # Tests middleware, facade & Preview runner
```

#### Consumption Patterns

**A. Browser & React Applications (`client/src/App.tsx`)**:
```typescript
import { consoleLogger } from '@workspace/logger';

// Colored structured logging in browser console
consoleLogger.info('AUTH', 'User session established', { userId: 'usr_9281' });
consoleLogger.action('CART', 'Item added to checkout', { itemsCount: 3 });
consoleLogger.error('API', 'Payment gateway timeout', new Error('Gateway Timeout 504'));
```

**B. Vite HMR Dev Server Banner (`client/vite.config.ts`)**:
```typescript
import { defineConfig } from 'vite';
import { workspaceLoggerPlugin } from '@workspace/logger/vite';

export default defineConfig({
  plugins: [
    workspaceLoggerPlugin({
      serviceName: 'APEXMIND',
      version: '1.0.0',
      port: 5173,
    }),
  ],
});
```

**C. Python FastAPI Backend (`server/main.py`)**:
```python
from fastapi import FastAPI
from logger.external import get_logger
from logger.external.middleware import init_app_logger

app = FastAPI(title="ApexMind")
init_app_logger(app, title="APEXMIND", port=8000)

logger = get_logger("API")

@app.get("/api/v1/sessions")
async def get_sessions():
    logger.info("Retrieved active user sessions", extra={"count": 14})
    return {"sessions": []}
```

---

### 1.3 `@workspace/runner` (Process Supervision & Healthcheck Probing)

#### Core Purpose
`@workspace/runner` provides atomic process management, port conflict resolution, and active readiness verification across all 9 micro-applications:
- **Kernel-Level Sandboxing**: Windows Job Objects (`JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`) and POSIX process groups (`os.setsid`) to guarantee 100% atomic child process cleanup on exit.
- **Sub-Second Active Socket Probing**: Non-blocking TCP socket connect before reporting service status.
- **Interactive Terminal Hotkeys**:
  - `[r]`: Restart backend server.
  - `[f]`: Restart frontend client.
  - `[p]`: Display live process CPU & memory telemetry.
  - `[c]`: Clear terminal console.
  - `[q]`: Cleanly exit all child processes and release ports.

#### Module Architecture & Exports
```text
Soul-DevPortal-Packages/runner/
├── package.json
├── pyproject.toml
├── pyrightconfig.json
├── setup.py
├── README.md
├── workspace_runner.py            # Consumer compatibility facade
├── __init__.py
├── bin/
│   ├── soul-dev.js                # `soul-dev` CLI launcher
│   └── soul-runner.js             # `soul-runner` multi-command CLI
├── Preview/
│   ├── preview.json
│   ├── run_runner.py
│   ├── supervisor-banner.txt
│   └── USAGE.md
├── internal/                      # Tier 1: Core supervision, tree & doctor engines
│   ├── __init__.py
│   ├── builder.py
│   ├── controller.py
│   ├── dashboard.py
│   ├── doctor.py                  # Toolchain, manifest, import & port checks
│   ├── env.py                     # Cascading .env loader
│   ├── formatting.py
│   ├── healthcheck.py             # Non-blocking HTTP/TCP readiness prober
│   ├── installer.py
│   ├── linter.py
│   ├── orchestrator.py
│   ├── ports.py
│   ├── registry.py
│   ├── sandboxing.py              # Windows Job Objects & POSIX process groups
│   ├── stats.py
│   ├── supervisor.py              # Unified dual-supervisor coordinator
│   ├── tree.py                    # Unicode / Markdown / JSON directory tree builder
│   └── typechecker.py
├── external/                      # Tier 2: Public CLI runners & developer tools
│   ├── __init__.py
│   ├── run_all.py                 # Master multi-app orchestrator
│   ├── run_build.py               # Production build runner
│   ├── run_client.py              # Standalone frontend client launcher
│   ├── run_dev.py                 # Fullstack dev runner with port-kill
│   ├── run_doctor.py              # Workspace health & parity doctor CLI
│   ├── run_install.py             # Dual-stack npm/pip installer
│   ├── run_lint.py                # Lint & syntax checker
│   ├── run_server.py              # Standalone backend server launcher
│   ├── run_tree.py                # Noise-free directory tree CLI
│   └── run_typecheck.py           # TypeScript static typechecker
└── tests/                         # Tier 3: Unit tests
    ├── __init__.py
    ├── test_external.py           # Preview runner tests
    ├── test_registry.py           # Projects registry validator
    ├── test_supervisor.py         # Supervisor lifecycle tests
    ├── test_tree_and_doctor.py    # Directory tree & doctor tests
    └── test_visual_len.py         # ANSI visual width padding tests
```

#### Consumption Patterns

**A. Fullstack Development with Automatic Port Cleanup**:
```bash
# Launch both client and server concurrently with automatic port conflict resolution
python Soul-DevPortal-Packages/runner/external/run_dev.py --project apexmind --kill-port --open

# Or via monorepo npm scripts:
npm run dev:apexmind
```

**B. Launching All 9 Applications Concurrently**:
```bash
# Boots the full monorepo stack with managed supervisor
soul-runner all --kill-port

# Print a clean, noise-free directory tree of all shared packages
soul-runner tree --packages

# Run health, manifest parity, import, and port diagnostics
soul-runner doctor
```

---

## 2. Standardized Packages Layout & Directory Architecture

Every shared library in `Soul-DevPortal-Packages/` strictly implements the 3-Tier standard:

```text
Soul-DevPortal-Packages/<package-name>/
├── package.json                   # NPM manifest with subpath exports & run/demo/test scripts
├── pyproject.toml                 # Modern PEP 517/621 build specification
├── setup.py                       # Legacy setuptools build compatibility
├── README.md                      # Architectural overview, API exports & Running Scripts table
├── Preview/                       # Live DevPortal Preview & Interactive/Demo CLI Runners
│   ├── preview.json               # Manifest (title, features, runCommand, demoCommand, sampleInputs)
│   ├── USAGE.md                   # Standardized CLI & script usage guide
│   └── run_<pkg_snake>.py         # Interactive + --demo + --json + --health ANSI-colored runner
├── internal/                      # Tier 1: Private Engine (Consumers must NOT import)
│   ├── __init__.py                # Package initialization
│   ├── models.py                  # Pydantic v2 input/output schemas
│   └── engine.py                  # Core algorithms and business logic (snake_case)
├── external/                      # Tier 2: Public External Facade
│   ├── __init__.py                # Explicit __all__ facade exports
│   ├── routes.py                  # FastAPI APIRouter endpoints
│   └── client/                    # Typed TypeScript/React 19 client facade
└── tests/                         # Tier 3: Isolated Verification Suite
    ├── test_internal.py           # Unit tests targeting internal core
    └── test_external.py           # Integration tests targeting public facade & Preview runner
```

---

## 3. Step-by-Step Package Authoring Playbook

Follow this 7-step runbook when creating a new shared library in `Soul-DevPortal-Packages/`:

### Step 1: Package Naming Conventions
* **NPM / TypeScript Scope**: `@workspace/<name>` (lowercase kebab-case).
* **Python / PyPI Scope**: `workspace-<name>` (module name: `workspace_<name>`).

### Step 2: Scaffold 3-Tier & Preview Directories
```bash
mkdir -p Soul-DevPortal-Packages/<name>/internal
mkdir -p Soul-DevPortal-Packages/<name>/external
mkdir -p Soul-DevPortal-Packages/<name>/tests
mkdir -p Soul-DevPortal-Packages/<name>/Preview
touch Soul-DevPortal-Packages/<name>/internal/__init__.py
touch Soul-DevPortal-Packages/<name>/external/__init__.py
```

### Step 3: Implement Private Core (`internal/`)
```python
# Soul-DevPortal-Packages/<name>/internal/engine.py
def calculate_metric(data: list[float]) -> float:
    if not data:
        return 0.0
    return sum(data) / len(data)
```

### Step 4: Expose Public Facade (`external/__init__.py`)
```python
# Soul-DevPortal-Packages/<name>/external/__init__.py
from ..internal.engine import calculate_metric

__all__ = ["calculate_metric"]
```

### Step 5: Author Synchronized Manifests

**A. `package.json`**:
```json
{
  "name": "@workspace/<name>",
  "version": "2.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "run": "python Preview/run_<name_snake>.py",
    "demo": "python Preview/run_<name_snake>.py --demo",
    "demo:json": "python Preview/run_<name_snake>.py --demo --json",
    "test": "python tests/test_internal.py && python tests/test_external.py"
  },
  "exports": {
    ".": "./external/client/index.ts"
  }
}
```

**B. `pyproject.toml`**:
```toml
[build-system]
requires = ["setuptools>=61.0"]
build-backend = "setuptools.build_meta"

[project]
name = "workspace-<name>"
version = "2.0.0"
description = "Shared package in Soul monorepo"
authors = [{ name = "Soul Team" }]

[tool.setuptools]
py-modules = ["workspace_<name_snake>"]
packages = ["<name_snake>", "<name_snake>.internal", "<name_snake>.external"]
package-dir = { <name_snake> = "." }
include-package-data = true
```

**C. `setup.py`**:
```python
from setuptools import setup, find_packages
setup(name="workspace-<name>", version="2.0.0", packages=find_packages())
```

### Step 6: Verify Isolated Test Suite
```bash
python Soul-DevPortal-Packages/<name>/tests/test_internal.py
python Soul-DevPortal-Packages/<name>/tests/test_external.py
```

### Step 7: Add Live Runtime Preview (`Preview/` + `Package Preview` Tab)
Every package includes a `Preview/` folder automatically crawled by `server/shared/extractors/packages_crawler.py` and rendered in `src/features/packages/detail/PackagePreviousTab.tsx`:
- **`Preview/run_<pkg_snake>.py`**: Interactive prompt mode (with inline `min_val`/`max_val` range validation), `--demo` non-interactive sample run, `--input-json`, `--json`, `--health`, `--no-color`, and ANSI terminal colors.
- **`Preview/USAGE.md`**: Standardized usage table and sample JSON payload.
- **`Preview/preview.json`**: Includes `script`, `runCommand`, `demoCommand`, `jsonDemoCommand`, `sampleInputs`, and `commands` for the **Quick Run & Demo** card.

---

## 4. DevPortal Package Inspector Tabs

Every package in `Soul-DevPortal-Packages/` is rendered in `PackageDetailView` with 5 canonical tabs:

| Tab | Component | Purpose |
| :--- | :--- | :--- |
| **Documentation** | `PackageDocsTab.tsx` | Parsed `README.md` guides and architecture notes |
| **API & Exports** | `PackageApiTab.tsx` | TypeScript & Python exported symbols and signatures |
| **Code Generator** | `PackagePlaygroundTab.tsx` | Copy-ready import snippets and usage boilerplate |
| **Manifest & Metadata** | `PackageManifestTab.tsx` | `package.json`, `pyproject.toml`, scripts, and dependencies |
| **Package Preview (`LIVE`)** | `PackagePreviousTab.tsx` | **Quick Run & Demo** copyable commands (`run`, `demo`, `demo:json`), sample inputs, and tabbed file viewer (`USAGE.md`, `run_<pkg>.py`, `preview.json`) |

---

## 5. Automated Verification Suite & Manifest Parity

To ensure zero drift across all shared packages, execute the complete verification suite:

```powershell
python Soul-DevPortal-Packages/config/tests/test_ports_integrity.py; `
python Soul-DevPortal-Packages/config/tests/test_internal.py; `
python Soul-DevPortal-Packages/config/tests/test_external.py; `
python Soul-DevPortal-Packages/runner/tests/test_registry.py; `
python Soul-DevPortal-Packages/runner/tests/test_supervisor.py; `
python Soul-DevPortal-Packages/logger/tests/test_internal.py; `
python Soul-DevPortal-Packages/logger/tests/test_external.py; `
npx tsc --noEmit -p Soul-DevPortal-Packages/logger/tsconfig.json; `
python scripts/test_all_packages.py
```

---

## 6. Stack Configuration Notes
1. **Vite 8 + FFmpeg.wasm**: `vite.config.js` excludes `@ffmpeg/ffmpeg` and `@ffmpeg/util` from `optimizeDeps` and supports `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: require-corp` when `VITE_ENABLE_SHARED_ARRAY_BUFFER=true`.
2. **SQLite WAL + Background Jobs**: Use `huey` (`SqliteHuey`) or `tinyjobs` for render queues, batch jobs, and scheduled social posts directly on SQLite WAL without Redis or RabbitMQ.
