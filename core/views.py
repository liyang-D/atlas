"""Read-only journal projection shared by the HTTP and command-line interfaces."""
from __future__ import annotations

import json

from .search import matches as search_matches
import re
from datetime import date

from .store import ValidationError, selected_tags, selected_values
from .taxonomy import selected_domains, item_domains


def journal_date_range(query):
    values = []
    for key in ('date_from', 'date_to'):
        value = query.get(key, '')
        if value is None:
            value = ''
        if not isinstance(value, str):
            raise ValidationError('日期范围使用 YYYY-MM-DD。')
        if value:
            if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', value):
                raise ValidationError('日期范围使用 YYYY-MM-DD。')
            try:
                date.fromisoformat(value)
            except ValueError as exc:
                raise ValidationError('日期范围包含无效日期。') from exc
        values.append(value)
    if values[0] and values[1] and values[0] > values[1]:
        raise ValidationError('开始日期不能晚于结束日期。')
    return tuple(values)


def filter_journal_items(items, query=None):
    query = query or {}
    tags = selected_tags(query.get('tag', ''))
    domains = selected_domains(query.get('domain', ''))
    start, end = journal_date_range(query)
    result = list(items)
    if query.get('q'):
        result = [item for item in result if search_matches(json.dumps(item, ensure_ascii=False), query['q'])]
    if tags:
        result = [item for item in result if all(tag in item['tags'] for tag in tags)]
    if domains:
        result = [item for item in result if set(domains).intersection(item_domains(item))]
    if start:
        result = [item for item in result if item.get('date') and item['date'] >= start]
    if end:
        result = [item for item in result if item.get('date') and item['date'] <= end]
    return result


def journal_view(store, sources, query=None, *, scan=None):
    query = query or {}
    journal_date_range(query)
    result = store.list('journal')
    if scan is None:
        scan = sources.scan()
    result['items'].extend(sources.journal_activities(scan))
    result['warnings'] = scan['warnings']
    result['items'] = filter_journal_items(result['items'], query)
    result['items'].sort(key=lambda item: (item['date'], item.get('created_at') or ''), reverse=True)
    return result
