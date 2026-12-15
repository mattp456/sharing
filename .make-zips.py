# Rebuild <folder>/<folder>.zip for every project folder (only that folder's files).
import os, zipfile, sys
root = os.path.dirname(os.path.abspath(__file__))
for d in sorted(os.listdir(root)):
    p = os.path.join(root, d)
    if d.startswith('.') or not os.path.isdir(p): continue
    out = os.path.join(p, d + '.zip')
    with zipfile.ZipFile(out + '.tmp', 'w', zipfile.ZIP_DEFLATED) as z:
        for base, dirs, files in os.walk(p):
            dirs.sort()
            for f in sorted(files):
                if f in (d + '.zip', d + '.zip.tmp'): continue
                full = os.path.join(base, f); rel = os.path.relpath(full, root)
                zi = zipfile.ZipInfo(rel, (2026, 1, 1, 0, 0, 0)); zi.external_attr = 0o644 << 16; zi.compress_type = zipfile.ZIP_DEFLATED
                z.writestr(zi, open(full, 'rb').read())
    os.replace(out + '.tmp', out); print(out, os.path.getsize(out))
