"""The month's costs for one parent as a CSV file (the Download button on the analysis card in the family Chat).

GET /api/families/{family_id}/care-profiles/{care_profile_id}/costs.csv?start=YYYY-MM-DD&end=YYYY-MM-DD
needs dashboard.view, like the analysis itself. Each kind of cost is listed only if the member may view it.
"""

import csv
import io
from datetime import date

from fastapi import APIRouter, Query, Response
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, DbSession
from app.models.care_profile import CareProfile
from app.models.user import User
from app.services import monthly_analysis
from app.services.errors import NotFound
from app.services.permissions import get_membership, permission_codes_for, require

router = APIRouter(prefix="/api/families/{family_id}/care-profiles/{care_profile_id}", tags=["costs"])

MAX_DAYS = 400


@router.get("/costs.csv")
def costs_csv(family_id: str, care_profile_id: str, start: date = Query(), end: date = Query(),
              db: Session = DbSession, user: User = CurrentUser) -> Response:
    require(db, user.id, family_id, "dashboard.view")
    profile = db.get(CareProfile, care_profile_id)
    if profile is None or profile.family_id != family_id:
        raise NotFound("Care profile not found")
    if end < start or (end - start).days > MAX_DAYS:
        raise ValueError("Choose a period of at most 13 months")
    codes = set(permission_codes_for(db, get_membership(db, user.id, family_id)))
    items = monthly_analysis.cost_items(db, profile, start, end, codes) or []

    out = io.StringIO()
    out.write("﻿")  # so Excel reads the rupee sign and names correctly
    w = csv.writer(out)
    w.writerow(["Date", "Kind", "Item", "Amount (INR)"])
    for i in sorted(items, key=lambda i: (i["date"], i["label"])):
        w.writerow([i["date"].isoformat(), monthly_analysis.COST_KINDS[i["kind"]], _cell(i["label"]),
                    f"{i['amount']:.2f}"])
    w.writerow([])
    w.writerow(["", "", "Total", f"{sum((i['amount'] for i in items), 0):.2f}"])
    name = f"costs-{profile.display_name}-{start.isoformat()[:7]}"
    if end.isoformat()[:7] != start.isoformat()[:7]:
        name += f"-to-{end.isoformat()[:7]}"
    safe = "".join(c if c.isalnum() or c in "-_" else "-" for c in name)
    return Response(content=out.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="{safe}.csv"',
                             "Cache-Control": "private, no-store"})


def _cell(text: str) -> str:
    """Stop a spreadsheet from running a typed-in title such as "=HYPERLINK(...)" as a formula."""
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text
