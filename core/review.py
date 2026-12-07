"""Read-only period summaries and independently saved manual reflections."""
from __future__ import annotations

from calendar import monthrange
from copy import deepcopy
from datetime import date, datetime, timedelta, timezone
from .platform_io import lock_file, fsync_directory
import json
import math
import os
from pathlib import Path
import re
import tempfile
import uuid
from zoneinfo import ZoneInfo

from .store import Conflict, Store, ValidationError, date_value, decode_json, digest, now
from .views import journal_view
from .taxonomy import item_domains
from .settings import load_config


PERIODS = {"day", "week", "month"}
MAX_TEXT_LENGTH = 100_000


def period_bounds(period="week", anchor=None, timezone_name="UTC"):
    """Return inclusive calendar bounds, with Monday as the first weekday."""
    if not isinstance(period, str) or period not in PERIODS:
        raise ValidationError("period 应为 day、week 或 month。")
    if anchor is None:
        anchor = datetime.now(ZoneInfo(timezone_name)).date().isoformat()
    date_value(anchor, "anchor")
    selected = date.fromisoformat(anchor)
    try:
        if period == "day":
            start = end = selected
            title = selected.isoformat()
        elif period == "week":
            start = selected - timedelta(days=selected.weekday())
            end = start + timedelta(days=6)
            title = start.isoformat() + " 至 " + end.isoformat()
        else:
            start = selected.replace(day=1)
            end = selected.replace(day=monthrange(selected.year, selected.month)[1])
            title = f"{selected.year}年{selected.month}月"
    except OverflowError as exc:
        raise ValidationError("所选周期超出支持的日期范围。") from exc
    return {"period": period, "anchor": anchor, "start": start.isoformat(),
            "end": end.isoformat(), "title": title}


def _label_date(value):
    """Accept actual date labels, never timestamps or dates inferred from files."""
    if type(value) is date:
        return value.isoformat()
    try:
        return date_value(value, "date")
    except ValidationError:
        return None


def _minutes(item):
    if item.get("readonly"):
        value = item.get("duration_ms")
        divisor = 60_000
    else:
        value = item.get("durationMinutes")
        divisor = 1
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    if value < 0 or not math.isfinite(value):
        return None
    return value / divisor


def review_summary(store, sources, period="week", anchor=None):
    """Summarise original journal rows and explicit collection/source dates."""
    bounds = period_bounds(period, anchor, sources.config.get("timezone", "UTC"))
    start, end = bounds["start"], bounds["end"]
    scan = sources.scan()
    # journal_view remains the sole manual/external journal projection. Reusing
    # the scan also keeps the related notes and warnings from the same read.
    journal = journal_view(store, sources, scan=scan)
    warnings = list(journal.get("warnings", []))
    activities = []
    for item in journal["items"]:
        label = _label_date(item.get("date"))
        if label is None:
            warnings.append("日记日期无效，未纳入回顾：" + str(item.get("id", "")))
        elif start <= label <= end:
            activities.append(item)

    first, last = date.fromisoformat(start), date.fromisoformat(end)
    days = [{"date": (first + timedelta(days=offset)).isoformat(), "count": 0,
             "minutes": 0, "knownDurationCount": 0, "domains": []}
            for offset in range((last - first).days + 1)]
    day_map = {item["date"]: item for item in days}
    domains = {}
    known_count, minutes = 0, 0
    for item in activities:
        selected = item_domains(item)
        day = day_map[_label_date(item["date"])]
        day["count"] += 1
        duration = _minutes(item)
        if duration is not None:
            known_count += 1
            minutes += duration
            day["minutes"] += duration
            day["knownDurationCount"] += 1
        day_domains = {bucket["domain"]: bucket for bucket in day["domains"]}
        for domain in selected:
            daily = day_domains.setdefault(domain, {"domain": domain, "count": 0, "minutes": 0, "knownDurationCount": 0})
            daily["count"] += 1
            if duration is not None:
                daily["minutes"] += duration
                daily["knownDurationCount"] += 1
            day["domains"] = list(day_domains.values())
            bucket = domains.setdefault(domain, {"domain": domain, "count": 0,
                                                 "minutes": 0, "knownDurationCount": 0})
            bucket["count"] += 1
            if duration is not None:
                bucket["minutes"] += duration
                bucket["knownDurationCount"] += 1

    for day in days:
        day["domains"].sort(key=lambda bucket: (-bucket["minutes"], -bucket["count"], bucket["domain"]))
    collection = store.list("collection")["items"]
    completed = [item for item in collection if item["status"] == "completed"
                 and (label := _label_date(item.get("completed_at"))) is not None
                 and start <= label <= end]
    active_collection_ids = {item["collectionId"] for item in activities if item.get("collectionId")}
    ongoing = [item for item in collection if item["status"] == "in_progress"
               and item["id"] in active_collection_ids]
    related = []
    for record in scan["records"]:
        details = record.get("details", {})
        kind = details.get("type", record.get("type"))
        label = _label_date(record.get("dates", {}).get("recorded_on"))
        if kind == "reflection" and label is not None and start <= label <= end:
            related.append(record)
    return {**bounds, "domainTimeAllocation": "overlap",
            "stats": {"activityCount": len(activities), "recordedMinutes": minutes,
                      "knownDurationCount": known_count,
                      "unknownDurationCount": len(activities) - known_count,
                      "activeDays": sum(day["count"] > 0 for day in days),
                      "domainCount": len(domains)},
            "domains": sorted(domains.values(), key=lambda item: (-item["minutes"], -item["count"], item["domain"])),
            "days": days, "activities": activities, "completed": completed,
            "ongoing": ongoing, "relatedSources": related, "warnings": warnings}


