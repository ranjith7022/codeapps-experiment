# Scan all tables in the org and report ChangeTrackingEnabled state.
# Read-only metadata query (EntityDefinitions). Results also written to CSV.
import csv
import os
import sys

sys.path.insert(0, os.path.join(os.getcwd(), "scripts"))
from auth import get_plugin_headers, get_token, load_env  # noqa: E402

import requests  # noqa: E402


def ascii_label(label):
    """Extract a display-name string from an OData Label, ASCII-safe."""
    if not label:
        return ""
    labels = label.get("LocalizedLabels") or []
    if labels:
        return str(labels[0].get("Label", "")).encode("ascii", "replace").decode()
    return ""


def main():
    load_env()
    base_url = os.environ["DATAVERSE_URL"].rstrip("/")
    headers = get_plugin_headers("dv-metadata", token=get_token())

    rows = []
    url = (
        f"{base_url}/api/data/v9.2/EntityDefinitions"
        "?$select=LogicalName,SchemaName,DisplayName,"
        "ChangeTrackingEnabled,IsCustomEntity,IsPrivate"
    )
    while url:
        resp = requests.get(url, headers=headers, timeout=120)
        if resp.status_code != 200:
            print(f"FAILED: {resp.status_code} {resp.text[:500]}")
            sys.exit(1)
        data = resp.json()
        rows.extend(data.get("value", []))
        url = data.get("@odata.nextLink")

    ct_on = [r for r in rows if r.get("ChangeTrackingEnabled")]
    ct_off_custom = [
        r for r in rows
        if not r.get("ChangeTrackingEnabled") and r.get("IsCustomEntity")
        and not r.get("IsPrivate")
    ]

    print(f"Total non-private tables scanned : {len(rows)}")
    print(f"Tables with change tracking ON   : {len(ct_on)}")
    for r in sorted(ct_on, key=lambda x: x["LogicalName"]):
        print(f"  ON  {ascii_label(r.get('DisplayName')):<40} {r['LogicalName']}")
    print(f"\nCustom tables with CT off        : {len(ct_off_custom)}")
    for r in sorted(ct_off_custom, key=lambda x: x["LogicalName"]):
        print(f"  off {ascii_label(r.get('DisplayName')):<40} {r['LogicalName']}")

    out_csv = os.path.join(os.getcwd(), "change_tracking_scan.csv")
    with open(out_csv, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["logical_name", "schema_name", "display_name",
                         "change_tracking_enabled", "is_custom_entity"])
        for r in sorted(rows, key=lambda x: x["LogicalName"]):
            writer.writerow([
                r["LogicalName"], r["SchemaName"], ascii_label(r.get("DisplayName")),
                r.get("ChangeTrackingEnabled"), r.get("IsCustomEntity"),
            ])
    print(f"\nFull report written to {out_csv}")


if __name__ == "__main__":
    main()
