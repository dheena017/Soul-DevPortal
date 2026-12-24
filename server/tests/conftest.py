"""Shared test setup: every test run uses a throwaway data folder, never the user's real database."""

import os
import sys
import tempfile
from pathlib import Path

os.environ["SOUL_DATA_DIR"] = tempfile.mkdtemp(prefix="soul-portal-test-")

SERVER_DIR = Path(__file__).resolve().parent.parent
if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))
