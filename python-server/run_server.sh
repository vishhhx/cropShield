#!/usr/bin/env bash
set -euo pipefail

# Run the CropShield FastAPI server with Uvicorn from the python-server directory.
# Usage:
#   cd /home/vish/code/test/cropShield/python-server
#   ./run_server.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if [ -f "myenv/bin/activate" ]; then
  # Use the local venv if available.
  # shellcheck disable=SC1091
  source "myenv/bin/activate"
fi

exec uvicorn main:app --host 0.0.0.0 --port 8000 --reload
