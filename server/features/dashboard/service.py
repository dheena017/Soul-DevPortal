"""
Dashboard Aggregator Service.
Aggregates ALL Projects, ALL Packages, and ALL Docs, commands from package.json, and telemetry into one live contract.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from features.projects.service import PROJECT_SCANS, ProjectService
from features.packages.service import PACKAGE_SCANS, PackageService
from features.docs.service import DocService
from features.soul_dev_portal.service import SoulDevPortalService
from shared.config import get_portal_info
from shared.telemetry import compute_workspace_telemetry
from shared.paths import DB_PATH, SCHEMA_PATH
from database.repository import DatabaseRepository


class DashboardService:
    def __init__(self):
        self.project_service = ProjectService()
        self.package_service = PackageService()
        self.doc_service = DocService()
        self.portal_service = SoulDevPortalService()
        self.repo = DatabaseRepository(DB_PATH, SCHEMA_PATH)
        self._saved_packages: Optional[List[Dict[str, Any]]] = None

    def get_dashboard_overview(self, force_refresh: bool = False) -> Dict[str, Any]:
        """Consolidates all 3 domains into the live overview contract."""
        projects = self.project_service.get_all_projects(force_refresh=force_refresh)
        packages = self.package_service.get_all_packages(force_refresh=force_refresh)
        refreshing = PROJECT_SCANS.refreshing or PACKAGE_SCANS.refreshing
        docs = self.doc_service.get_all_docs()
        commands_data = self.portal_service.get_commands()
        stats = compute_workspace_telemetry(projects, packages, docs)

        # Synchronize live snapshot into SQLite WAL
        try:
            self.repo.save_projects(projects)
            # Thousands of symbol rows: write them only after a new scan, not on every page load
            if packages is not self._saved_packages:
                self.repo.save_packages(packages)
                self._saved_packages = packages
            self.repo.save_docs(docs)
            self.repo.record_telemetry(stats)
        except Exception:
            pass

        project_rules_doc = self.doc_service.get_file_content("01-project-architecture", "golden-rules")
        packages_guide_doc = self.doc_service.get_file_content("02-packages-architecture", "main")
        ports_guide_doc = self.doc_service.get_file_content("03-networking-and-ports", "main")
        tech_stack_doc = self.doc_service.get_file_content("01-project-architecture", "main")
        cheatsheet_doc = self.doc_service.get_file_content("04-cheatsheets", "main")

        docs_hierarchy = self.doc_service.get_navigation()

        return {
            "meta": {
                "generator": "Soul Workspace FastAPI Engine",
                "version": "2.0.0",
                "scannedAt": datetime.now(timezone.utc).isoformat(),
                # A newer scan is running, so it is worth asking again in a moment
                "refreshing": refreshing,
            },
            "stats": stats,
            "projects": projects,
            "packages": packages,
            "docs": docs,
            "docsHierarchy": docs_hierarchy,
            "guides": self.doc_service.get_guides(),
            "portal": get_portal_info(),
            "commands": commands_data.get("commands", []),
            "rootScripts": commands_data.get("rawScripts", {}),
            "projectRulesBlocks": project_rules_doc.get("blocks", []),
            "guideBlocks": packages_guide_doc.get("blocks", []),
            "portGuideBlocks": ports_guide_doc.get("blocks", []),
            "techStackBlocks": tech_stack_doc.get("blocks", []),
            "cheatsheetBlocks": cheatsheet_doc.get("blocks", []),
        }
