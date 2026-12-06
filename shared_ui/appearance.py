"""Small, process-safe appearance store. Reading an absent store is read-only."""
from __future__ import annotations

from core.platform_io import lock_file
import json
import math
import os
from pathlib import Path
import tempfile


SETTINGS_PATH = Path(os.environ.get('ATLAS_DATA_DIR') or Path(__file__).resolve().parent.parent / 'data') / 'appearance.json'
DEFAULTS = {
    'version': 1,
    'revision': 0,
    'ui_scale': 1.0,
    'reading_scale': 1.0,
    'reading_font': 'app',
    'density': 'standard',
}
MUTABLE_FIELDS = frozenset(('ui_scale', 'reading_scale', 'reading_font', 'density'))
ASSET_MIME = {
    'appearance.js': 'text/javascript; charset=utf-8',
    'appearance.css': 'text/css; charset=utf-8',
    'search.js': 'text/javascript; charset=utf-8',
    'tag-input.js': 'text/javascript; charset=utf-8',
    'tag-input.css': 'text/css; charset=utf-8',
}


class SettingsError(ValueError):
    """A settings file or field patch does not satisfy the version 1 schema."""


def _validate(values, *, patch=False):
    if not isinstance(values, dict):
        raise SettingsError('显示设置必须是对象。')
    allowed = MUTABLE_FIELDS if patch else DEFAULTS.keys()
    if values.keys() - allowed:
        raise SettingsError('含不支持的显示设置字段。')
    if not patch:
        version = values.get('version', 1)
        revision = values.get('revision', 0)
        if type(version) is not int or version != 1:
            raise SettingsError('显示设置版本不受支持。')
        if type(revision) is not int or revision < 0:
            raise SettingsError('显示设置修订号无效。')
    result = {}
    for key, value in values.items():
        if key in ('ui_scale', 'reading_scale'):
            maximum = 1.25 if key == 'ui_scale' else 1.3
            if type(value) not in (int, float) or not .9 <= value <= maximum or not math.isfinite(value):
                raise SettingsError('字号范围无效。')
            value = float(value)
        elif key == 'reading_font' and (type(value) is not str or value not in ('app', 'system', 'serif')):
            raise SettingsError('正文字体无效。')
        elif key == 'density' and (type(value) is not str or value not in ('standard', 'compact')):
            raise SettingsError('界面密度无效。')
        result[key] = value
    return result


def read_settings(path=None):
    """Return a fresh complete settings dict, without creating any directories."""
    target = Path(path) if path is not None else SETTINGS_PATH
    try:
        raw = target.read_text(encoding='utf-8')
    except FileNotFoundError:
        return dict(DEFAULTS)
    except UnicodeError as error:
        raise SettingsError('显示设置文件无法读取。') from error
    try:
        stored = json.loads(raw)
    except (ValueError, UnicodeError) as error:
        raise SettingsError('显示设置文件无法读取。') from error
    return {**DEFAULTS, **_validate(stored)}


def _atomic_write(target, raw):
    descriptor, name = tempfile.mkstemp(prefix='.' + target.name + '-', dir=target.parent)
    try:
        with os.fdopen(descriptor, 'wb') as stream:
            stream.write(raw)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(name, target)
    finally:
        try:
            os.unlink(name)
        except FileNotFoundError:
            pass


def update_settings(patch, path=None):
    """Apply only supplied fields to the latest revision under appearance.json.lock.

    The native settings writer must use the Atlas sidecar lock on this same sidecar,
    re-read under the lock, and atomically replace the JSON file as well.
    """
    changes = _validate(patch, patch=True)
    target = Path(path) if path is not None else SETTINGS_PATH
    if not changes:
        return read_settings(target)
    target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    lock_path = target.with_name(target.name + '.lock')
    descriptor = os.open(lock_path, os.O_CREAT | os.O_RDWR, 0o600)
    with os.fdopen(descriptor, 'a+b') as lock:
        lock_file(lock)
        latest = read_settings(target)
        if all(latest[key] == value for key, value in changes.items()):
            return latest
        updated = {**latest, **changes, 'revision': latest['revision'] + 1}
        raw = (json.dumps(updated, ensure_ascii=False, indent=2, allow_nan=False) + '\n').encode('utf-8')
        if target.exists():
            _atomic_write(target.with_name(target.name + '.bak'), target.read_bytes())
        _atomic_write(target, raw)
        return updated


def asset(name):
    """Return an allowlisted asset's bytes; never accept paths or arbitrary files."""
    if type(name) is not str or name not in ASSET_MIME:
        raise FileNotFoundError('Unknown shared UI asset')
    return (Path(__file__).resolve().parent / name).read_bytes()
