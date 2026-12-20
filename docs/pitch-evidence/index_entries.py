#!/usr/bin/env python3
"""Index the assurance results log: list the entries that record a run by the
session (an explicit "Run by: session" line) and check each commit SHA they
name against the local git object store.

Usage (from the repository root, after `git fetch origin`):
    python3 docs/pitch-evidence/index_entries.py

Prints one line per entry: line numbers, heading, and SHA=Y/N.
Y means the object exists in this clone. N means it does not; it may still
exist on GitHub. See docs/PITCH_EVIDENCE.md for what each status means.
"""
import os
import re
import subprocess

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
LOG = os.path.join(REPO, "docs", "ASSURANCE_RESULTS.md")


def commit_exists(sha):
    r = subprocess.run(
        ["git", "-C", REPO, "cat-file", "-e", sha + "^{commit}"],
        capture_output=True,
    )
    return r.returncode == 0


def main():
    with open(LOG, encoding="utf-8") as f:
        lines = f.read().split("\n")
    entries = []
    for i, line in enumerate(lines):
        if line.startswith("### "):
            entries.append({"line": i + 1, "heading": line[4:].strip(), "body": []})
        elif entries:
            entries[-1]["body"].append((i + 1, line))

    rows = 0
    for e in entries:
        if "YYYY" in e["heading"] or e["heading"].startswith("Entry template"):
            continue
        runby = [n for n, t in e["body"] if "Run by:" in t and "session" in t]
        if not runby:
            continue
        ct = next(((n, t) for n, t in e["body"] if "Commit tested" in t), None)
        shas = re.findall(r"`([0-9a-f]{7,40})`", ct[1]) if ct else []
        seen, status = set(), []
        for s in shas:
            if s in seen:
                continue
            seen.add(s)
            status.append(f"{s}={'Y' if commit_exists(s) else 'N'}")
        rows += 1
        print(
            f"L{e['line']} | {e['heading']} | run-by L{runby[0]} | "
            f"commit L{ct[0] if ct else '-'} | " + (", ".join(status) or "no SHA named")
        )
    print(f"entries with a session run-by line: {rows}")


if __name__ == "__main__":
    main()