def _validate_review(item, key):
    fields = {"period", "start", "end", "text", "updated_at"}
    if not isinstance(item, dict) or set(item) != fields:
        raise ValidationError("回顾条目字段无效，文件未被更改。")
    bounds = period_bounds(item["period"], item["start"])
    if item["start"] != bounds["start"] or item["end"] != bounds["end"] or key != item["period"] + ":" + item["start"]:
        raise ValidationError("回顾条目周期无效，文件未被更改。")
    _review_text(item["text"])
    stamp = item["updated_at"]
    try:
        if not isinstance(stamp, str):
            raise ValueError()
        parsed = datetime.fromisoformat(stamp.replace("Z", "+00:00"))
        if parsed.tzinfo is None or parsed.utcoffset().total_seconds() != 0:
            raise ValueError()
    except ValueError as exc:
        raise ValidationError("回顾 updated_at 应为 UTC 时间。") from exc


def _review_text(value):
    if not isinstance(value, str):
        raise ValidationError("回顾 text 应为文字。")
    if len(value) > MAX_TEXT_LENGTH:
        raise ValidationError("回顾 text 不能超过 100000 个字符。")
    return value


class ReviewStore:
    """A separate, revision-checked file; reads never create files or folders."""

    def __init__(self, root, data_dir=None, config_path=None):
        self.root = Path(root).expanduser().resolve()
        self.data_dir = Path(data_dir if data_dir is not None else os.environ.get("ATLAS_DATA_DIR") or self.root / "data").expanduser().resolve()
        self.path = self.data_dir / "reviews.json"
        self.config_path = config_path

    def _read(self):
        if not self.path.exists():
            return {"schema": "atlas-reviews/v1", "reviews": {}}, digest(b""), None
        raw = self.path.read_bytes()
        document = decode_json(raw)
        if (not isinstance(document, dict) or set(document) != {"schema", "reviews"}
                or document.get("schema") != "atlas-reviews/v1"
                or not isinstance(document["reviews"], dict)):
            raise ValidationError("回顾数据 schema 无效，文件未被更改。")
        for key, item in document["reviews"].items():
            _validate_review(item, key)
        return document, digest(raw), raw

    def get(self, period="week", anchor=None):
        bounds = period_bounds(period, anchor, load_config(self.root, self.config_path)["timezone"])
        document, revision, _ = self._read()
        key = bounds["period"] + ":" + bounds["start"]
        return {"item": deepcopy(document["reviews"].get(key)), "revision": revision}

    def save(self, period, anchor, text, revision):
        bounds = period_bounds(period, anchor, load_config(self.root, self.config_path)["timezone"])
        _review_text(text)
        if not isinstance(revision, str) or not re.fullmatch(r"[0-9a-f]{64}", revision):
            raise ValidationError("写入需要有效的 revision，请先读取回顾。")
        self.data_dir.mkdir(parents=True, exist_ok=True)
        with (self.data_dir / ".reviews.lock").open("a+b") as handle:
            lock_file(handle)
            document, current, old = self._read()
            if revision != current:
                raise Conflict("回顾已被其他操作更改，请重新读取并对照。")
            item = {"period": bounds["period"], "start": bounds["start"],
                    "end": bounds["end"], "text": text, "updated_at": now()}
            document["reviews"][bounds["period"] + ":" + bounds["start"]] = item
            raw = (json.dumps(document, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode("utf-8")
            if old is not None:
                backup_root = self.data_dir / "backups" / "reviews"
                backup_root.mkdir(parents=True, exist_ok=True)
                backup = backup_root / (datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S.%fZ") + "-" + uuid.uuid4().hex + ".json")
                with backup.open("xb") as output:
                    output.write(old)
                    output.flush()
                    os.fsync(output.fileno())
                Store._fsync_directory(backup_root)
            descriptor, temporary = tempfile.mkstemp(prefix=".reviews-", suffix=".tmp", dir=self.data_dir)
            try:
                with os.fdopen(descriptor, "wb") as output:
                    output.write(raw)
                    output.flush()
                    os.fsync(output.fileno())
                if old is None:
                    if self.path.exists():
                        raise Conflict("保存前回顾文件已出现，请重新读取。")
                elif not self.path.exists() or digest(self.path.read_bytes()) != current:
                    raise Conflict("保存前回顾文件已变化，请重新读取。")
                os.replace(temporary, self.path)
                Store._fsync_directory(self.data_dir)
            finally:
                if os.path.exists(temporary):
                    os.unlink(temporary)
        return {"item": deepcopy(item), "revision": digest(raw)}
