"""Small UI preferences, kept separately from records and reflections."""
from __future__ import annotations

from .platform_io import lock_file, fsync_directory
import json
import os
from pathlib import Path
import tempfile

from .store import Store, ValidationError, decode_json


DEFAULT_WIDTH = 305
MIN_WIDTH = 220
MAX_WIDTH = 440
DEFAULT_PREFERENCES = {"sidebarWidth": DEFAULT_WIDTH, "collectionColumnWidth": 260, "language": "zh"}
WIDTH_RANGES = {"sidebarWidth": (MIN_WIDTH, MAX_WIDTH), "collectionColumnWidth": (220, 520)}
PREFERENCE_FIELDS = set(WIDTH_RANGES) | {"notesView", "language"}


def validate_preferences(value):
    if not isinstance(value, dict) or not value or not set(value) <= PREFERENCE_FIELDS:
        raise ValidationError("界面设置仅接受 sidebarWidth、collectionColumnWidth、notesView、language，至少提供一项。")
    result = {}
    for field, width in value.items():
        if field == "language":
            if not isinstance(width, str) or width not in ("zh", "en"):
                raise ValidationError("language 应为 zh 或 en。")
            result[field] = width
            continue
        if field == "notesView":
            if not isinstance(width, str) or width not in ("grid", "list"):
                raise ValidationError("notesView 应为 grid 或 list。")
            result[field] = width
            continue
        minimum, maximum = WIDTH_RANGES[field]
        if type(width) is not int or not minimum <= width <= maximum:
            raise ValidationError(f"{field} 应为 {minimum} 至 {maximum} 的整数。")
        result[field] = width
    return result


class Preferences:
    """Reading never creates files; invalid files are never silently replaced."""

    def __init__(self, root, data_dir=None):
        self.root = Path(root).expanduser().resolve()
        self.data_dir = Path(data_dir if data_dir is not None else os.environ.get("ATLAS_DATA_DIR") or self.root / "data").expanduser().resolve()
        self.path = self.data_dir / "ui-preferences.json"

    def get(self):
        if not self.path.exists():
            return dict(DEFAULT_PREFERENCES)
        value = validate_preferences(decode_json(self.path.read_bytes()))
        if "sidebarWidth" not in value:
            raise ValidationError("已保存的界面设置缺少 sidebarWidth。")
        return {**DEFAULT_PREFERENCES, **value}

    def save(self, value):
        value = validate_preferences(value)
        self.data_dir.mkdir(parents=True, exist_ok=True)
        with (self.data_dir / ".ui-preferences.lock").open("a+b") as handle:
            lock_file(handle)
            current = self.get()  # Refuse to overwrite an invalid existing file.
            current.update(value)
            value = current
            raw = (json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode("utf-8")
            descriptor, temporary = tempfile.mkstemp(prefix=".ui-preferences-", suffix=".tmp", dir=self.data_dir)
            try:
                with os.fdopen(descriptor, "wb") as output:
                    output.write(raw)
                    output.flush()
                    os.fsync(output.fileno())
                os.replace(temporary, self.path)
                Store._fsync_directory(self.data_dir)
            finally:
                if os.path.exists(temporary):
                    os.unlink(temporary)
        return value
