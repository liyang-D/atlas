"""Small explicit configuration; no external applications are auto-discovered."""
from pathlib import Path
import json
import os
from zoneinfo import ZoneInfo


def load_config(root, config_path=None):
    path = Path(config_path).expanduser() if config_path else Path(root) / 'config.json'
    result = json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
    if not isinstance(result, dict) or not isinstance(result.get('sources', []), list):
        raise ValueError('Configuration must be an object with an optional sources list.')
    name = result.get('timezone', os.environ.get('ATLAS_TIMEZONE', 'UTC'))
    if not isinstance(name, str):
        raise ValueError('timezone must be an IANA timezone name.')
    try:
        ZoneInfo(name)
    except (KeyError, ValueError) as exc:
        raise ValueError('Unknown timezone: ' + name) from exc
    return {'timezone': name, 'sources': [], **result}
