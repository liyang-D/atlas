"""Synthetic external sessions converted to the public activity-export contract."""
def activity_export(sessions):
    labels = {'listen':'随身听', 'review':'词汇复习', 'browse':'浏览巩固', 'practice':'词汇练习', 'study':'学习'}
    return {'schema':'atlas-activity-export/v1','activities':[
        {'id':item['id'], 'date':item.get('date') or item['started_at'][:10],
         'title':item.get('title') or ('Listening practice' if item.get('activity') == 'listen' else 'Study session'),
         'text':item.get('text') or ('Listening practice' if item.get('activity') == 'listen' else 'Study session'),
         'domain':item.get('domain','memory'), 'tags':item.get('tags',['词汇',labels.get(item.get('activity'),'Activity')]),
         'durationMinutes':item['duration_ms']/60000, 'links':item.get('links',[])} for item in sessions]}
