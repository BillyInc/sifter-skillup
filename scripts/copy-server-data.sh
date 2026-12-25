#!/bin/sh
# Copy the data files the API reads while it runs into the folder that is sent to
# the server. They live outside backend/, and the deploys send only backend/.
#
#   sh scripts/copy-server-data.sh backend
#
# The API looks beside its own folder and then inside it (backend/data_files.py),
# so each file keeps its path from the repository root. The Dockerfile copies the
# same files; backend/tests/test_server_data_files.py keeps the two lists, and the
# files the code opens, the same.
set -eu

DEST=${1:?usage: copy-server-data.sh <folder>}
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)

while IFS= read -r file; do
  # A missing source stops the deploy here, before anything is sent.
  test -s "$ROOT/$file" || { echo "missing data file: $file" >&2; exit 1; }
  mkdir -p "$DEST/$(dirname -- "$file")"
  cp "$ROOT/$file" "$DEST/$file"
  echo "added $file"
done <<'FILES'
data/career-mapping/domain_specialization_catalog.json.gz
data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json.gz
data/career-mapping/_audit/D078_MASTER_GUIDED_EXPERIENCE_RECONCILIATION_2026_10_12.json.gz
data/career-mapping/_audit/D078_PROGRAMME_TO_ROLE_LEARNING_PATH_GRAPH_2026_10_15.json.gz
data/career-mapping/_audit/D078_ROLE_TOOL_ROUTE_ENRICHMENT_2026_10_16.json.gz
src/data/d078MethodAwareUiData.json
FILES
