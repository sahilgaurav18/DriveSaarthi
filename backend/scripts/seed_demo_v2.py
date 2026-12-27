"""CLI runner for the isolated 35-student synthetic demo dataset (batch: dsdemo-v2).

Usage (from `d:\\DriveSaarthi\\backend`):
  Dry-run (no database writes):
    .\\venv\\Scripts\\python.exe scripts\\seed_demo_v2.py --enable-dev-seed --school-id <UUID> --dry-run

  Seed into a designated dev school:
    .\\venv\\Scripts\\python.exe scripts\\seed_demo_v2.py --enable-dev-seed --school-id <UUID>

  Cleanup ONLY `dsdemo-v2` records:
    .\\venv\\Scripts\\python.exe scripts\\seed_demo_v2.py --enable-dev-seed --school-id <UUID> --cleanup --confirm-cleanup
"""

from __future__ import annotations

import argparse
import json
import sys
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy.orm import sessionmaker  # noqa: E402

from app.core.config import get_settings  # noqa: E402
from app.core.database import build_engine  # noqa: E402
from app.services.demo_seed import SeedGuardError  # noqa: E402
from app.services.demo_seed_v2 import cleanup_demo_v2, seed_demo_v2  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="DriveSaarthi 35-student dev demo seed (dsdemo-v2)")
    parser.add_argument("--enable-dev-seed", action="store_true", required=True)
    parser.add_argument("--school-id", required=True)
    parser.add_argument("--owner-email", default=None)
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--cleanup", action="store_true")
    parser.add_argument("--confirm-cleanup", action="store_true")
    args = parser.parse_args()

    cfg = get_settings()
    if cfg.ENVIRONMENT == "production":
        print("ERROR: Refusing to run dsdemo-v2 seed in ENVIRONMENT='production'.", file=sys.stderr)
        return 2

    try:
        school_id = uuid.UUID(args.school_id)
    except ValueError:
        print(f"ERROR: Invalid --school-id UUID: {args.school_id}", file=sys.stderr)
        return 2

    engine = build_engine(cfg)
    SessionFactory = sessionmaker(bind=engine, future=True)
    try:
        with SessionFactory() as db:
            if args.cleanup:
                summary = cleanup_demo_v2(
                    db,
                    school_id=school_id,
                    owner_email=args.owner_email,
                    confirm_cleanup=args.confirm_cleanup,
                    settings=cfg,
                )
            else:
                summary = seed_demo_v2(
                    db,
                    school_id=school_id,
                    owner_email=args.owner_email,
                    dry_run=args.dry_run,
                    settings=cfg,
                )
        print(
            json.dumps(
                {
                    "mode": "cleanup" if args.cleanup else ("dry_run" if args.dry_run else "seed"),
                    "batch_id": summary.batch_id,
                    "school_id": summary.school_id,
                    "school_name": summary.school_name,
                    "distribution": summary.distribution,
                    "reused": summary.reused,
                    "created": summary.created,
                    "skipped_existing": summary.skipped_existing,
                    "deleted": summary.deleted,
                },
                indent=2,
            )
        )
        return 0
    except SeedGuardError as exc:
        print(f"GUARD_ERROR: {exc}", file=sys.stderr)
        return 3
    finally:
        engine.dispose()


if __name__ == "__main__":
    raise SystemExit(main())
