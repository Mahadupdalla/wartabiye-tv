#!/usr/bin/env python3
"""Refuse git merge-conflict markers in the site's files (31 Dec 2026: the 13:18 and 14:18 news runs hit a clash on
`git pull --rebase` and pushed data/news.json, data/lite/, data/story/ and some articles with "<<<<<<< HEAD" lines in
them; GitHub Pages served the broken files until a clean re-push).

    python3 tools/conflict_markers.py staged          files in the index that differ from HEAD (before a commit)
    python3 tools/conflict_markers.py unpushed [REF]  files changed between REF (default origin/main) and HEAD
    python3 tools/conflict_markers.py range A B       files changed between commits A and B (the workflow)
    python3 tools/conflict_markers.py files F...      the files given
    python3 tools/conflict_markers.py test

Prints each file with a marker and exits 1; prints nothing and exits 0 when all are clean. A file counts only when it
has BOTH a "<<<<<<< " and a ">>>>>>> " line (a lone "=======" line is ordinary Markdown)."""
import os
import subprocess
import sys

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEXT = ('.json', '.html', '.xml', '.js', '.mjs', '.css', '.md', '.txt', '.py', '.sh', '.yml', '.yaml', '.webmanifest', '.svg')


def has_markers(text):
    lines = text.splitlines()
    return any(l.startswith('<<<<<<< ') or l == '<<<<<<<' for l in lines) and any(l.startswith('>>>>>>> ') or l == '>>>>>>>' for l in lines)


def bad(paths):
    out = []
    for p in paths:
        if not p.endswith(TEXT) and os.path.basename(p) not in ('rss', 'sw.js'):
            continue
        f = os.path.join(root, p)
        try:
            with open(f, encoding='utf-8', errors='replace') as fh:
                if has_markers(fh.read()):
                    out.append(p)
        except (OSError, IsADirectoryError):
            pass   # deleted in this change
    return out


def git_names(*args):
    r = subprocess.run(['git', '-C', root, 'diff', '--name-only', '--no-renames', *args], capture_output=True, text=True)
    if r.returncode:
        sys.exit(f'git diff failed: {r.stderr.strip()}')
    return [l for l in r.stdout.splitlines() if l]


def test():
    assert has_markers('{\n<<<<<<< HEAD\n "a": 1,\n=======\n "a": 2,\n>>>>>>> 4663f3c (Wararka)\n}')
    assert has_markers('<<<<<<<\nx\n>>>>>>>')
    assert not has_markers('Title\n=======\ntext')
    assert not has_markers('{"t": "a <<<<<<< b >>>>>>> c"}')
    assert not has_markers('<<<<<<< only one side')
    print('conflict_markers test OK')


def main(a):
    cmd = a[0] if a else 'staged'
    if cmd == 'test':
        return test()
    if cmd == 'staged':
        paths = git_names('--cached', '--diff-filter=AMR')
    elif cmd == 'unpushed':
        paths = git_names('--diff-filter=AMR', (a[1] if len(a) > 1 else 'origin/main') + '..HEAD')
    elif cmd == 'range':
        paths = git_names('--diff-filter=AMR', a[1], a[2])
    elif cmd == 'files':
        paths = a[1:]
    else:
        sys.exit(__doc__)
    found = bad(paths)
    for p in found:
        print(p)
    sys.exit(1 if found else 0)


if __name__ == '__main__':
    main(sys.argv[1:])
