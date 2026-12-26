"""CLI runner for DriveSaarthi development-only synthetic demo data.

Usage (from `d:\\DriveSaarthi\\backend`):
  Seed (idempotent):
    .\\venv\\Scripts\\python.exe scripts\\seed_demo_data.py --enable-dev-seed --school-id <SCHOOL_UUID>

  Dry-run (no database writes):
    .\\venv\\Scripts\\python.exe scripts\\seed_demo_data.py --enable-dev-seed --school-id <SCHOOL_UUID> --dry-run

  Cleanup ONLY synthetic seed batch records:
    .\\venv\\Scripts\\python.exe scripts\\seed_demo_data.py --enable-dev-seed --school-id <SCHOOL_UUID> --cleanup --confirm-cleanup
"""

from __future__ import annotations

import argparse
import json
import sys
import uuid
from pathlib import Path

# Allow running directly via `python scripts/seed_demo_data.py` from `backend/`.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy.orm import sessionmaker  # noqa: E402

from app.core.config import get_settings  # noqa: E402
from app.core.database import build_engine  # noqa: E402
from app.services.demo_seed import (  # noqa: E402
    SeedGuardError,
    cleanup_demo_data,
    seed_demo_data,
)


def main() -> int:
    parser = argparse.ArgumentParser(description="DriveSaarthi dev-only synthetic demo seed CLI")
    parser.add_argument(
        "--enable-dev-seed",
        action="store_true",
        help="Explicit opt-in flag required to run synthetic seeding or cleanup.",
    )
    parser.add_argument(
        "--school-id",
        required=True,
        help="UUID of the existing active development school to seed/clean.",
    )
    parser.add_argument(
        "--owner-email",
        default=None,
        help="Optional owner email to verify against active school_owner membership.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate guards and simulate seeding without committing any database writes.",
    )
    parser.add_argument(
        "--cleanup",
        action="store_true",
        help="Delete ONLY synthetic seed batch records for the target school.",
    )
    parser.add_argument(
        "--confirm-cleanup",
        action="store_true",
        help="Explicit confirmation flag required alongside --cleanup.",
    )
    args = parser.parse_args()

    if not args.enable_dev_seed:
        print("ERROR: --enable-dev-seed flag is required.", file=sys.stderr)
        return 2

    cfg = get_settings()
    if cfg.ENVIRONMENT == "production":
        print("ERROR: Refusing to execute demo seed in ENVIRONMENT='production'.", file=sys.stderr)
        return 2

    try:
        target_school_id = uuid.UUID(args.school_id)
    except ValueError:
        print(f"ERROR: Invalid --school-id UUID: {args.school_id}", file=sys.stderr)
        return 2

    engine = build_engine(cfg)
    SessionFactory = sessionmaker(bind=engine, future=True)
    try:
        with SessionFactory() as db:
            if args.cleanup:
                summary = cleanup_demo_data(
                    db,
                    school_id=target_school_id,
                    owner_email=args.owner_email,
                    confirm_cleanup=args.confirm_cleanup,
                    settings=cfg,
                )
            else:
                summary = seed_demo_data(
                    db,
                    school_id=target_school_id,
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
                    "owner_user_id": summary.owner_user_id,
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

