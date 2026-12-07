"""Shared domain validation; display language never changes stored identifiers."""
from __future__ import annotations


class ValidationError(ValueError):
    pass


DEFAULT_DOMAINS = ('general', 'technology', 'reading', 'research', 'music', 'language', 'arts')
TOPIC_TAGS = ()
TAG_ALIASES = {}
DOMAIN_ALIASES = {
    'general': 'general', '日常': 'general',
    'technology': 'technology', 'tech': 'technology', '技术': 'technology',
    'reading': 'reading', '阅读': 'reading', 'research': 'research', '研究': 'research',
    'music': 'music', '音乐': 'music', 'language': 'language', 'languages': 'language',
    'memory': 'language', '词汇学习': 'language', '语言': 'language',
    'art': 'arts', 'arts': 'arts', '艺术': 'arts',
}


def canonical_domain(value):
    if not isinstance(value, str) or not value.strip() or len(value.strip()) > 200 or any(c in value for c in '\r\n\x00'):
        raise ValidationError('领域应为非空的单行文字。')
    value = value.strip()
    return DOMAIN_ALIASES.get(value.casefold(), value)


def domains_value(value):
    if not isinstance(value, list) or not value or len(value) > 30:
        raise ValidationError('请至少选择一个领域；domains 使用非空文字数组。')
    result = []
    for item in value:
        item = canonical_domain(item)
        if item not in result:
            result.append(item)
    return result


def selected_domains(value):
    if isinstance(value, str):
        value = [value] if value.strip() else []
    if not isinstance(value, list):
        raise ValidationError('domain 领域筛选使用文字或文字数组。')
    result = []
    for item in value:
        if not isinstance(item, str):
            raise ValidationError('domain 领域筛选使用文字或文字数组。')
        if not item.strip():
            continue
        item = canonical_domain(item)
        if item not in result:
            result.append(item)
    return result


def tags_value(value, domains=(), *, legacy=False):
    if not isinstance(value, list):
        raise ValidationError('tags 应为文字列表。')
    result, seen = [], set()
    selected = {domain.casefold() for domain in domains}
    for tag in value:
        if not isinstance(tag, str) or any(c in tag for c in '\r\n\x00') or len(tag.strip()) > 200:
            raise ValidationError('标签应为不超过200字的单行文字。')
        tag = tag.strip()
        if not tag:
            continue
        broad = canonical_domain(tag)
        if broad in DEFAULT_DOMAINS or tag.casefold() in selected:
            if legacy:
                continue
            raise ValidationError(tag + ' 是领域，请放在领域中，不重复作为标签。')
        if tag.casefold() not in seen:
            seen.add(tag.casefold()); result.append(tag)
    if len(result) > 100:
        raise ValidationError('标签数量超过限制。')
    return result


def input_taxonomy(values, *, required=True):
    """Accept an explicit legacy scalar without silently inventing a domain."""
    result = dict(values)
    if 'domain' in result:
        if 'domains' in result:
            raise ValidationError('请只使用 domains，不同时提交 domain。')
        result['domains'] = [result.pop('domain')]
    if 'domains' not in result:
        if required:
            raise ValidationError('请至少选择一个领域；缺少 domains。')
        return result
    result['domains'] = domains_value(result['domains'])
    if 'tags' in result:
        result['tags'] = tags_value(result['tags'], result['domains'])
    return result


def legacy_taxonomy(item):
    """Read v1 data in memory; never rewrite user files during a read."""
    if not isinstance(item, dict):
        raise ValidationError('条目应为 JSON 对象。')
    result = dict(item)
    if not isinstance(result.get('tags', []), list):
        raise ValidationError('tags 应为文字列表。')
    scalar = result.pop('domain', None)
    domains = result.get('domains')
    if domains is None:
        domains = [scalar] if isinstance(scalar, str) and scalar.strip() else []
    domains = selected_domains(domains)
    for tag in result.get('tags', []):
        if isinstance(tag, str) and tag.strip():
            broad = canonical_domain(tag)
            if broad in DEFAULT_DOMAINS and broad not in domains:
                domains.append(broad)
    result['domains'] = domains_value(domains or ['general'])
    result['tags'] = tags_value(result.get('tags', []), result['domains'], legacy=True)
    return result


def item_domains(item):
    return domains_value(item['domains']) if 'domains' in item else legacy_taxonomy(item)['domains']


def catalogue(items, kinds=()):
    items = list(items)
    return {'kinds': sorted(set(kinds)),
            'domains': list(DEFAULT_DOMAINS) + sorted({d for item in items for d in item_domains(item)} - set(DEFAULT_DOMAINS)),
            'tags': sorted({tag for item in items for tag in item.get('tags', []) if canonical_domain(tag) not in DEFAULT_DOMAINS}),
            'domainAliases': DOMAIN_ALIASES, 'tagAliases': TAG_ALIASES,
            'domainTimeAllocation': 'overlap'}
