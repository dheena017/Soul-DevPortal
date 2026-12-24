"""
Server Configuration.
"""

from __future__ import annotations

import os
from typing import Any, Dict

from shared.extractors.manifest_reader import read_json_manifest
from shared.paths import ROOT_PACKAGE_JSON, ROOT_PROJECTS_JSON

# The portal's own ports: environment first, then its projects.json entry, then the defaults
_portal_spec: Dict[str, Any] = read_json_manifest(ROOT_PROJECTS_JSON).get("devportal") or {}
CLIENT_PORT = int(os.environ.get("SOUL_CLIENT_PORT") or _portal_spec.get("frontend_port") or 5181)
PORT = int(os.environ.get("SOUL_SERVER_PORT") or _portal_spec.get("backend_port") or 8008)
HOST = os.environ.get("HOST", "127.0.0.1")
LOG_LEVEL = os.environ.get("LOG_LEVEL", "warning")
APP_VERSION = "0.0.1"
SERVICE_NAME = "Soul-DevPortal-API"


def get_repository_url() -> str:
    """Web address of the portal's repository, from "repository" in the root package.json."""
    repository = read_json_manifest(ROOT_PACKAGE_JSON).get("repository") or ""
    url = repository.get("url", "") if isinstance(repository, dict) else str(repository)
    return url.removeprefix("git+").removesuffix(".git")


def get_portal_info() -> Dict[str, Any]:
    """
    Facts about the portal itself for the page: the ports it runs on (as above) and its author and
    repository links, read from the root package.json.
    """
    manifest = read_json_manifest(ROOT_PACKAGE_JSON)
    author = manifest.get("author") or ""
    if isinstance(author, dict):
        author = author.get("name") or ""
    repo_url = get_repository_url()
    owner_url = repo_url.rsplit("/", 1)[0] if repo_url.count("/") >= 3 else ""
    return {
        "clientPort": CLIENT_PORT,
        "serverPort": PORT,
        "version": APP_VERSION,
        "author": author,
        "repositoryUrl": repo_url,
        # The packages live in their own repository next to this one
        "packagesRepositoryUrl": f"{repo_url}-Packages" if repo_url else "",
        "owner": owner_url.rsplit("/", 1)[-1] if owner_url else "",
        "ownerUrl": owner_url,
    }
