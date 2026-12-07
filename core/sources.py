"""Read-only adapters: source data never becomes Atlas's writable collection."""
from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import re
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

import yaml

from .search import matches as search_matches
from .store import selected_tags, selected_values
from .taxonomy import input_taxonomy, selected_domains, item_domains


class UniqueLoader(yaml.SafeLoader):
    pass


def unique_mapping(loader, node, deep=False):
    mapping = {}
    for key_node, value_node in node.value:
        key = loader.construct_object(key_node, deep=deep)
        if not isinstance(key, str) or key in mapping:
            raise ValueError('元信息字段必须是唯一的文字。')
        mapping[key] = loader.construct_object(value_node, deep=deep)
    return mapping


UniqueLoader.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, unique_mapping)


from .settings import load_config


def strings(values):
    if not isinstance(values, list) or any(not isinstance(value, str) for value in values):
        raise ValueError('tags 应为文字列表。')
    return list(dict.fromkeys(value.strip() for value in values if value.strip()))


def _source_domains(source, values=None):
    """Explicit record metadata overrides configured domains; sources stay read-only."""
    values = values or {}
    if 'domains' in values or 'domain' in values:
        supplied = {key: values[key] for key in ('domains', 'domain') if key in values}
    elif 'domains' in source or 'domain' in source:
        supplied = {key: source[key] for key in ('domains', 'domain') if key in source}
    else:
        supplied = {'domains': ['general']}
    return input_taxonomy(supplied)['domains']


