#!/usr/bin/env python3
"""한글의 수식 글꼴 목록(수식 편집기, 수식의 속성)에 글꼴 이름을 추가한다. (Windows/macOS 공용, 표준 라이브러리만 사용)

  eqfont_menu.py list                현재 목록 보기
  eqfont_menu.py add [글꼴이름 ...]   목록에 추가. 이름을 생략하면 PyeonAhnTeX1 과 PyeonAhnTeX2
  eqfont_menu.py restore             원래대로 되돌리기
      --app APP                      고칠 한글 앱의 경로 (macOS 에서는 반드시 적는다)

Windows: 설치된 한글을 찾아 아래 두 파일을 고친다. 관리자 권한이 필요하면 허용을 요청한다.
  Bin\\UxXml\\Hancom2016\\EqEditor\\eqeditor_commands.xml, Bin\\Hwp.UxXml.dll (크기와 나머지 내용은 그대로 둔다)
  원본은 %ProgramData%\\hwp-eqfont 에 보관한다.

macOS: APP/Contents/Resources/Base.lproj 의 EqEdit.nib 과 HwpBoxEqView.nib 을 고친다.
  원본은 ~/Library/Application Support/hwp-eqfont 에 보관한다.
  앱 안의 파일을 바꾸면 한컴의 코드 서명이 깨지므로, 반드시 복제본에만 사용한다. 자세한 내용은 README 참고.
"""
import argparse, os, plistlib, re, struct, subprocess, sys
import xml.etree.ElementTree as ET
from pathlib import Path

STOCK = ['HYhwpEQ', 'HancomEQN']
OURS = ['PyeonAhnTeX1', 'PyeonAhnTeX2']

# ---------------------------------------------------------------- macOS
NIBS = ['EqEdit', 'HwpBoxEqView']
SIZE = {0: 1, 1: 2, 2: 4, 3: 8, 4: 0, 5: 0, 6: 4, 7: 8, 9: 0, 10: 4}

def rv(b, o):
    v = s = 0
    while True:
        c = b[o]; o += 1; v |= (c & 0x7f) << s; s += 7
        if c & 0x80: return v, o

def wv(v):
    r = bytearray()
    while v > 0x7f: r.append(v & 0x7f); v >>= 7
    r.append(v | 0x80); return bytes(r)

