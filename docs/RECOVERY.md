# Recovery and storage

## Backup and restore

1. Schedule a write freeze. Block uploads and deletions, drain jobs, stop the API and worker, and suspend retention. Record the image digest, migration revision, bucket or volume identifier and effective parsing limits. Keep secrets separately.
2. With PostgreSQL running, use `docker compose exec -T db pg_dump -U doctor -Fc -f /tmp/doctor.dump doctor` then `docker compose cp db:/tmp/doctor.dump ./doctor.dump` in a protected location outside source control. Use a fresh destination per backup. Avoid binary redirection through Windows PowerShell. Encrypt backups and restrict access to the dump, including its temporary container copy.
3. Snapshot the matching objects volume or copy the bucket with object versions and checksums. SQL contains ownership and recipes. The original files are separate. Check every dataset ID against its UUID in lowercase hex without hyphens. Record counts and hashes before lifting the freeze.
4. Restore to a clean isolated environment with the same software and limits. Disable registration and set DOCTOR_RETENTION_DAYS=0 during verification. Restore files or bucket first. Copy the dump to the new database container and run `createdb -U doctor recovered` then `pg_restore -U doctor -d recovered --exit-on-error /tmp/doctor.dump` there. Use a fresh Redis queue. Point both processes at the restored database and objects.
5. Compare the manifest, verify migrations and reopen representative datasets as their owners. Check version heads, replayed values, exports and original hashes. Investigate missing or extra objects before cutover. Keep the old environment intact for rollback. Restore retention only after approval of the recovered data.

## Storage checks and deletion recovery

New originals have SHA-256 receipts in object_receipts. Reopening verifies bytes before parsing. Missing or inaccessible objects return HTTP 503 and checksum mismatch returns 409. Legacy originals without receipts still need an external manifest. Replay also compares the saved output fingerprint. Keep the matching code revision, dependencies, database and object snapshot together.

SQL removal commits before deleting the original. A 202 response means library access has ended while physical deletion is pending. Check with SELECT count(*) FROM object_receipts WHERE delete_from IS NOT NULL. Recovery retries a bounded batch on the configured storage location. Restore access to the same endpoint and bucket or local path, then confirm the count falls. A moved backup may reference the previous location. Reconcile those receipts privately before resuming retention. Deletion from the active store does not erase independent backups or noncurrent bucket versions.

A crash during upload or ambiguous commit can leave an unreferenced object. Compare stored keys with dataset IDs and pending receipts under a write freeze. Quarantine discrepancies for owner review. Never infer that an object is disposable solely because a query failed.

## Job interruptions

Check /health for process liveness and /ready for dependency access. Restore PostgreSQL, storage and Redis, then restart workers if necessary. Worker registration may outlive a killed process. Confirm a synthetic job completes. A single SQL claim guards each job. Pending identical submissions reuse its ID. A running claim expires after the processing limit plus 30 seconds, queued work after 14 times the limit. The API sweeps at startup and every 30 seconds while dependencies are healthy. Inspect job status and resubmit failed work explicitly. A late completion cannot replace a terminal status. Local cancellation is cooperative.

## S3 configuration

Set DOCTOR_BUCKET, DOCTOR_ENDPOINT and AWS_DEFAULT_REGION on both services. Supply AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY through private runtime configuration. Keep credentials out of URLs. Use HTTPS outside disposable local networks. Allow bucket health checks and object read, conditional create and deletion. Require support for If-None-Match on PUT. Versions replay from the original object and SQL events. Bucket versioning and lifecycle policies are separate operator controls. SQL and object operations have no shared transaction. Check for orphans and missing blobs after crashes, especially during deletion.

## Disposable drill

From the root with Docker Compose and Python 3.13 available, set a unique DOCTOR_IMAGE tag, run `docker build -t $env:DOCTOR_IMAGE .` in PowerShell, then `& "$HOME/.venvs/ml-data-doctor/Scripts/python.exe" scripts/recovery_drill.py`. The script creates a random Compose project with an ephemeral loopback port, private Moto S3 emulator and synthetic credentials. It removes only its project volumes on exit. It saves the synthetic original separately and restores a PostgreSQL dump into a new database. With the source bucket offline, a second Moto service receives the saved bytes and the restored metadata is replayed. The drill verifies migrations, outages of PostgreSQL, object storage and Redis, two simultaneous SQL claims under a controlled lock, duplicate suppression, abrupt worker loss, expiry, explicit retry, distinct results for four preprocessing requests and deletion. Redis recovery includes restarting workers.

Moto is memory-backed. Pausing it tests an outage. Recovery into the second service tests independent restoration of saved bytes on the same host. Provider retention, disk loss, production IAM, large-bucket reconciliation and cross-host disaster recovery require separate validation.

The 914121d image passed this drill on an isolated Compose project. The normal install and restart check used a separate project and completed an RQ comparison after recovery. Do not reuse a real installation for these drills.

## Restoring analysis history

This revision uses the existing SQL event and job tables. No schema migration was added for comparisons. Keep a protected matching copy of the original bytes, database, private configuration and exact software revision before upgrades. Rebuild in isolation first. Reopen an owned dataset and restore a version with its saved split and exclusions. Verify its fingerprint, row counts, previous comparisons and test history. Check a completed evaluation against its saved version before collecting it. Do not silently retry a final evaluation. Older clients may reject newer recipe fields. Roll back to a matching snapshot and binary together and retain any later writes separately.
