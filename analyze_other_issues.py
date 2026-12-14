import json
from collections import Counter

with open('dataverse-apis.json','r',encoding='utf-8') as f:
    lines = f.readlines()
data = json.loads(''.join(lines[16:]))

report = []
report.append('=== Other potential serialization/type-mapping issues beyond Edm.Guid & Collection(Edm.String) ===')
report.append('')

# Count all parameter types
all_types = Counter()
for op in data:
    for p in op.get('parameters', []):
        all_types[p.get('type','')] += 1
report.append('All parameter types in catalog:')
for t, c in sorted(all_types.items(), key=lambda x: -x[1]):
    report.append(f'  {c:4d} x {t}')
report.append('')

# Functions (GET) with Edm.DateTimeOffset - likely quoted as string
def find_functions_with_type(t):
    return [op for op in data if op.get('kind')=='Function' and any(p.get('type')==t for p in op.get('parameters',[]))]

def find_functions_with_type_prefix(prefix):
    return [op for op in data if op.get('kind')=='Function' and any(p.get('type','').startswith(prefix) for p in op.get('parameters',[]))]

def fmt_params(op):
    return ', '.join([f"{p['name']}:{p['type']}" for p in op.get('parameters',[])])

report.append('Functions with Edm.DateTimeOffset params (risk: quoted as plain string instead of OData datetime)')
for op in find_functions_with_type('Edm.DateTimeOffset'):
    report.append(f"- {op['name']}({fmt_params(op)})")
report.append('')

report.append('Functions with Edm.Binary params (risk: base64 handling / wrong serialization)')
for op in find_functions_with_type('Edm.Binary'):
    report.append(f"- {op['name']}({fmt_params(op)})")
report.append('')

report.append('Functions with Edm.Decimal / Edm.Double / Edm.Single params (risk: precision/notation)')
for t in ['Edm.Decimal','Edm.Double','Edm.Single']:
    ops = find_functions_with_type(t)
    if ops:
        report.append(f'--- {t} ---')
        for op in ops:
            report.append(f"- {op['name']}({fmt_params(op)})")
report.append('')

report.append('Functions with mscrm.* enum/complex params (risk: String(object) or wrong quoting)')
complex_ops = []
for op in data:
    if op.get('kind')=='Function':
        for p in op.get('parameters',[]):
            t = p.get('type','')
            if t.startswith('mscrm.') and not t.startswith('Collection('):
                complex_ops.append((op, p))
                break
for op, _ in complex_ops:
    report.append(f"- {op['name']}({fmt_params(op)})")
report.append('')

report.append('Functions with Collection(mscrm.*) or Collection(Edm.Guid/Int32/etc.) params')
for op in data:
    if op.get('kind')=='Function':
        for p in op.get('parameters',[]):
            t = p.get('type','')
            if t.startswith('Collection(') and t not in ['Collection(Edm.String)']:
                report.append(f"- {op['name']}({fmt_params(op)})")
                break
report.append('')

report.append('Actions with complex/enum params that may also be affected (POST body but codegen type wrong)')
for op in data:
    if op.get('kind')=='Action':
        for p in op.get('parameters',[]):
            t = p.get('type','')
            if t.startswith('mscrm.') or t in ['Edm.DateTimeOffset','Edm.Binary','Edm.Decimal','Edm.Double','Edm.Single']:
                report.append(f"- {op['name']}({fmt_params(op)})")
                break

text = '\n'.join(report)
with open('other_issues_report.txt','w',encoding='utf-8') as f:
    f.write(text)
print(text)
