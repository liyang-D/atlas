"""Portable Mandarin/Latin title ordering, without changing stored names."""
from functools import lru_cache
import unicodedata
from pypinyin import lazy_pinyin, Style


def _is_han(character):
    return ('\u3400' <= character <= '\u4dbf' or '\u4e00' <= character <= '\u9fff'
            or '\uf900' <= character <= '\ufaff' or '\U00020000' <= character <= '\U000323af')


def _mandarin_latin(title):
    return ''.join(lazy_pinyin(title, style=Style.NORMAL, errors=lambda value: list(value)))


@lru_cache(maxsize=2048)
def title_sort_key(title):
    latin = _mandarin_latin(title) if any(_is_han(c) for c in title) else title
    return ''.join(c for c in unicodedata.normalize('NFKD', latin).casefold() if c.isalnum())
