"""Background worker that polls Neon Postgres for IndexJob rows and runs Graphify."""

from __future__ import annotations

import json
import logging
import os
import re
import shutil
import subprocess
import tempfile
import time
from pathlib import Path
from typing import Any

import jwt
import psycopg
import requests

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(message)s",
)
log = logging.getLogger("graphify-worker")

DATABASE_URL = os.environ.get("DATABASE_URL_UNPOOLED") or os.environ.get("DATABASE_URL")
DATA_DIR = Path(os.environ.get("DATA_DIR", "/data"))
POLL_SECONDS = float(os.environ.get("POLL_INTERVAL_SECONDS", "5"))
JOB_TIMEOUT_SECONDS = int(os.environ.get("JOB_TIMEOUT_SECONDS", "900"))
GITHUB_APP_ID = os.environ.get("GITHUB_APP_ID", "").strip()
GITHUB_APP_PRIVATE_KEY = os.environ.get("GITHUB_APP_PRIVATE_KEY", "").strip()

TOKEN_PATTERN = re.compile(r"x-access-token:[^@]+@")


def scrub(text: str) -> str:
    return TOKEN_PATTERN.sub("x-access-token:***@", text)


def _load_github_app_creds() -> tuple[str, str]:
    app_id = GITHUB_APP_ID
    private_key = GITHUB_APP_PRIVATE_KEY
    if app_id and private_key:
        return app_id, private_key
    if DATABASE_URL:
        try:
            with psycopg.connect(DATABASE_URL) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        'SELECT "appId", "privateKey" FROM "GitHubAppConfig" WHERE id = %s',
                        ("default",),
                    )
                    row = cur.fetchone()
                    if row and row[0] and row[1]:
                        return str(row[0]).strip(), str(row[1]).strip()
        except Exception as exc:
            log.warning("Could not load GitHubAppConfig from DB: %s", exc)
    return app_id, private_key


def get_installation_token(installation_id: int) -> str:
    app_id, raw_key = _load_github_app_creds()
    if not app_id or not raw_key:
        raise RuntimeError("GitHub App credentials are not configured on the worker")
    key = raw_key.replace("\\n", "\n") if "\\n" in raw_key else raw_key
    now = int(time.time())
    app_jwt = jwt.encode(
        {"iat": now - 60, "exp": now + 9 * 60, "iss": app_id},
        key,
        algorithm="RS256",
    )
    resp = requests.post(
        f"https://api.github.com/app/installations/{installation_id}/access_tokens",
        headers={
            "Accept": "application/vnd.github+json",
            "Authorization": f"Bearer {app_jwt}",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "baobab-code-map-worker",
        },
        timeout=30,
    )
    resp.raise_for_status()
    return resp.json()["token"]


def run_cmd(cmd: list[str], cwd: Path | None = None, timeout: int = JOB_TIMEOUT_SECONDS) -> str:
    proc = subprocess.run(
        cmd,
        cwd=str(cwd) if cwd else None,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        timeout=timeout,
        check=False,
    )
    out = scrub(proc.stdout or "")
    if proc.returncode != 0:
        tail = out[-1500:] if out else f"exit code {proc.returncode}"
        raise RuntimeError(f"Command failed ({cmd[0]}): {tail}")
    return out


def count_graph_stats(graph_path: Path) -> tuple[int, int, int]:
    data = json.loads(graph_path.read_text(encoding="utf-8"))
    nodes = data.get("nodes", [])
    links = data.get("links", data.get("edges", []))
    communities = {
        n.get("community")
        for n in nodes
        if isinstance(n, dict) and n.get("community") is not None
    }
    return len(nodes), len(links), len(communities)


