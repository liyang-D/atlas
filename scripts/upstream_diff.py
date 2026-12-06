#!/usr/bin/env python3
"""Inventory reviewed source changes without copying records or local configuration."""
from __future__ import annotations
from pathlib import Path
import argparse
import hashlib
import json

ROOT=Path(__file__).resolve().parents[1]
EXTENSIONS={'.py','.js','.mjs','.css','.html'}
SHARED={'__init__.py','appearance.py','appearance.js','appearance.css','tag-input.js','tag-input.css','search.py','search.js','pinyin-data.json','pinyin-data-LICENSE.txt'}

def inventory(source, shared=None):
    result={}
    for name in ('app.py','cli.py'):
        path=source/name
        if path.is_file() and not path.is_symlink():result['atlas/'+name]=hashlib.sha256(path.read_bytes()).hexdigest()
    for folder in ('core','static','templates','tests'):
        base=source/folder
        if not base.is_dir() or base.is_symlink():continue
        for path in sorted(base.rglob('*')):
            if path.is_file() and not path.is_symlink() and path.suffix in EXTENSIONS and '__pycache__' not in path.parts:
                result['atlas/'+path.relative_to(source).as_posix()]=hashlib.sha256(path.read_bytes()).hexdigest()
    if shared:
        for name in sorted(SHARED):
            path=shared/name
            if path.is_file() and not path.is_symlink():result['shared/'+name]=hashlib.sha256(path.read_bytes()).hexdigest()
    return result

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-root',type=Path,required=True,help='Development edition source root; never a data directory')
    parser.add_argument('--shared-root',type=Path,help='Optional explicit shared-component source directory')
    parser.add_argument('--baseline',type=Path,default=ROOT/'docs/upstream-baseline.json')
    parser.add_argument('--record',action='store_true',help='Record hashes after deliberate review; does not copy or merge anything')
    args=parser.parse_args();source=args.source_root.expanduser().resolve();shared=args.shared_root.expanduser().resolve() if args.shared_root else None
    if not (source/'app.py').is_file() or not (source/'core').is_dir():parser.error('source-root must contain Atlas source code')
    current=inventory(source,shared)
    old=json.loads(args.baseline.read_text(encoding='utf-8'))['files'] if args.baseline.exists() else {}
    changes=[{'path':name,'change':'added' if name not in old else 'removed' if name not in current else 'modified'} for name in sorted(set(old)|set(current)) if old.get(name)!=current.get(name)]
    if args.record:
        value={'schema':'atlas-reviewed-upstream/v1','reviewedForVersion':(ROOT/'VERSION').read_text(encoding='utf-8').strip(),'files':current}
        args.baseline.parent.mkdir(parents=True,exist_ok=True)
        args.baseline.write_text(json.dumps(value,sort_keys=True,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({'changes':changes,'recorded':args.record,'sourceFiles':len(current),'copiedFiles':0},ensure_ascii=False,indent=2))

if __name__=='__main__':main()