class Sources:
    def __init__(self, root, config_path=None):
        self.root = Path(root)
        self.config_path = config_path

    @property
    def config(self):
        return load_config(self.root, self.config_path)

    def _files(self, source):
        root = Path(source['root']).expanduser().resolve()
        pattern = source.get('glob', '*.md' if source.get('format') == 'markdown' else '*.json')
        if not isinstance(pattern, str) or Path(pattern).is_absolute() or '..' in Path(pattern).parts:
            raise ValueError('glob 必须限制在来源目录内。')
        for candidate in sorted(root.glob(pattern)):
            path = candidate.resolve()
            if not path.is_relative_to(root) or not path.is_file():
                continue
            relative = candidate.relative_to(root)
            if any(part.startswith('.') or part.casefold() == 'archive' for part in relative.parts):
                continue
            yield path

    def scan(self, query=None):
        query = query or {}
        tags = selected_tags(query.get('tag', ''))
        domains = selected_domains(query.get('domain', ''))
        records, warnings, summaries = [], [], []
        identifiers = set()
        for source in self.config.get('sources', []):
            if not isinstance(source, dict):
                warnings.append('存在格式无效的来源配置。')
                continue
            identifier = source.get('id')
            summary = {'id': identifier, 'domains': _source_domains(source),
                       'enabled': bool(source.get('enabled')), 'available': False}
            summaries.append(summary)
            if not summary['enabled']:
                continue
            if not isinstance(identifier, str) or not identifier or identifier in identifiers:
                warnings.append('来源名称为空或重复。')
                continue
            identifiers.add(identifier)
            source_root = source.get('root')
            if not isinstance(source_root, str) or not Path(source_root).expanduser().is_dir():
                if not source.get('optional'):
                    warnings.append(identifier + '：来源目录暂不可用。')
                continue
            summary['available'] = True
            seen, duplicates, source_records = set(), set(), []
            try:
                for path in self._files(source):
                    try:
                        if path.stat().st_size > 5_000_000:
                            raise ValueError('文件超过 5 MB。')
                        if source.get('adapter') == 'activity_export':
                            entries = self._activity_records(source, path)
                        elif source.get('format') == 'markdown':
                            record = self._markdown(source, path)
                            entries = [record] if record else []
                        elif source.get('format') == 'json_export':
                            entries = self._json(source, path)
                        else:
                            raise ValueError('不支持的来源格式。')
                        for entry in entries:
                            ref = entry['sourceRef']
                            if ref in seen:
                                duplicates.add(ref)
                                warnings.append(identifier + '：重复条目 ID ' + entry['id'])
                            seen.add(ref)
                            source_records.append(entry)
                    except (OSError, ValueError, TypeError, yaml.YAMLError) as exc:
                        warnings.append(identifier + '/' + path.name + '：' + str(exc))
                records.extend(item for item in source_records if item['sourceRef'] not in duplicates)
            except (ValueError, OSError) as exc:
                warnings.append(identifier + '：' + str(exc))
        if tags:
            records = [item for item in records if all(tag in item['tags'] for tag in tags)]
        if query.get('q'):
            records = [item for item in records if search_matches(json.dumps(item, ensure_ascii=False, default=str), query['q'])]
        if domains:
            records = [item for item in records if set(domains).intersection(item_domains(item))]
        return {'records': records, 'warnings': warnings, 'sources': summaries}

    def _markdown(self, source, path):
        text = path.read_text('utf-8')
        header = re.match(r'\A---\r?\n(.*?)\r?\n---\r?\n', text, re.S)
        if not header:
            # Loose legacy documents are outside the structured-source contract.
            return None
        metadata = yaml.load(header.group(1), Loader=UniqueLoader)
        if not isinstance(metadata, dict):
            raise ValueError('元信息应为字段列表。')
        if metadata.get('type') in ('guide', 'collection'):
            return None
        if metadata.get('schema') != source.get('schema_version', 'atlas-resource/v1'):
            return None
        identifier, title = metadata.get('id'), metadata.get('title')
        if not isinstance(identifier, str) or not identifier or not isinstance(title, str) or not title:
            raise ValueError('缺少稳定 id 或标题。')
        body = text[header.end():]
        dates = {key: value for key, value in metadata.items()
                 if key.endswith('_on') or key.endswith('_at') or key == 'file_date'}
        plain = re.sub(r'[#>*_`\[\]]', '', body).strip()
        plain = re.sub(r'\s+', ' ', plain)
        return {'id': identifier, 'sourceId': source['id'], 'domains': _source_domains(source, metadata),
                'title': title, 'dates': dates, 'tags': strings(metadata.get('tags', [])),
                'summary': plain[:320], 'links': [{'label': '原始笔记', 'uri': str(path), 'relation': 'note'}],
                'sourceRef': source['id'] + ':' + identifier,
                'details': {key: value for key, value in metadata.items()
                            if key not in ('id', 'title', 'tags', 'schema')}}

    def _json(self, source, path):
        data = json.loads(path.read_text('utf-8'))
        if not isinstance(data, dict) or data.get('schema') != source.get('schema_version', 'atlas-source/v1') or not isinstance(data.get('records'), list):
            raise ValueError('JSON 导出应包含匹配的 schema 和 records 列表。')
        result = []
        for item in data['records']:
            if not isinstance(item, dict) or not isinstance(item.get('id'), str) or not isinstance(item.get('title'), str):
                raise ValueError('导出条目缺少 id 或标题。')
            result.append({**{key: value for key, value in item.items() if key != 'domain'}, 'sourceId': source['id'], 'domains': _source_domains(source, item),
                           'sourceRef': source['id'] + ':' + item['id'], 'dates': item.get('dates', {}),
                           'tags': strings(item.get('tags', [])), 'summary': item.get('summary', ''),
                           'links': item.get('links', []), 'details': item.get('details', {})})
        return result

    def _activity_records(self, source, path):
        """Project explicitly configured activity exports into read-only journals."""
        from .store import date_value, links_value
        import math
        data = json.loads(path.read_text(encoding='utf-8'))
        if not isinstance(data, dict) or data.get('schema') != 'atlas-activity-export/v1' or not isinstance(data.get('activities'), list):
            raise ValueError('Activity export needs schema atlas-activity-export/v1 and activities.')
        if len(data['activities']) > 10_000:
            raise ValueError('An activity export can contain at most 10,000 activities.')
        result = []
        threshold = source.get('minimum_minutes', 0)
        if isinstance(threshold, bool) or not isinstance(threshold, (int, float)) or threshold < 0 or not math.isfinite(threshold):
            raise ValueError('minimum_minutes must be a non-negative number.')
        for activity in data['activities']:
            if not isinstance(activity, dict):
                raise ValueError('Each activity must be an object.')
            identifier, title = activity.get('id'), activity.get('title')
            if not isinstance(identifier, str) or not identifier or not isinstance(title, str) or not title.strip():
                raise ValueError('Each activity needs a stable id and title.')
            date = date_value(activity.get('date'), 'date')
            duration = activity.get('durationMinutes')
            if duration is not None and (isinstance(duration, bool) or not isinstance(duration, (int, float)) or duration < 0 or not math.isfinite(duration)):
                raise ValueError('durationMinutes must be non-negative or null.')
            if duration is not None and duration < threshold:
                continue
            domains = _source_domains(source, activity)
            text = activity.get('text', '')
            if not isinstance(text, str):
                raise ValueError('Activity text must be text.')
            # Dates and durations are supplied facts, never inferred from file times.
            result.append({'id': identifier, 'sourceId': source['id'], 'domains': domains,
                'title': title, 'dates': {'recorded_on': date}, 'tags': strings(activity.get('tags', [])),
                'summary': text, 'links': links_value(activity.get('links', [])),
                'sourceRef': source['id'] + ':' + identifier,
                'details': {'externalActivity': True, 'date': date, 'durationMinutes': duration,
                            'text': text, 'created_at': activity.get('created_at'), 'updated_at': activity.get('updated_at')}})
        return result

    def journal_activities(self, scan=None):
        result = []
        for record in (scan if scan is not None else self.scan())['records']:
            detail = record.get('details', {})
            if detail.get('externalActivity') is not True:
                continue
            duration = detail.get('durationMinutes')
            result.append({'id': record['sourceRef'], 'date': detail['date'], 'title': record['title'],
                'text': detail['text'], 'domains': item_domains(record), 'tags': record['tags'],
                'links': record['links'], 'sourceRefs': [record['sourceRef']],
                'sourceRef': record['sourceRef'], 'readonly': True,
                'duration_seconds': duration * 60 if duration is not None else None,
                'duration_ms': duration * 60000 if duration is not None else None,
                'activity': 'external', 'scope': None, 'status': 'completed',
                'created_at': detail.get('created_at'), 'updated_at': detail.get('updated_at')})
        return result