def publish_artifacts(repo_id: str, out_dir: Path) -> None:
    target_parent = DATA_DIR / "repos"
    target_parent.mkdir(parents=True, exist_ok=True)
    final_dir = target_parent / repo_id
    staging_dir = target_parent / f".{repo_id}.staging-{int(time.time())}"
    backup_dir = target_parent / f".{repo_id}.old-{int(time.time())}"

    if staging_dir.exists():
        shutil.rmtree(staging_dir)
    staging_dir.mkdir(parents=True, exist_ok=True)

    for filename in ("graph.json", "GRAPH_REPORT.md", "graph.html"):
        src = out_dir / filename
        if src.exists():
            shutil.copy2(src, staging_dir / filename)

    wiki_src = out_dir / "wiki"
    if wiki_src.is_dir():
        shutil.copytree(wiki_src, staging_dir / "wiki")

    if final_dir.exists():
        final_dir.rename(backup_dir)
    staging_dir.rename(final_dir)
    if backup_dir.exists():
        shutil.rmtree(backup_dir, ignore_errors=True)


def process_job(job: dict[str, Any]) -> tuple[str, int, int, int, str]:
    full_name = job["fullName"]
    branch = job["defaultBranch"] or "main"
    installation_id = job["installationId"]
    repo_id = job["repositoryId"]

    logs: list[str] = []
    with tempfile.TemporaryDirectory(prefix="graphify-job-") as tmp:
        repo_dir = Path(tmp) / "repo"

        if installation_id:
            token = get_installation_token(int(installation_id))
            clone_url = f"https://x-access-token:{token}@github.com/{full_name}.git"
        else:
            clone_url = f"https://github.com/{full_name}.git"

        logs.append(f"Cloning {full_name} ({branch})...")
        run_cmd(
            ["git", "clone", "--depth", "1", "--branch", branch, "--single-branch", clone_url, str(repo_dir)],
            timeout=180,
        )
        commit_sha = run_cmd(["git", "rev-parse", "HEAD"], cwd=repo_dir, timeout=30).strip()
        logs.append(f"Checked out {commit_sha[:7]}")

        logs.append("Running graphify extract --code-only...")
        extract_out = run_cmd(["graphify", "extract", str(repo_dir), "--code-only"], cwd=repo_dir)
        logs.append(extract_out[-1500:])

        out_dir = repo_dir / "graphify-out"
        graph_path = out_dir / "graph.json"
        if not graph_path.exists():
            raise RuntimeError("graphify extract did not produce graphify-out/graph.json")

        # Generate GRAPH_REPORT.md + interactive graph.html (best-effort if huge graph).
        try:
            logs.append("Running graphify cluster-only...")
            cluster_out = run_cmd(["graphify", "cluster-only", str(repo_dir)], cwd=repo_dir)
            logs.append(cluster_out[-800:])
        except Exception as exc:
            logs.append(f"cluster-only warning: {scrub(str(exc))}")

        # Generate wiki markdown articles (best-effort).
        try:
            logs.append("Running graphify export wiki...")
            wiki_out = run_cmd(
                ["graphify", "export", "wiki", "--graph", str(graph_path)],
                cwd=repo_dir,
            )
            logs.append(wiki_out[-500:])
        except Exception as exc:
            logs.append(f"export wiki warning: {scrub(str(exc))}")

        node_count, edge_count, community_count = count_graph_stats(graph_path)
        publish_artifacts(repo_id, out_dir)
        logs.append(f"Published {node_count} nodes, {edge_count} edges, {community_count} communities.")
        return commit_sha, node_count, edge_count, community_count, "\n".join(logs)[-8000:]


