# scripts

Standalone automation and CLI scripts for managing the Soul-DevPortal monorepo, SQLite WAL databases, packages, ports, caches, and AI environment configuration.

## Scripts

| Script | Purpose | Example |
| :--- | :--- | :--- |
| `cli.py` | Workspace CLI helper (`npm run cli`) | `python scripts/cli.py` |
| `health.py` | Check Python, Node, npm, FFmpeg, Git, CUDA/Torch & disk health | `python scripts/health.py` |
| `clean.py` | Clean `__pycache__`, `.pytest_cache`, `.vite`, and `dist` (`--dry-run` / `--apply`) | `python scripts/clean.py --dry-run` |
| `db_wal.py` | Audit `.db`/`.sqlite` files for WAL mode (`--enable-wal` to convert) | `python scripts/db_wal.py` |
| `packages.py` | Audit all packages in `Soul-DevPortal-Packages/` for manifest & test parity | `python scripts/packages.py` |
| `git_status.py` | Git branch & status summary across root and `Soul-DevPortal-Projects/*` | `python scripts/git_status.py` |
| `ports.py` | Inspect or free reserved ports (`5173-5181`, `8000-8008`) | `python scripts/ports.py` |
| `publish.py` | Stage & publish all packages to GitHub Packages (`@dheena017/*`) | `python scripts/publish.py --dry-run` |
