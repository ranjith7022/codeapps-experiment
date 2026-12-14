# Fetch sample records from a table via the Python SDK.
# Usage: python scripts/fetch_records.py <table_logical_name> [top]
import os
import sys

sys.path.insert(0, os.path.join(os.getcwd(), "scripts"))
from auth import get_client, load_env  # noqa: E402


def main():
    load_env()
    table = sys.argv[1] if len(sys.argv) > 1 else "account"
    top = int(sys.argv[2]) if len(sys.argv) > 2 else 5

    client = get_client("dv-query")
    try:
        rows = client.records.list(
            table,
            select=["name", "accountid", "createdon"],
            top=top,
        )
    except Exception:
        # Primary name column differs per table (e.g. contact.fullname).
        # Retry unprojected and show whatever comes back.
        rows = client.records.list(table, top=top)
    print(f"Fetched {len(rows)} record(s) from '{table}':")
    for r in rows[:top]:
        rid = next((v for k, v in r.items() if k.endswith("id")), "?")
        label = r.get("name") or r.get("fullname") or "(no name column)"
        created = r.get("createdon", "")
        print(f"  {rid}  |  {label}  |  created {created}")


if __name__ == "__main__":
    main()
