#!/usr/bin/env python3
"""Fail a release containing runtime files, private paths, secrets or broken docs."""
from pathlib import Path
import json
import re
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]
FORBIDDEN_DIRS={'data','.runtime','.venv','venv','__pycache__','node_modules','.pytest_cache','build','dist'}
TEXT={'.py','.js','.mjs','.css','.html','.json','.md','.txt','.yml','.yaml','.sh','.ps1','.toml','.svg'}
# Placeholders in docs may use /path/to or example.invalid; real home paths never belong here.
PATTERNS=[re.compile(r'/(?:Users|home)/[^/\s"\x27]+/'),re.compile(r'[A-Za-z]:\\Users\\[^\\\s"\x27]+\\'),re.compile(r'gh[pousr]_[A-Za-z0-9]{30,}'),re.compile(r'github_pat_[A-Za-z0-9_]{30,}'),re.compile(r'sk-(?:proj-)?[A-Za-z0-9_-]{30,}'),re.compile(r'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----')]

def files():
    tracked=subprocess.run(['git','-C',str(ROOT),'ls-files','--cached','--others','--exclude-standard','-z'],capture_output=True)
    if tracked.returncode==0 and tracked.stdout:
        return [ROOT/name for name in tracked.stdout.decode().split('\0') if name]
    return [p for p in ROOT.rglob('*') if p.is_file() and '.git' not in p.parts and not any(part in FORBIDDEN_DIRS for part in p.relative_to(ROOT).parts)]

def main():
    errors=[];paths=files()
    for path in paths:
        rel=path.relative_to(ROOT)
        if path.is_symlink():errors.append(f'{rel}: symbolic links are not release files');continue
        if any(part in FORBIDDEN_DIRS for part in rel.parts) or path.name in {'config.json','.env'} or path.suffix.lower() in {'.key','.pem','.p12','.pfx','.db','.sqlite','.sqlite3','.log'}:
            errors.append(f'{rel}: runtime/private file');continue
        if not path.is_file():errors.append(f'{rel}: missing tracked file');continue
        if path.suffix in TEXT or path.name in {'LICENSE','VERSION','.gitignore'}:
            text=path.read_text(encoding='utf-8')
            if any(pattern.search(text) for pattern in PATTERNS):errors.append(f'{rel}: private path or credential pattern')
            if path.suffix=='.json':
                try:json.loads(text)
                except ValueError:errors.append(f'{rel}: invalid JSON')
            if path.suffix=='.md':
                for target in re.findall(r'!?\[[^\]]*\]\(([^)]+)\)',text):
                    if '://' in target or target.startswith('#') or target.startswith('mailto:'):continue
                    target=target.split('#',1)[0]
                    if target and not (path.parent/target).is_file():errors.append(f'{rel}: broken local link {target}')
    for required in ['README.md','README.zh-CN.md','LICENSE','THIRD_PARTY_NOTICES.md','VERSION','config.example.json','shared_ui/pinyin-data-LICENSE.txt']:
        if not (ROOT/required).is_file():errors.append('Missing required file '+required)
    version=(ROOT/'VERSION').read_text(encoding='utf-8').strip()
    if not re.fullmatch(r'(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)',version):
        errors.append('VERSION must use MAJOR.MINOR.PATCH without a v prefix')
    if errors:
        print('\n'.join(errors),file=sys.stderr);return 1
    print(f'Release checks passed: {len(paths)} files; no detected private paths or credentials; local document links valid.')
    return 0

if __name__=='__main__':raise SystemExit(main())
