"""맥의 사진 앱에서 가까운 곳이나 가까운 시각에 찍은 사진을 찾아 장소 이름을 추천한다.

사용: python3 scripts/places.py <촬영 시각(Unix 초)> [위도 경도]
사진 앱의 자료는 읽기만 하고, 위치를 외부로 보내지 않는다.
"""

import json
import plistlib
import re
import sqlite3
import sys
from pathlib import Path

time, *point = map(float, sys.argv[1:])
library = Path.home() / 'Pictures/Photos Library.photoslibrary/database/Photos.sqlite'
near = 'abs(a.ZLATITUDE - ?) < 0.003 and abs(a.ZLONGITUDE - ?) < 0.003'
soon = 'abs(a.ZDATECREATED + 978307200 - ?) < 3600'
order = 'abs(a.ZLATITUDE - ?) + abs(a.ZLONGITUDE - ?)' if point else 'abs(a.ZDATECREATED + 978307200 - ?)'
row = sqlite3.connect(f'{library.as_uri()}?mode=ro', uri=True).execute(
    f"""select a.ZDATECREATED + 978307200, x.ZREVERSELOCATIONDATA
    from ZASSET a join ZADDITIONALASSETATTRIBUTES x on x.ZASSET = a.Z_PK
    where a.ZTRASHEDSTATE = 0 and a.ZLATITUDE > -90 and x.ZREVERSELOCATIONDATA not null
    and {near if point else soon} order by {order} limit 1""",
    (point or [time]) * 2,
).fetchone()
if not row:
    print('null')
    sys.exit()

archive = plistlib.loads(row[1])
objects = archive['$objects']


def read(value):
    """NSKeyedArchiver의 참조를 풀어 사전과 목록으로 바꾼다."""
    if isinstance(value, plistlib.UID):
        value = objects[value.data]
    if value == '$null':
        return None
    if isinstance(value, dict):
        if 'NS.objects' in value:
            items = [read(item) for item in value['NS.objects']]
            return dict(zip(map(read, value['NS.keys']), items)) if 'NS.keys' in value else items
        return {key: read(item) for key, item in value.items() if key != '$class'}
    return value


def names(value):
    if isinstance(value, dict):
        if isinstance(value.get('name'), str):
            yield value['name']
        value = value.values()
    elif not isinstance(value, list):
        return
    for item in value:
        yield from names(item)


place = read(archive['$top']['root'])
address = {key.strip('_'): value for key, value in (place.pop('postalAddress', None) or {}).items()}
state = address.get('state') or ''
city = state if re.search('광역시|특별시|제주', state) else address.get('city') or state
region = re.sub('(특별자치도|특별자치시|특별시|광역시|시)$', '', city)
# 나라, 도, 도로명처럼 너무 넓거나 좁은 이름은 뺀다.
broad = re.compile(r'대한민국|일본|日本|Japan|United States|Mongolia|County|도$|시$|연안|지방$|^[A-Z]{2}$|\d')
spots = [name for name in dict.fromkeys(names(place)) if not broad.search(name) and name != region]
if (town := address.get('subLocality')) and town not in spots:
    spots.append(town)
minutes = round(abs(row[0] - time) / 60)
note = '사진의 GPS' if point else f'{minutes}분 차이로 찍은 사진의 GPS'
print(json.dumps({'region': region, 'spots': spots[:6], 'note': note}, ensure_ascii=False))
