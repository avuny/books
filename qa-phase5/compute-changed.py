#!/usr/bin/env python3
"""Compute the Phase 5 changed-file list: local working copy vs branch head tree.
Compares git blob SHAs (sha1('blob <len>\\0<content>')). Writes JSON list to
qa-phase5/phase5-changed.json. Excludes node_modules, .turbo, dist build output
(unless tracked), expo/dist artifacts, and qa-phase5/scratch.
"""
import hashlib, json, os, subprocess, sys

ROOT = "/home/hatch/workspace/mobile-redesign"
HEAD = "b2aeeb0"

def gh(method, path, body=None):
    cmd = ["python3", "/home/hatch/workspace/tools/gh.py", method, path]
    if body is not None:
        cmd.append(json.dumps(body))
    return json.loads(subprocess.check_output(cmd, text=True))

def blob_sha(data: bytes) -> str:
    h = hashlib.sha1()
    h.update(b"blob %d\x00" % len(data))
    h.update(data)
    return h.hexdigest()

def main():
    tree = gh("GET", f"/repos/avuny/books/git/trees/{HEAD}?recursive=1")
    assert not tree.get("truncated"), "tree truncated!"
    remote = {e["path"]: e["sha"] for e in tree["tree"] if e["type"] == "blob"}
    print(f"remote blobs: {len(remote)}")
    print("dist tracked?", any(p.startswith("packages/contracts/dist/") for p in remote))
    print("qa-phase5 tracked?", any(p.startswith("qa-phase5/") for p in remote))
    skip_dirs = {"node_modules", ".turbo", ".expo", ".git", "qa-phase5/scratch"}
    changed, new = [], []
    for dirpath, dirnames, filenames in os.walk(ROOT):
        rel_dir = os.path.relpath(dirpath, ROOT)
        dirnames[:] = [d for d in dirnames if d not in skip_dirs and os.path.join(rel_dir, d) != "qa-phase5/scratch"]
        if rel_dir.startswith("qa-phase5/scratch"):
            continue
        for fn in filenames:
            p = os.path.normpath(os.path.join(rel_dir, fn)) if rel_dir != "." else fn
            if p.startswith("qa-phase5/scratch"):
                continue
            full = os.path.join(ROOT, p)
            with open(full, "rb") as fh:
                sha = blob_sha(fh.read())
            if p in remote:
                if remote[p] != sha:
                    changed.append(p)
            else:
                # new file: only consider repo-plausible locations
                if p.startswith(("apps/", "packages/", "docs/")) or p in ("CHANGELOG.md", "TODO.md", "README.md") or p.startswith("qa-phase5/"):
                    if not p.startswith("packages/") or "/dist/" not in p:
                        new.append(p)
    deleted = [p for p in remote if not os.path.exists(os.path.join(ROOT, p))]
    print(f"changed: {len(changed)}, new: {len(new)}, deleted: {len(deleted)}")
    for p in sorted(changed):
        print("  M", p)
    for p in sorted(new):
        print("  A", p)
    for p in sorted(deleted):
        print("  D", p)
    out = {"changed": sorted(changed), "new": sorted(new), "deleted": sorted(deleted)}
    with open(f"{ROOT}/qa-phase5/phase5-changed.json", "w") as fh:
        json.dump(out, fh, indent=2)
    print("wrote qa-phase5/phase5-changed.json")

if __name__ == "__main__":
    main()
