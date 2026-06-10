"""Local development server for the FastAPI backend.

Run with: python api/dev.py
Or via npm: npm run dev:api
"""

from __future__ import annotations

import sys
from pathlib import Path

project_root = str(Path(__file__).resolve().parent.parent)
if project_root not in sys.path:
    sys.path.insert(0, project_root)


def main() -> None:
    """Start the development server."""
    import uvicorn

    print("Starting FastAPI development server...")
    print("API docs: http://localhost:8000/api/docs")
    print("Health:   http://localhost:8000/api/health")
    print()

    uvicorn.run(
        "api.index:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        reload_dirs=[str(Path(__file__).resolve().parent)],
        log_level="info",
    )


if __name__ == "__main__":
    main()
