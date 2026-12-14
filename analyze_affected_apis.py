import json

with open('dataverse-apis.json','r',encoding='utf-8') as f:
    lines = f.readlines()
data = json.loads(''.join(lines[16:]))

functions = [op for op in data if op.get('kind')=='Function']
actions = [op for op in data if op.get('kind')=='Action']

def fmt_params(op):
    return ', '.join([f"{p['name']}:{p['type']}" for p in op.get('parameters',[])])

def has_type(op, t):
    return any(p.get('type')==t for p in op.get('parameters',[]))

report = []
report.append('=== Dataverse APIs likely affected by issue #395 serialization bug ===')
report.append(f'Total operations in environment: {len(data)}')
report.append(f'Functions: {len(functions)}, Actions: {len(actions)}')
report.append('')
report.append('HIGHEST RISK: Functions with Edm.Guid parameters (URL-style GET calls)')
for op in functions:
    if has_type(op, 'Edm.Guid'):
        report.append(f"- {op['name']}({fmt_params(op)})")
report.append('')
report.append('HIGHEST RISK: Functions with Collection(Edm.String) parameters')
for op in functions:
    if has_type(op, 'Collection(Edm.String)'):
        report.append(f"- {op['name']}({fmt_params(op)})")
report.append('')
report.append('HIGH RISK: Functions with Collection(Edm.Guid) parameters')
for op in functions:
    if has_type(op, 'Collection(Edm.Guid)'):
        report.append(f"- {op['name']}({fmt_params(op)})")
report.append('')
report.append('MEDIUM RISK: Actions with Edm.Guid parameters (POST body, but codegen still wrong)')
for op in actions:
    if has_type(op, 'Edm.Guid'):
        report.append(f"- {op['name']}({fmt_params(op)})")
report.append('')
report.append('MEDIUM RISK: Actions with Collection(Edm.String) parameters')
for op in actions:
    if has_type(op, 'Collection(Edm.String)'):
        report.append(f"- {op['name']}({fmt_params(op)})")

text = '\n'.join(report)
with open('affected_apis_report.txt','w',encoding='utf-8') as f:
    f.write(text)
print(text)