class Nib:
    """NIBArchive 파서. objs[i] = [class index, [(key index, type, bytes), ...]]"""
    def __init__(self, b):
        if b[:10] != b'NIBArchive': raise ValueError('NIBArchive 형식이 아닙니다')
        self.head = b[:18]
        no, oo, nk, ok, nv, ov, nc, oc = struct.unpack('<8I', b[18:50])
        raw, o = [], oo
        for _ in range(no):
            c, o = rv(b, o); s, o = rv(b, o); n, o = rv(b, o); raw.append((c, s, n))
        self.keys, o = [], ok
        for _ in range(nk): l, o = rv(b, o); self.keys.append(b[o:o+l]); o += l
        vals, o = [], ov
        for _ in range(nv):
            k, o = rv(b, o); t = b[o]; o += 1
            if t == 8: l, o = rv(b, o)
            else: l = SIZE[t]
            vals.append((k, t, b[o:o+l])); o += l
        self.classes, o = [], oc
        for _ in range(nc):
            l, o = rv(b, o); e, o = rv(b, o); x = b[o:o+4*e]; o += 4*e
            self.classes.append((b[o:o+l], x)); o += l
        self.objs = [[c, vals[s:s+n]] for c, s, n in raw]
    def dump(self):
        O, V, i = bytearray(), bytearray(), 0
        for c, vs in self.objs:
            O += wv(c) + wv(i) + wv(len(vs)); i += len(vs)
            for k, t, d in vs: V += wv(k) + bytes([t]) + (wv(len(d)) if t == 8 else b'') + d
        K = b''.join(wv(len(k)) + k for k in self.keys)
        C = b''.join(wv(len(n)) + wv(len(e)//4) + e + n for n, e in self.classes)
        a = 50; b = a + len(O); c = b + len(K); d = c + len(V)
        return self.head + struct.pack('<8I', len(self.objs), a, len(self.keys), b, i, c,
                                       len(self.classes), d) + bytes(O) + K + bytes(V) + C
    def cls(self, i): return self.classes[self.objs[i][0]][0].rstrip(b'\0').decode()
    def get(self, i, key):
        for k, t, d in self.objs[i][1]:
            if self.keys[k] == key.encode(): return struct.unpack('<I', d)[0] if t == 10 else d
    def refs(self, i): return [struct.unpack('<I', d)[0] for _, t, d in self.objs[i][1] if t == 10]
    def clone(self, i, **new):
        vals = [(k, t, new.get(self.keys[k].decode().replace('.', '_'), d)) for k, t, d in self.objs[i][1]]
        self.objs.append([self.objs[i][0], vals]); return len(self.objs) - 1

def ref(i): return struct.pack('<I', i)

def font_menu(n):
    """HancomEQN 항목이 들어 있는 메뉴의 항목 배열을 찾는다."""
    for i in range(len(n.objs)):
        if n.cls(i) != 'NSMenu': continue
        arr = n.get(i, 'NSMenuItems'); items = n.refs(arr)
        titles = [n.get(n.get(x, 'NSTitle'), 'NS.bytes') for x in items]
        if b'HancomEQN' in titles: return arr, items, [t.decode() for t in titles]
    raise SystemExit('수식 글꼴 메뉴를 찾지 못했습니다. 지원하지 않는 버전입니다.')

def widen(n):
    """수식 편집기의 글꼴 드롭다운을 가장 긴 이름에 맞게 넓히고, 오른쪽 컨트롤을 그만큼 민다."""
    def frame(i): return [int(x) for x in re.findall(rb'-?\d+', n.get(n.get(i, 'NSFrame'), 'NS.bytes'))]
    def move(i, x, y, w, h):
        s = ref(n.clone(n.get(i, 'NSFrame'), NS_bytes=f'{{{{{x}, {y}}}, {{{w}, {h}}}}}'.encode()))
        n.objs[i][1] = [(k, t, s if n.keys[k] == b'NSFrame' else d) for k, t, d in n.objs[i][1]]
    arr, _, titles = font_menu(n)
    menu = next(i for i in range(len(n.objs)) if n.cls(i) == 'NSMenu' and n.get(i, 'NSMenuItems') == arr)
    cell = next(i for i in range(len(n.objs)) if n.cls(i) == 'NSPopUpButtonCell' and n.get(i, 'NSMenu') == menu)
    popup = n.get(cell, 'NSControlView'); x, y, w, h = frame(popup)
    more = min(38 + 15 * max(map(len, titles)) // 2, 240) - w
    if more <= 0: return
    # 오른쪽에 고정된 컨트롤(NSViewMinXMargin)은 그대로 둔다.
    row = [i for i in n.refs(n.get(n.get(popup, 'NSSuperview'), 'NSSubviews')) if i != popup and frame(i)[0] >= x + w
           and not int.from_bytes(n.get(i, 'NSvFlags'), 'little') & 1]
    move(popup, x, y, w + more, h)
    for i in row: a, b, c, d = frame(i); move(i, a + more, b, c, d)

def add(data, names, wide):
    n = Nib(data)
    if n.dump() != data: raise SystemExit('이 버전의 nib 형식은 안전하게 다시 쓸 수 없습니다.')
    for name in names:
        arr, items, titles = font_menu(n)
        if name in titles: continue
        item = items[titles.index('HancomEQN')]; title = n.get(item, 'NSTitle')
        # 번역 키를 새로 만들어 en.lproj 의 "HancomEQN" 번역이 덮어쓰지 않게 한다.
        key = n.clone(n.get(title, 'NSKey'), NS_bytes=('eqfont.' + name + '.title').encode())
        dev = n.clone(n.get(title, 'NSDev'), NS_bytes=name.encode())
        t = n.clone(title, NS_bytes=name.encode(), NSKey=ref(key), NSDev=ref(dev))
        new = n.clone(item, NSTitle=ref(t))
        k = n.objs[arr][1][-1][0]; n.objs[arr][1].append((k, 10, ref(new)))
    if wide: widen(n)
    return n.dump()

def mac(cmd, names, app):
    if not app: raise SystemExit('--app 에 한글 앱의 경로를 적어 주세요.')
    app = app.resolve()
    if cmd != 'list' and app.parent == Path('/Applications'):
        raise SystemExit('/Applications 의 원본 앱은 바꾸지 않습니다. 복제본의 경로를 적어 주세요.')
    ver = plistlib.loads((app / 'Contents/Info.plist').read_bytes())['CFBundleShortVersionString']
    base = Path.home() / 'Library/Application Support/hwp-eqfont'
    job = [(app / f'Contents/Resources/Base.lproj/{n}.nib', base / f'{n}-{ver}.nib') for n in NIBS]
    new = []
    for nib, bak in job:                              # 모두 계산한 뒤에 쓴다
        data = nib.read_bytes()
        if cmd == 'add':
            have = [t for t in font_menu(Nib(data))[2] if t not in STOCK]
            if not have:                              # 순정 상태일 때만 백업
                bak.parent.mkdir(parents=True, exist_ok=True); bak.write_bytes(data)
            elif not bak.exists(): raise SystemExit(f'순정 파일의 백업이 없어 중단합니다: {bak.name}')
            # 순정 파일에서 다시 만들어, 나중에 추가해도 PyeonAhnTeX1, 2 순서가 되게 한다.
            data = add(bak.read_bytes(), sorted({*have, *names} - {*STOCK}), nib.stem == 'EqEdit')
        elif cmd == 'restore':
            if not bak.exists(): raise SystemExit(f'백업이 없습니다: {bak}')
            data = bak.read_bytes()
        new.append(data)
    for (nib, _), data in zip(job, new):
        if cmd != 'list' and data != nib.read_bytes(): nib.write_bytes(data)
        print(f'한글 {ver} {nib.name}:', ', '.join(font_menu(Nib(nib.read_bytes()))[2]))

# ---------------------------------------------------------------- Windows
# 파일 내용은 1바이트 = 1문자(latin-1)로 다루어 나머지 바이트를 그대로 보존한다.
# edit_* 는 (지금 목록에 있는 이름, 새 내용)을 돌려준다. 파일의 구조가 예상과 다르면 None 이다.
def listed(s): return re.findall('<Data caption="([^"]+)"', s)

def edit_xml(s, names):
    """수식 편집기: EqFontNameCombo 의 마지막 항목 뒤에 이름을 넣는다"""
    m = re.findall(r'(?s)<Combo command="EqFontNameCombo".*?</Combo>', s)
    if len(m) != 1: return None
    have = listed(m[0]); new = m[0]
    for n in have:
        if n not in STOCK: new = re.sub(r'\s*<Data caption="%s" />' % re.escape(n), '', new)
    add = ''.join(f'\t<Data caption="{n}" />\r\n\t\t' for n in merged(have, names))
    return have, s.replace(m[0], new[:-8] + add + '</Combo>')

def edit_dll(s, names):
    """속성 창: 한글은 이 콤보에 항목이 없을 때만 기본 글꼴 두 개를 넣으므로 모든 이름을 적는다.
    주석과 줄 사이 공백을 지운 자리에 넣고, 남는 자리는 공백으로 채워 길이를 맞춘다."""
    m = re.findall(r'(?s)<TabItem id="EqEditDlg".*?</TabItem>', s)
    c = len(m) == 1 and re.search(r'(?s)<Combo id="EqEditDlg::IDC_EQFONTNAME"([^>]*?)(/>|>.*?</Combo>)', m[0])
    if not c: return None
    have = listed(c[2]); items = ''.join(f'<Data caption="{n}"/>' for n in STOCK + merged(have, names))
    attr = re.sub(r'minWidth="\d+"', 'minWidth="150"', c[1].rstrip())
    new = m[0][:c.start()] + f'<Combo id="EqEditDlg::IDC_EQFONTNAME"{attr}>{items}</Combo>' + m[0][c.end():]
    new = re.sub(r'>\s+<', '><', re.sub(r'(?s)<!--.*?-->', '', new)); room = len(m[0]) - len(new)
    if room < 0: return None
    try: ET.fromstring(new)
    except ET.ParseError: return None
    return have or STOCK, s.replace(m[0], new[:-10] + ' ' * room + '</TabItem>')

def merged(have, names): return sorted({*have, *names} - {*STOCK})

def edit_bin(cmd, names, folder, store):
    """한글 하나의 Bin 폴더를 고친다"""
    for label, rel, edit in (('수식 편집기', 'UxXml/Hancom2016/EqEditor/eqeditor_commands.xml', edit_xml),
                             ('개체 속성', 'Hwp.UxXml.dll', edit_dll)):
        path = folder / rel; bak = store / path.name
        if not path.exists(): print(f'  {label}: 파일이 없어 건너뜁니다. ({rel})'); continue
        data = path.read_bytes(); r = edit(data.decode('latin-1'), names)
        if not r: print(f'  {label}: 지원하지 않는 버전이라 건너뜁니다.'); continue
        have, text = r; stock = not {*have} - {*STOCK}
        if cmd == 'list': print(f'  {label}:', ', '.join(have))
        elif cmd == 'add':
            if stock: store.mkdir(parents=True, exist_ok=True); bak.write_bytes(data)
            elif not bak.exists(): print(f'  {label}: 이미 다른 방법으로 추가되어 있어 그대로 둡니다.'); continue
            path.write_bytes(text.encode('latin-1')); print(f'  {label}: 추가했습니다.')
        elif stock: print(f'  {label}: 이미 원래 상태입니다.')
        elif not bak.exists(): print(f'  {label}: 보관된 원본이 없어 되돌리지 못했습니다.')
        else: path.write_bytes(bak.read_bytes()); bak.unlink(); print(f'  {label}: 되돌렸습니다.')

def windows(cmd, names, app):
    import ctypes
    roots = {os.environ[k] for k in ('ProgramFiles(x86)', 'ProgramW6432', 'ProgramFiles') if k in os.environ}
    bins = [app / 'Bin' if (app / 'Bin').is_dir() else app] if app else sorted(p for r in roots for p in Path(r).glob('HNC/*/HOffice*/Bin'))
    if not bins: raise SystemExit('설치된 한글을 찾지 못했습니다.')
    if cmd != 'list':
        if b'hwp.exe' in subprocess.run(['tasklist', '/FI', 'IMAGENAME eq Hwp.exe'], capture_output=True).stdout.lower():
            raise SystemExit('한글이 실행 중입니다. 문서를 저장하고 한글을 모두 닫은 뒤 다시 실행하세요.')
        if not ctypes.windll.shell32.IsUserAnAdmin():      # 관리자 권한의 새 창에서 같은 명령을 실행한다
            args = subprocess.list2cmdline([str(Path(__file__).resolve()), *sys.argv[1:], '--pause'])
            if ctypes.windll.shell32.ShellExecuteW(None, 'runas', sys.executable, args, os.getcwd(), 1) <= 32:
                raise SystemExit('관리자 권한을 얻지 못했습니다.')
            return print('관리자 권한으로 연 새 창에서 계속합니다.')
    for b in bins:
        print(f'[{b.parent.name}]'); edit_bin(cmd, names, b, Path(os.environ['ProgramData']) / 'hwp-eqfont' / b.parent.name)

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('cmd', choices=('list', 'add', 'restore')); ap.add_argument('font', nargs='*')
    ap.add_argument('--app', type=Path); ap.add_argument('--pause', action='store_true', help=argparse.SUPPRESS); a = ap.parse_args()
    if a.font and a.cmd != 'add': ap.error('글꼴 이름은 add 에만 적습니다.')
    for n in a.font:
        if not re.fullmatch(r'[A-Za-z0-9 ._-]+', n): ap.error(f'쓸 수 없는 글꼴 이름입니다: {n}')
    run = {'win32': windows, 'darwin': mac}.get(sys.platform)
    if not run: raise SystemExit('Windows 와 macOS 에서만 쓸 수 있습니다.')
    try: run(a.cmd, (a.font or OURS) if a.cmd == 'add' else [], a.app)
    except (SystemExit, OSError) as e:
        if not a.pause: raise
        print('실패:', e)                                   # 창이 닫히기 전에 볼 수 있게 한다
    if a.pause: input('Enter 키를 누르면 창을 닫습니다.')

if __name__ == '__main__': main()
