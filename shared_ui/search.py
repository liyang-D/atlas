"""Literal-first, offline Hanzi/pinyin substring search. No canonical tag mapping."""
from functools import lru_cache
import json
from pathlib import Path
import re
import unicodedata

MAX_PHONETIC_QUERY = 256
_SEPARATORS = re.compile(r"[\s'’\-]+")
_SOURCE_SEPARATORS = re.compile(r"(?:[^\S\r\n]|['’\-])+")
_TONES = re.compile(r'([a-z]+)([1-5])')


def _literal(value):
    return unicodedata.normalize('NFKC', str(value if value is not None else '')).casefold()


def _fold(value):
    decomposed = unicodedata.normalize('NFD', value).replace('u\u0308', 'v').replace('u:', 'v')
    return ''.join(char for char in decomposed if not unicodedata.category(char).startswith('M'))


@lru_cache(maxsize=1)
def _data():
    groups = json.loads(Path(__file__).with_name('pinyin-data.json').read_text(encoding='utf-8'))['groups']
    candidates = {}
    for reading, characters in groups.items():
        for character in characters:
            choices = candidates.setdefault(character, [])
            for option in (reading, reading[0]):
                if option not in choices:
                    choices.append(option)
    return groups, {char: tuple(values) for char, values in candidates.items()}


@lru_cache(maxsize=128)
def _small_units(text):
    return _SOURCE_SEPARATORS.sub('', _fold(_literal(text)))


def matches(text, query):
    """Match one term, preserving punctuation and field boundaries at the caller.

    Full pinyin, initials, mixed Hanzi/Latin and a final syllable prefix work.
    Literal matching has no size limit; phonetic queries are limited to 256
    scalars. Only inputs of at most 256 characters enter the 128-item cache.
    """
    text = str(text if text is not None else '')
    literal_query = _literal(query).strip()
    if not literal_query:
        return True
    if literal_query in _literal(text):
        return True
    groups, candidates = _data()
    needle = _fold(literal_query)
    needle = _TONES.sub(lambda match: match[1] if match[1] in groups else match[0], needle)
    needle = _SEPARATORS.sub('', needle)
    if not needle or len(needle) > MAX_PHONETIC_QUERY:
        return False
    units = _small_units(text) if len(text) <= 256 else _SOURCE_SEPARATORS.sub('', _fold(_literal(text)))
    active = set()
    length = len(needle)
    for char in units:
        following = set()
        for offset in (*active, 0):
            if needle[offset] == char:
                if offset + 1 == length:
                    return True
                following.add(offset + 1)
            for option in candidates.get(char, ()):
                remaining = length - offset
                if remaining <= len(option):
                    if option.startswith(needle[offset:]):
                        return True
                elif needle.startswith(option, offset):
                    following.add(offset + len(option))
        active = following
    return False