def recover_stale_jobs(conn: psycopg.Connection) -> None:
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE "IndexJob"
            SET status = CASE WHEN attempts < 3 THEN 'QUEUED'::"JobStatus" ELSE 'FAILED'::"JobStatus" END,
                error = CASE WHEN attempts < 3 THEN error ELSE 'Timed out while indexing' END,
                "finishedAt" = CASE WHEN attempts < 3 THEN NULL ELSE NOW() END,
                "updatedAt" = NOW()
            WHERE status = 'RUNNING'
              AND "startedAt" < NOW() - INTERVAL '30 minutes'
            """
        )
    conn.commit()


def claim_next_job(conn: psycopg.Connection) -> dict[str, Any] | None:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT j.id, j."repositoryId", r."fullName", r."defaultBranch", r."isPrivate", r."installationId"
            FROM "IndexJob" j
            JOIN "Repository" r ON r.id = j."repositoryId"
            WHERE j.status = 'QUEUED'
            ORDER BY j."createdAt" ASC
            LIMIT 1
            FOR UPDATE OF j SKIP LOCKED
            """
        )
        row = cur.fetchone()
        if not row:
            conn.commit()
            return None

        job = {
            "id": row[0],
            "repositoryId": row[1],
            "fullName": row[2],
            "defaultBranch": row[3],
            "isPrivate": row[4],
            "installationId": row[5],
        }
        cur.execute(
            """
            UPDATE "IndexJob"
            SET status = 'RUNNING', "startedAt" = NOW(), attempts = attempts + 1, "updatedAt" = NOW()
            WHERE id = %s
            """,
            (job["id"],),
        )
        cur.execute(
            """
            UPDATE "Repository"
            SET status = 'INDEXING', "lastError" = NULL, "updatedAt" = NOW()
            WHERE id = %s
            """,
            (job["repositoryId"],),
        )
    conn.commit()
    return job


def mark_succeeded(
    job_id: str,
    repo_id: str,
    commit_sha: str,
    node_count: int,
    edge_count: int,
    community_count: int,
    logs: str,
) -> None:
    with psycopg.connect(DATABASE_URL) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE "IndexJob"
                SET status = 'SUCCEEDED', "finishedAt" = NOW(), "commitSha" = %s, logs = %s, error = NULL, "updatedAt" = NOW()
                WHERE id = %s
                """,
                (commit_sha, logs, job_id),
            )
            cur.execute(
                """
                UPDATE "Repository"
                SET status = 'READY',
                    "lastCommitSha" = %s,
                    "lastIndexedAt" = NOW(),
                    "nodeCount" = %s,
                    "edgeCount" = %s,
                    "communityCount" = %s,
                    "lastError" = NULL,
                    "updatedAt" = NOW()
                WHERE id = %s
                """,
                (commit_sha, node_count, edge_count, community_count, repo_id),
            )
        conn.commit()


def mark_failed(job_id: str, repo_id: str, error_msg: str) -> None:
    safe_err = scrub(error_msg)[:2000]
    with psycopg.connect(DATABASE_URL) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE "IndexJob"
                SET status = 'FAILED', "finishedAt" = NOW(), error = %s, "updatedAt" = NOW()
                WHERE id = %s
                """,
                (safe_err, job_id),
            )
            cur.execute(
                """
                UPDATE "Repository"
                SET status = 'FAILED', "lastError" = %s, "updatedAt" = NOW()
                WHERE id = %s
                """,
                (safe_err, repo_id),
            )
        conn.commit()


def main() -> None:
    if not DATABASE_URL:
        raise SystemExit("DATABASE_URL is not set")
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    log.info("graphify-worker started (DATA_DIR=%s, poll=%ss)", DATA_DIR, POLL_SECONDS)

    last_recovery = 0.0
    while True:
        try:
            with psycopg.connect(DATABASE_URL) as conn:
                if time.time() - last_recovery > 300:
                    recover_stale_jobs(conn)
                    last_recovery = time.time()
                job = claim_next_job(conn)

            if not job:
                time.sleep(POLL_SECONDS)
                continue

            log.info("Claimed job %s for %s", job["id"], job["fullName"])
            try:
                sha, nodes, edges, communities, logs = process_job(job)
                mark_succeeded(job["id"], job["repositoryId"], sha, nodes, edges, communities, logs)
                log.info(
                    "Finished job %s (%s): %d nodes, %d edges, %d communities",
                    job["id"],
                    job["fullName"],
                    nodes,
                    edges,
                    communities,
                )
            except Exception as exc:
                log.exception("Job %s failed for %s", job["id"], job["fullName"])
                mark_failed(job["id"], job["repositoryId"], str(exc))
        except Exception:
            log.exception("Worker loop error; retrying in %ss", POLL_SECONDS)
            time.sleep(POLL_SECONDS)


if __name__ == "__main__":
    main()
