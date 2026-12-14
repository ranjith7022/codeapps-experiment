# Enable change tracking on a table and verify before/after.
# Usage: python scripts/set_change_tracking.py <logical_name> [on|off]
import os
import sys

sys.path.insert(0, os.path.join(os.getcwd(), "scripts"))
from auth import get_plugin_headers, get_token, load_env  # noqa: E402

import requests  # noqa: E402


def get_ct(base_url, headers, logical_name):
    url = (
        f"{base_url}/api/data/v9.2/EntityDefinitions(LogicalName='{logical_name}')"
        "?$select=LogicalName,SchemaName,DisplayName,EntitySetName,"
        "ChangeTrackingEnabled"
    )
    resp = requests.get(url, headers=headers, timeout=120)
    if resp.status_code != 200:
        print(f"GET FAILED: {resp.status_code} {resp.text[:400]}")
        sys.exit(1)
    return resp.json()


def main():
    load_env()
    if len(sys.argv) < 2:
        print("Usage: python scripts/set_change_tracking.py <logical_name> [on|off]")
        sys.exit(1)
    logical_name = sys.argv[1]
    desired = True
    if len(sys.argv) > 2 and sys.argv[2].lower() == "off":
        desired = False

    base_url = os.environ["DATAVERSE_URL"].rstrip("/")
    headers = get_plugin_headers("dv-metadata", token=get_token())

    before = get_ct(base_url, headers, logical_name)
    print(f"Table                    : {before['LogicalName']} ({before['SchemaName']})")
    print(f"EntitySetName            : {before.get('EntitySetName', '')}")
    print(f"ChangeTrackingEnabled    : {before['ChangeTrackingEnabled']}  (before)")

    if bool(before["ChangeTrackingEnabled"]) == desired:
        print(f"No change needed - already {'ON' if desired else 'OFF'}.")
        return

    # Metadata update: PUT only the changed property.
    put_url = (
        f"{base_url}/api/data/v9.2/EntityDefinitions(LogicalName='{logical_name}')"
    )
    put_headers = dict(headers)
    put_headers["Content-Type"] = "application/json"
    resp = requests.put(
        put_url,
        json={"ChangeTrackingEnabled": desired},
        headers=put_headers,
        timeout=120,
    )
    if resp.status_code not in (200, 204):
        print(f"PUT FAILED: {resp.status_code} {resp.text[:400]}")
        sys.exit(1)
    print("PUT succeeded (204 expected).")

    after = get_ct(base_url, headers, logical_name)
    print(f"ChangeTrackingEnabled    : {after['ChangeTrackingEnabled']}  (after)")
    status = "OK - verified" if after["ChangeTrackingEnabled"] == desired else "MISMATCH"
    print(status)


if __name__ == "__main__":
    main()
