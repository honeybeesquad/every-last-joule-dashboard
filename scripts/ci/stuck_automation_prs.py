#!/usr/bin/env python3
"""List automation PRs that have been open too long, one Markdown bullet each.

The scheduled committers (relay pull, history append, Nicaragua capture) each
keep one PR on a fixed automation/* branch and force-push it until it
auto-merges. The PR keeps its original createdAt through those pushes, so its
age is how long that feed has not reached main.

Input: the JSON from
  gh pr list --state open --json number,title,headRefName,createdAt,isCrossRepository
Forks are ignored: anyone can name a fork branch automation/*.
"""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

MAX_AGE_HOURS = 48


def stuck(prs: list[dict], now: datetime) -> list[str]:
    found = []
    for pr in prs:
        if pr["isCrossRepository"] or not pr["headRefName"].startswith("automation/"):
            continue
        created = datetime.fromisoformat(pr["createdAt"].replace("Z", "+00:00"))
        hours = (now - created).total_seconds() / 3600
        if hours > MAX_AGE_HOURS:
            found.append((hours, pr))
    found.sort(key=lambda item: -item[0])
    return [
        f"- PR #{pr['number']} ({pr['headRefName']}) has been open {hours / 24:.1f} days "
        f"(threshold {MAX_AGE_HOURS}h): {pr['title']}"
        for hours, pr in found
    ]


def main(argv: list[str]) -> int:
    if len(argv) not in (2, 3):
        print("usage: stuck_automation_prs.py PRS_JSON [NOW_ISO]", file=sys.stderr)
        return 2
    now = datetime.fromisoformat(argv[2].replace("Z", "+00:00")) if len(argv) == 3 else datetime.now(timezone.utc)
    for line in stuck(json.loads(Path(argv[1]).read_text()), now):
        print(line)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
