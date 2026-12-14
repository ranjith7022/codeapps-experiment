import json, os, collections

raw = open(os.path.join(os.environ["TEMP"], "apis_fresh_dump.txt"), encoding="utf-8", errors="replace").read()
idx = raw.find('{\n  "success"')
if idx == -1:
    # fall back: first standalone '{' line
    for line_start in [m.start() for m in __import__("re").finditer(r"^\{", raw, re.M)]:
        try:
            data = json.loads(raw[line_start:])
            break
        except json.JSONDecodeError:
            continue
else:
    data = json.loads(raw[idx:])

ops = data["items"]
print("total ops:", len(ops))
json.dump(ops, open("apis_fresh_ops.json", "w", encoding="utf-8"), indent=1)

singles = collections.Counter()
colls = collections.Counter()
single_users = {}
for o in ops:
    for p in o.get("parameters", []):
        t = p.get("type", "")
        if t.startswith("Collection(mscrm."):
            colls[t] += 1
        elif t.startswith("mscrm.") and t != "mscrm.crmbaseentity":
            singles[t] += 1
            single_users.setdefault(t, []).append((o["name"], o["kind"], p["name"]))

print("--- Collection(mscrm.X) types (fresh) ---")
for t, c in colls.most_common():
    print(f"{c:3} {t}")

print("\n--- single mscrm.X param types, likely ENUMS (heuristic: name not ending in typical complex/entity patterns) ---")
# We can't see the CSDL enum list here; print all with example users so we can eyeball.
for t, c in singles.most_common():
    users = ", ".join(f"{n}({pn})" for n, k, pn in single_users[t][:4])
    print(f"{c:3} {t}  ->  {users}")
