"""Create fictional, isolated examples through the same stores as ordinary edits."""
from __future__ import annotations
from datetime import date, timedelta
from pathlib import Path
import argparse
import json
import sys
from uuid import NAMESPACE_URL, uuid5

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

def stable_id(key):
    return str(uuid5(NAMESPACE_URL, 'https://github.com/liyang-D/atlas/examples/' + key))

def seed_demo(data_dir, language='en', anchor=None):
    from core.store import Store
    from core.notes import NotesStore
    from core.references import ReferencesStore
    data = Path(data_dir).expanduser().resolve()
    if language not in ('en', 'zh'):
        raise ValueError('language must be en or zh')
    if any((data / name).exists() for name in ('atlas.json', 'notes.json', 'references.json', 'reviews.json')):
        raise ValueError('Demo examples require an empty data directory.')
    current = date.fromisoformat(anchor) if isinstance(anchor, str) else anchor or date.today()
    monday = current - timedelta(days=current.weekday())
    day = lambda offset: (monday + timedelta(days=offset)).isoformat()
    zh = language == 'zh'
    choose = lambda chinese, english: chinese if zh else english
    store = Store(ROOT, data_dir=data)
    notes = NotesStore(ROOT, data_dir=data)
    def add(entity, key, item):
        return store.add(entity, {'id':stable_id(key), **item}, store.snapshot()['revision'])['item']
    book = add('collection', 'orientalism', {
        'title':choose('东方学', 'Orientalism'), 'kind':choose('书籍', 'Book'),
        'status':'in_progress', 'domains':['reading'], 'tags':[],
        'progress':{'current':24, 'total':432, 'unit':'page'},
        'notes':choose('Edward W. Said。Penguin Modern Classics 英文平装版，ISBN 9780141187426，共 432 页。', 'Edward W. Said. Penguin Modern Classics paperback, ISBN 9780141187426, 432 pages.'),
        'links':[{'label':choose('出版社', 'Publisher'), 'uri':'https://www.penguin.co.uk/books/57454/orientalism-by-edward-w-said/9780141187426', 'relation':'reference'}],
    })
    album = add('collection', 'petal', {
        'title':'petal · Ariana Grande', 'kind':choose('专辑', 'Album'),
        'status':'in_progress', 'domains':['music'], 'tags':[choose('聆听', 'Listening')],
        'notes':choose('Ariana Grande 的专辑 petal，官方标题采用单数、小写。', 'Ariana Grande’s album petal; the official title is singular and lowercase.'),
        'links':[{'label':choose('官方专辑页', 'Official album'), 'uri':'https://shopuk.arianagrande.com/collections/petal/products/petal-digital-album', 'relation':'reference'}],
    })
    practice = add('journal', 'autumn-leaves', {
        'date':day(1), 'title':choose('练习 Autumn Leaves', 'Practising Autumn Leaves'),
        'text':choose('放慢速度练了前半段，换和弦顺了一些，右手节奏还会抢。', 'Practised the first section slowly. Chord changes felt smoother, but the right hand still rushed.'),
        'domains':['music'], 'tags':[choose('乐器', 'Instrument')], 'durationMinutes':25,
    })
    read = store.record_activity({
        'schema':'atlas-activity/v2', 'id':stable_id('read-orientalism'), 'collectionId':book['id'],
        'date':day(2), 'mode':'progress', 'progressTo':48, 'durationMinutes':35,
        'title':choose('读《东方学》', 'Reading Orientalism'),
        'text':choose('接着读导论，把几个反复出现的概念记在了页边。', 'Continued with the introduction and made a few margin notes on recurring terms.'),
        'domains':['reading'], 'tags':[],
    }, store.snapshot()['revision'])['journal']
    listened = store.record_activity({
        'schema':'atlas-activity/v2', 'id':stable_id('listen-petal'), 'collectionId':album['id'],
        'date':day(4), 'mode':'complete', 'durationMinutes':40,
        'title':choose('听 petal', 'Listening to petal'),
        'text':choose('从头听了一遍，又回头重听了几段。下次想戴耳机再听。', 'Listened through, then went back to a few sections. Would like to try it with headphones next time.'),
        'domains':['music'], 'tags':[choose('聆听', 'Listening')],
    }, store.snapshot()['revision'])['journal']
    def add_note(key, title, content, domains, tags):
        return notes.add({'id':stable_id(key), 'title':title, 'content':content, 'domains':domains, 'tags':tags}, notes.list()['revision'])['item']
    reading_note = add_note('reading-note', choose('谁在描述“东方”？', 'Who is describing the “Orient”?'), choose(
        '读的时候先留意两件事：是谁在描述，描述里又把什么当成了理所当然。\n\n暂时不急着写结论，后面看到具体例子再补。',
        'Pay attention to who is doing the describing and what the description takes for granted.\n\nLeave the conclusion open until there are specific examples to compare.'), ['reading'], [])
    photo_note = add_note('negative-space', choose('照片里的留白', 'Negative space in photographs'), choose(
        '想选十张喜欢的照片，只看画面边缘和空白，试试看自己到底喜欢哪一种构图。',
        'Pick ten favourite photographs and look only at the edges and empty space. See which compositions I’m drawn to.'), ['arts'], [choose('摄影', 'Photography')])
    config = data / 'demo-config.json'
    config.write_text(json.dumps({'timezone':'Europe/London', 'sources':[]})+'\n', encoding='utf-8')
    refs = ReferencesStore(ROOT, data_dir=data, config_path=config)
    refs.link(read['id'], reading_note['id'], refs.list()['revision'])
    return {'anchor':day(2), 'weekStart':day(0), 'weekEnd':day(6), 'config':str(config),
            'ids':{'book':book['id'], 'album':album['id'], 'practice':practice['id'], 'reading':read['id'], 'listening':listened['id'], 'readingNote':reading_note['id'], 'photoNote':photo_note['id']}}

if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--data-dir', required=True)
    parser.add_argument('--language', choices=('en','zh'), default='en')
    parser.add_argument('--anchor')
    args=parser.parse_args()
    print(json.dumps(seed_demo(args.data_dir, args.language, args.anchor), ensure_ascii=False))
