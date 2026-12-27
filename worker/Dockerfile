# Graphify indexing worker (clones repos, runs graphify extract + wiki + graph.html).
# Build context: repository root (.), dockerfile_location: /worker/Dockerfile.

FROM python:3.12-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends git ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY pyproject.toml README.md LICENSE LICENSE-MIT NOTICE ./
COPY graphify ./graphify
COPY worker ./worker

RUN pip install --no-cache-dir . "psycopg[binary]" "PyJWT[crypto]" requests

RUN useradd --create-home --uid 10001 worker \
    && mkdir -p /data/repos \
    && chown -R worker:worker /data /app

ENV DATA_DIR=/data PYTHONUNBUFFERED=1 PGSSLROOTCERT=/etc/ssl/certs/ca-certificates.crt

CMD ["sh", "-c", "mkdir -p /data/repos && chown -R 10001:10001 /data && exec su -s /bin/sh worker -c 'exec python /app/worker/main.py'"]
