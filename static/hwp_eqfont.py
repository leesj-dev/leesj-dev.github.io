#!/usr/bin/env python3
"""HWP/HWPX 문서의 수식 글꼴을 한 번에 바꾼다. (Windows/macOS 공용, 표준 라이브러리만 사용)

  hwp_eqfont.py list 문서.hwpx [폴더 ...]              글꼴별 수식 개수 보기
  hwp_eqfont.py set  PyeonAhnTeX2 문서.hwpx [폴더 ...]  모든 수식의 글꼴 바꾸기
      --from HYhwpEQ      이 글꼴을 쓰는 수식만 바꾸기 (여러 번 지정 가능)
      --keep-width        수식 상자의 폭을 고치지 않고 글꼴 이름만 바꾸기
      --in-place          원본을 덮어쓰기 (.bak 백업을 남김). 기본값은 '이름.eqfont.hwpx' 로 저장

본문뿐 아니라 표, 글상자, 머리말, 각주, 바탕쪽 안의 수식도 바꾼다.
문서는 한글에서 닫은 뒤 실행한다. 글자 폭의 차이만큼 수식 상자의 폭도 고치므로 줄 나눔이 달라질 수 있다.
행렬처럼 폭을 계산할 수 없는 수식은 글꼴만 바꾸고 폭은 그대로 둔다.
글꼴 이름이 저장되지 않은 구형 수식은 한글이 다른 규칙으로 표시하므로 바꾸지 않는다.
"""
import argparse, io, re, shutil, struct, sys, zipfile, zlib
from collections import Counter
from pathlib import Path
from xml.sax.saxutils import escape, unescape

# ---------------------------------------------------------------- 수식 상자의 폭
# 한글은 문서를 열 때 저장된 상자의 폭을 그대로 쓰므로, 글꼴을 바꾸면 폭도 고쳐야 뒤 글자와 겹치지 않는다.
# 두 글꼴로 계산한 폭의 차이를 저장된 폭에 더한다. 높이와 기준선은 글꼴과 관계없이 같다.
# 배치 규칙은 rhwp(MIT License, https://github.com/edwardkim/rhwp)의 측정값을 바탕으로 했다.
# 글자 폭(1024 기준, 시작 자리:폭 ...). tools/update_eqfont_widths.py 로 갱신한다.
# WIDTHS-BEGIN
WIDTHS = {
    'HYhwpEQ':
        '30:597 597 597 597 597 597 597 597 597 597;41:768 682 682 725 682 640 725 768 384 469 768 640 938 768 725 640 725 682 '
        '640 768 768 725 981 682 682 640;61:512 554 512 554 554 384 554 554 298 298 554 298 853 554 554 554 554 426 512 384 554 '
        '554 810 597 597 469;B0:447 831;D7:831;F7:831;2103:1024;2190:1024 1024 1024 1024 1024;2197:1024 1024;21D0:1024 1024 1024 '
        '1024 1024;2200:1024;2203:1024;2205:1024;2207:1024;2209:1024 1024;220D:1024;2213:1024;2218:1024 1024;221D:1024 1024;'
        '2220:1024;2229:1024 1024;2234:1024 1024;223C:1024;2248:1024;2260:1024 1024;2264:1024 1024;2282:1024 1024;2286:1024 1024;'
        '22A5:1024;22C5:1024;22EF:1024;E000:768 725 739 782 696 667 803 768 369 526 795 640 938 768 795 696 795 753 568 739 768 '
        '768 1051 768 768 625;E034:512 512 512 512 512 512 512 512 512 512 283 795;E042:853 512 398 398 774 795 795 283 283 594 '
        '594 205 283 283;E052:283 283 512 864 864 483;E05B:630;E067:739 768 768;E085:768 777 630 853 756 698 851 780 450 870 711 '
        '993 823 759 780 851 657 798 598 594 682 848 626 790 655 579 529 455 415 447 508 480 362 590 597 616 505 447 496 584 529 '
        '585 447 553 609 640 666 628;E0BE:587 848 370;E0C2:670;E0C4:543;E0E5:541 439 442 532 476 553 487 590 352 421 532 305 899 '
        '614 496 515 457 462 480 369 585 496 732 585 502 476;E10E:461',
    'HancomEQN':
        '30:542 542 542 542 542 542 542 542 542 542;41:832 697 683 767 714 679 742 798 353 449 824 681 976 814 734 658 722 734 '
        '599 802 777 810 1024 791 793 634;61:527 586 492 584 502 418 558 609 289 240 605 303 892 599 517 574 574 461 459 394 582 '
        '590 830 623 595 476;B0:410 795;D7:795;F7:795;2026:1024;2032:256;2103:1024;2190:1024 1024 1024 1024 1024;2197:1024 1024;'
        '21D0:1024 1024 1024 1024 1024;2200:1024;2203:1024;2205:1024 1024 1024;2209:1024 1024;220D:1024;2212:1024 1024;2218:1024 '
        '1024;221D:1024 1024;2220:1024;2229:1024 1044;2234:1024 1024;223C:1024;2248:1024;2260:1024 1024;2264:1024 1024;2282:1024 '
        '1024;2286:1024 1024;22A5:1024;22C5:1024;22EF:1024;E000:804 704 663 744 692 667 722 768 333 442 799 662 952 786 704 644 '
        '704 717 577 778 753 782 1039 746 751 594;E034:512 512 512 512 512 512 512 512 512 512 293 804;E042:772 512 398 398 795 '
        '795 795 283 283 594 594 205 283 283;E052:283 283 512 864 864 483;E05B:553;E067:739 768 768;E085:866 775 630 729 742 712 '
        '862 705 450 860 782 927 829 760 711 817 655 798 598 594 694 862 661 762 554 579 509 455 456 447 486 510 328 562 517 590 '
        '492 480 455 584 529 528 434 469 567 573 666 628;E0BE:637 695 450;E0C2:596;E0C4:543;E0E5:513 438 407 581 419 556 448 530 '
        '334 416 496 310 839 578 426 507 457 471 424 347 549 456 721 576 506 440;E10E:521',
    'PyeonAhnTeX1':
        '30:512 512 512 512 512 512 512 512 512 512;41:832 697 683 767 714 679 742 798 353 449 824 681 976 814 734 658 722 734 '
        '599 802 777 810 1024 791 793 634;61:527 586 492 584 502 418 558 609 289 240 605 303 892 599 517 574 574 461 459 394 582 '
        '590 830 623 595 476;B0:447 831;D7:831;F7:831;2103:1024;2190:1024 1024 1024 1024 1024;2197:1024 1024;21D0:1024 1024 1024 '
        '1024 1024;2200:1024;2203:1024;2205:1024;2207:1024;2209:1024 1024;220D:1024;2213:1024;2218:1024 1024;221D:1024 1024;'
        '2220:1024;2229:1024 1024;2234:1024 1024;223C:1024;2248:1024;2260:1024 1024;2264:1024 1024;2282:1024 1024;2286:1024 1024;'
        '22A5:1024;22C5:1024;22EF:1024;E000:768 725 739 782 696 667 803 768 369 526 795 640 938 768 795 696 795 753 568 739 768 '
        '768 1051 768 768 625;E034:512 512 512 512 512 512 512 512 512 512 283 795;E042:853 512 398 398 774 795 795 283 283 594 '
        '594 205 283 283;E052:283 283 512 864 864 483;E05B:630;E067:739 768 768;E085:768 777 630 853 756 698 851 780 450 870 711 '
        '993 823 759 780 851 657 798 598 594 682 848 626 790 655 579 529 455 415 447 508 480 362 590 597 616 505 447 496 584 529 '
        '585 447 553 609 640 666 628;E0BE:587 848 370;E0C2:670;E0C4:543;E0E5:541 439 442 532 476 553 487 590 352 421 532 305 899 '
        '614 496 515 457 462 480 369 585 496 732 585 502 476;E10E:461',
    'PyeonAhnTeX2':
        '30:512 512 512 512 512 512 512 525 512 512;41:768 725 739 782 697 669 804 768 370 526 797 640 939 768 797 697 797 778 '
        '569 739 768 776 1062 772 784 626;61:523 569 455 569 455 394 525 577 285 313 552 290 861 577 512 569 568 401 403 398 577 '
        '549 749 557 549 455;B0:384 891;D7:985;F7:985;2026:1127;2032:230;2103:1056;2190:1592 1080 1592 1080 1592;2197:1592 1592;'
        '21D0:1592 1194 1592 1194 1592;2200:682;2203:569;2205:797 991 853;2209:985 1251;220D:1251;2212:797 891;2218:610 700;'
        '221D:1365 1024;2220:797;2229:1139 1139;2234:1251 1251;223C:1094;2248:1094;2260:1099 1099;2264:957 957;2282:957 957;'
        '2286:957 957;22A5:1365;22C5:741;22EF:1331;E000:768 785 755 849 772 700 805 875 477 601 890 697 1025 855 783 700 810 785 '
        '646 643 732 663 1007 864 659 720;E034:512 512 512 512 512 512 525 512 512 512 285 797;E042:853 512 367 337 891 957 891 '
        '260 224 481 451 285 456 445;E052:399 285 512 957 957 483;E05B:512;E067:908 825 825;E085:768 803 767 853 811 769 931 786 '
        '538 939 711 1098 931 824 786 930 801 854 750 746 687 900 738 834 655 616 585 492 416 514 537 495 362 590 597 617 565 '
        '485 509 609 543 609 552 565 615 641 679 647;E0BE:605 865 447;E0C2:670;E0C4:608;E0E5:542 454 469 557 477 594 514 590 353 '
        '435 549 305 899 614 509 530 492 475 480 370 586 508 736 586 530 507;E10E:477',
}
# WIDTHS-END

class Unsupported(Exception): pass             # 폭을 계산할 수 없는 수식: 저장된 폭을 그대로 둔다

# 명령 -> (글자 자리, 종류). 종류: b 이항 연산자, r 관계 기호, g 그리스 문자, p 프라임
SYM = {}
def _sym(names, cp, kind=''):
    for n in names.split(): SYM[n] = SYM[n.lower()] = SYM[n.upper()] = (cp, kind)
for _i, _n in enumerate('alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho '
                        'sigma tau upsilon phi chi psi omega'.split()):
    SYM[_n] = (0xE09D + _i, 'g'); SYM[_n.upper()] = SYM[_n.capitalize()] = (0xE085 + _i, 'g')
SYM.update(varepsilon=(0xE10E, 'g'), vartheta=(0xE0BE, 'g'), varphi=(0xE0C2, 'g'), varpi=(0xE0BF, 'g'), varsigma=(0xE0C0, 'g'))
for _n, _c, _k in (('times', 0xD7, 'b'), ('div divide', 0xF7, 'b'), ('plusminus', 0xB1, 'b'), ('minusplus', 0x2213, 'b'),
        ('bullet', 0x2219, 'b'), ('circ', 0x2218, 'b'), ('neq ne', 0x2260, 'b'), ('sim', 0x223C, 'b'), ('approx', 0x2248, 'b'),
        ('equiv', 0x2261, 'b'), ('notin', 0x2209, 'b'), ('leq le', 0x2264, 'r'), ('geq ge', 0x2265, 'r'), ('subset', 0x2282, 'r'),
        ('supset superset', 0x2283, 'r'), ('subseteq', 0x2286, 'r'), ('supseteq', 0x2287, 'r'), ('cdots', 0x22EF, 'r'),
        ('ldots dots', 0x2026, 'r'), ('prime', 0x2032, 'p'), ('cdot', 0x22C5, ''), ('inf infty', 0x221E, ''),
        ('therefore', 0x2234, ''), ('because', 0x2235, ''), ('cap smallinter inter', 0x2229, ''),
        ('cup smallunion union', 0x222A, ''), ('in', 0x220A, ''), ('owns', 0x220D, ''), ('angle', 0x2220, ''),
        ('triangle', 0x2206, ''), ('bot perp', 0x22A5, ''), ('deg', 0xB0, ''), ('centigrade', 0x2103, ''),
        ('partial', 0xE0C4, ''), ('forall', 0x2200, ''), ('exist exists', 0x2203, ''), ('emptyset', 0x2205, ''),
        ('nabla', 0x2207, ''), ('propto', 0x221D, '')): _sym(_n, _c, _k)
for _n, _c in dict(larrow=0x2190, uparrow=0x2191, rarrow=0x2192, downarrow=0x2193, lrarrow=0x2194, LARROW=0x21D0,
        UPARROW=0x21D1, RARROW=0x21D2, DOWNARROW=0x21D3, LRARROW=0x21D4, nearrow=0x2197, NEARROW=0x2197, searrow=0x2198,
        SEARROW=0x2198).items(): SYM[_n] = (_c, '')
SYM['->'] = (0x2192, ''); SYM['<-'] = (0x2190, '')
FUNC = set('sin cos tan cot sec csc cosec arcsin arccos arctan sinh cosh tanh coth log ln lg exp det dim ker hom arg gcd '
           'lcm max min mod if for and Pr'.split())
DECO = set('hat check tilde acute grave dot ddot bar vec dyad'.split())
CMD = DECO | set('over atop sqrt root of left right sum prod coprod int dint tint oint rm it bold from to sup sub lfloor '
    # 아래는 이름만 알아보고 폭은 계산하지 않는다
    'rfloor lceil rceil vert under arch underline overline underover cases matrix pmatrix bmatrix dmatrix vmatrix pile lpile rpile '
    'eqalign col lcol rcol ccol lsub lsup rel buildrel choose binom longdiv ladder sladder benzene bigg color box not smallsum '
    'smallprod smallint smalloint'.split())
OPS = {'+': (0xE048, 'b'), '-': (0xE046, 'b'), '=': (0xE047, 'r'), ':': (0xE04F, 'r'), '<': (0xE055, 'r'), '>': (0xE056, 'r'),
       '−': (0x2212, 'b'), '×': (0xD7, 'b'), '÷': (0xF7, 'b'), '±': (0xB1, 'b')}
PUNCT = {',': (0xE052, ','), '.': (0xE053, ''), '!': (0xE03E, ''), '/': (0xE054, ''), '%': (0xE042, ''), "'": (0x2032, 'p'),
         '*': (0xE043, ''), '?': (0xE057, ''), ';': (0xE04E, ''), '@': (0xE03F, ''), '|': (0xE04D, '')}
OPEN, CLOSE = {'(': 0xE044, '[': 0xE049, '{': 0xE04B}, {')': 0xE045, ']': 0xE04A, '}': 0xE04C}
BIG = {'sum': 0xE067, 'prod': 0xE068, 'coprod': 0xE069}
GAPS = ('sp', 'mark')
PAREN = 393 / 1024
INTEGRAL = 0xE05B
TOKEN = re.compile(r'\s+|"[^"]*"|[0-9]+|[A-Za-z]+|->|<-|\+-|-\+|<=|>=|!=|==|<<<|>>>|<<|>>|.', re.S)
ALIAS = {'+-': 'plusminus', '-+': 'minusplus', '<=': 'leq', '>=': 'geq', '!=': 'neq', '==': 'equiv'}
GLUED = re.compile('(rm|it|bold|RM|IT|BOLD|over|OVER|prime|times|TIMES|sim|SIM)(?=.)')

def command(w):
    if w in SYM or w in FUNC or w in ('lim', 'Lim'): return w
    if w in ('Vert', 'VERT'): return 'dline'
    if w.lower() in CMD and w in (w.lower(), w.upper()): return w.lower()
PREFIX = sorted((w for w in [*SYM, *FUNC, *DECO, 'sqrt', 'root', 'left', 'right', 'lim', 'sum', 'int'] if len(w) > 2), key=len, reverse=True)

def tokens(script):
    """토큰 목록과, 바로 앞에 공백이 있는 토큰의 번호"""
    out, spaced = [], set()
    for t in TOKEN.findall(script):
        if t.isspace(): spaced.add(len(out))
        elif t[0] == '"': out.append(('quote', t.strip('"')))
        elif t in ('->', '<-'): out.append(('cmd', t))
        elif t.isascii() and t.isdigit(): out.append(('num', t))
        elif t.isascii() and t.isalpha():
            while t:                                      # rmP, sintheta 처럼 붙여 쓴 명령을 나눈다
                if command(t): out.append(('cmd', command(t))); break
                m = GLUED.match(t); p = m[0] if m else next((p for p in PREFIX if t.startswith(p)), None)
                if not p: out.append(('word', t)); break
                out.append(('cmd', command(p))); t = t[len(p):]
        else: out.append(('chr', ALIAS.get(t, t)))
    return out, spaced

class Parser:
    """수식 스크립트를 폭 계산에 필요한 만큼만 해석한다. rm, it 는 수식 끝까지 이어진다."""
    def __init__(self, script): self.t, self.spaced = tokens(script); self.i = self.steps = 0; self.style = 'it'
    def peek(self): return self.t[self.i] if self.i < len(self.t) else ('end', '')
    def next(self): x = self.peek(); self.i += 1; return x
    def at(self, kind, *v): x = self.peek(); return x[0] == kind and x[1] in v
    def row(self, stop=lambda t: False):
        out, last = [], None
        while not stop(self.peek()) and self.peek()[0] != 'end':
            self.steps += 1
            if self.steps > 20000: raise Unsupported('너무 복잡함')
            if self.at('cmd', 'over', 'atop'):
                if last is None: raise Unsupported('분자 없음')
                op = self.next()[1]; start, self.style = last
                den = self.item(stop) or ('row', []); end = self.i   # 한글은 분모를 먼저 읽고, 그때의 글꼴로 분자를 읽는다
                self.i = start; num = self.item(stop); self.i = end; out[-1] = (op, num, den); continue
            here = (self.i, self.style); x = self.item(stop); out.append(x)
            if x[0] not in GAPS: last = here
            else: last = last if x[0] == 'mark' else None
        return ('row', out)
    def item(self, stop):
        """요소 하나와 거기에 붙은 첨자"""
        base = ('row', []) if self.at('chr', '_', '^') else self.atom(stop)
        if base[0] in GAPS: return base
        sub = sup = None
        while self.at('chr', '_', '^') or self.at('cmd', 'sub', 'sup', 'from', 'to'):
            low = self.next()[1] in ('_', 'sub', 'from'); v = self.script(stop)
            if (sub if low else sup) is not None: base = ('script', base, sub, sup); sub = sup = None
            if low: sub = v
            else: sup = v
        return base if sub is None and sup is None else ('script', base, sub, sup)
    def styles(self):
        while self.at('cmd', 'rm', 'it', 'bold'): self.atom(None)
    def script(self, stop):
        while self.at('chr', '`', '~'): self.next()
        self.styles()
        if stop(self.peek()) or self.peek()[0] == 'end': return ('row', [])
        if self.at('chr', '{'): return self.atom(stop)
        out = [self.atom(stop)]                           # 중괄호가 없으면 공백 앞까지 첨자로 본다
        while self.i not in self.spaced and not stop(self.peek()) and (self.peek()[0] in ('num', 'word') or self.at('chr', *OPS)):
            out.append(self.atom(stop))
        return ('row', out)
    def arg(self, stop):
        self.styles(); return ('row', []) if self.peek()[0] == 'end' else self.atom(stop)
    def atom(self, stop):
        k, v = self.next()
        if k == 'num': return ('num', v)
        if k in ('word', 'quote'): return ('text', v, self.style)
        if k == 'chr':
            if v == '{':
                r = self.row(lambda t: t == ('chr', '}'))
                if self.next() != ('chr', '}'): raise Unsupported('짝이 없는 괄호')
                return r
            if v in ('`', '~'): return ('sp', v)
            if v in OPS: return ('op', *OPS[v])
            if v == "'" and self.at('chr', "'"): raise Unsupported("''")
            if v in PUNCT: return ('sym', *PUNCT[v])
            if v in OPEN: return ('open', OPEN[v])
            if v in CLOSE: return ('close', CLOSE[v])
        if v in SYM: cp, kind = SYM[v]; return ('op' if kind in ('b', 'r') else 'sym', cp, kind)
        if k != 'cmd': raise Unsupported(v)
        if v in FUNC: return ('func', v)
        if v in ('rm', 'it'): self.style = v; return ('mark',)
        if v in ('sqrt', 'root'):
            a = self.arg(stop)
            if self.at('cmd', 'of'): self.next(); return ('sqrt', self.arg(stop), a)
            return ('sqrt', a, None)
        if v in BIG or v in ('lim', 'Lim'):
            sub = sup = None
            while self.at('chr', '_', '^') or self.at('cmd', 'from', 'to'):
                if self.next()[1] in ('_', 'from'): sub = self.script(stop)
                else: sup = self.script(stop)
            return ('big', v, sub, sup)
        if v in ('int', 'oint'): return ('int',)
        if v in DECO: return ('deco', v, self.arg(stop))
        if v == 'left':
            l = self.fence(); r = self.row(lambda t: t in (('cmd', 'right'), ('chr', '}')))
            if self.next() != ('cmd', 'right'): raise Unsupported('left')
            return ('fence', l, r, self.fence())
        if v in ('lfloor', 'rfloor', 'lceil', 'rceil'): return ('em',)
        if v == 'vert': return ('sym', 0xE04D, '')
        raise Unsupported(v)
    def fence(self):
        v = self.next()[1]
        if v == '.': return 0
        if v in ('(', ')'): return PAREN                      # 큰 괄호는 폭이 글꼴과 관계없이 일정하다
        if v in ('[', ']', '{', '}', '|', 'vert'): return .5
        if v in ('lfloor', 'rfloor', 'lceil', 'rceil'): return 1
        raise Unsupported('left ' + v)

class Ruler:
    """한 글꼴로 조판한 폭(HWPUNIT). 글자 폭은 96dpi 화면의 1px(75HU) 단위로 반올림한다."""
    def __init__(self, adv): self.adv = adv
    def em(self, fs): return max(1, int(fs / 150 + .5)) * 2
    def glyph(self, cp, fs):
        if cp not in self.adv: raise Unsupported('U+%04X' % cp)
        return int(int(self.adv[cp] * self.em(fs) / 16 + .5) / 64 + .5) * 75
    def edge(self, n, first=False):
        """묶음의 맨 앞이나 맨 뒤에 놓인 요소"""
        while True:
            inner = [x for x in n[1] if x[0] not in GAPS] if n[0] == 'row' else None
            if inner: n = inner[0 if first else -1]
            elif n[0] == 'script' and first: n = n[1]
            else: return n
    def pad(self, op, fs): return fs * (.14 if op[2] == 'b' else .21)
    def before(self, prev, near, op, fs):
        p = self.edge(prev)
        if p[0] == 'open' or near and (p[0] in ('op', 'over', 'sqrt') or p[0] == 'fence' and p[3] or
                                       p[0] == 'deco' and p[1] in ('bar', 'vec', 'dyad')): return 0
        return max(self.pad(op, fs), fs * (.3 if op[2] == 'r' else .2)) if p[0] == 'script' else self.pad(op, fs)
    def row(self, items, fs):
        real = [i for i, x in enumerate(items) if x[0] not in GAPS and x != ('row', [])]; w = 0; k0 = real[0] if real else -1
        near = lambda a, b: not any(x[0] in GAPS for x in items[a+1:b])
        for i, x in enumerate(items):
            if k0 == i and x[0] == 'script' and x[1] == ('row', []): raise Unsupported('맨 앞의 첨자')   # 한글이 다음 글자와 겹쳐 놓는다
            w += self.width(x, fs)
            if x[0] == 'sym' and x[2] == ',' and i < len(items) - 1: w += fs * .07
            if i not in real: continue
            k = real.index(i); p = real[k-1] if k else None; q = real[k+1] if k + 1 < len(real) else None
            if x[0] in ('open', 'close') and x[1] not in (0xE04B, 0xE04C) and k:
                e = self.edge(items[p])
                if e[0] == 'script': w += fs * (.10 if near(p, i) else .07)
                elif e[0] in ('text', 'num', 'func') or e[0] == 'sym' and e[2] in ('g', 'p'): w += fs * .07
            e = self.edge(x, True)
            if e[0] == 'op':
                if k: w += 0 if items[i-1] == ('mark',) else self.before(items[p], near(p, i), e, fs)
                elif any(y[0] == 'sp' for y in items[:i]): w += self.pad(e, fs)
            e = self.edge(x)
            if e[0] == 'op' and q is not None and not (near(i, q) and self.edge(items[q], True)[0] == 'op'): w += self.pad(e, fs)
        return w
    def width(self, n, fs):
        k = n[0]; em = self.em(fs) * 75; low = int(fs * .68 + 1e-6)
        opt = lambda x, size: self.width(x, size) if x else 0
        if k == 'row': return self.row(n[1], fs)
        if k == 'mark': return 0
        if k == 'sp': return fs / 8 if n[1] == '`' else fs / 2
        if k == 'num': return sum(self.glyph(0xE033 + (int(c) or 10), fs) for c in n[1])
        if k == 'func': return sum(self.glyph(ord(c), fs) for c in n[1])
        if k == 'text':
            if not (n[1].isascii() and n[1].isalnum()): raise Unsupported(n[1])
            return sum(self.glyph(ord(c) if n[2] == 'rm' or c.isdigit() else 0xE000 + ord(c) - 65 if c.isupper()
                                  else 0xE0E5 + ord(c) - 97, fs) for c in n[1])
        if k in ('op', 'sym', 'open', 'close'): return self.glyph(n[1], fs)
        if k == 'em': return em
        if k == 'over': return max(self.width(n[1], fs), self.width(n[2], fs)) + fs / 2
        if k == 'atop': return max(self.width(n[1], fs), self.width(n[2], fs))
        if k == 'deco': return self.width(n[2], fs) + (em / 10 if n[1] in ('bar', 'vec', 'dyad') else 0)
        if k == 'fence': return sum(int(self.em(fs) * d + .5) * 75 for d in (n[1], n[3])) + self.width(n[2], fs)
        if k == 'sqrt':
            e = self.edge(n[1]); tail = .24 if e[0] == 'close' or e[0] == 'fence' and e[3] == PAREN else .17
            return max(em, opt(n[2], fs / 2) + em / 2) + self.width(n[1], fs) + fs * tail
        if k == 'big':
            op = self.glyph(BIG[n[1]], fs * 1.8) if n[1] in BIG else sum(self.glyph(ord(c), fs * 1.2) for c in n[1])
            return max(op, opt(n[2], low), opt(n[3], low))
        if k == 'int': return self.glyph(INTEGRAL, fs * 2) + fs * .06
        if k == 'script':
            base, sub, sup = n[1:]
            if base[0] == 'int': w = self.width(base, fs); return max(w, w - fs * .55 + opt(sub, low), w + opt(sup, low))
            e = self.edge(base); w = self.width(base, fs) + (self.pad(e, fs) if e[0] == 'op' else 0)
            return w + max(opt(sub, low), opt(sup, low) + (fs * .15 if sup and e[0] == 'text' and e[1][-1:].isupper() else 0))

RULER = {}
def ruler(font):
    key = font.lower()
    if key not in RULER:
        t = next((v for k, v in WIDTHS.items() if k.lower() == key), None)
        if t is None: raise Unsupported('폭을 모르는 글꼴')
        adv = {0x2032: 276, 0x2206: 597}                  # 글꼴에 없어서 Windows 가 다른 글꼴로 그리는 글자
        for run in t.split(';'):
            start, w = run.split(':')
            for i, x in enumerate(w.split()): adv[int(start, 16) + i] = int(x)
        RULER[key] = Ruler(adv)
    return RULER[key]

def refit(script, size, width, old, new):
    """새 글꼴에 맞는 폭. 계산할 수 없거나 저장된 폭과 계산이 맞지 않으면 None"""
    try:
        a, b = ruler(old or 'HYhwpEQ'), ruler(new); t = Parser(script).row(); was = a.width(t, size)
        if abs(was - width) > max(160, width * .03): return None
        return max(75, round(width + b.width(t, size) - was))
    except (Unsupported, RecursionError): return None

# ---------------------------------------------------------------- HWPX
EQ = re.compile(rb'<(?:\w+:)?equation\b[^>]*>')
EQEND = re.compile(rb'</(?:\w+:)?equation>')
FONT = re.compile(rb'(\sfont=)(["\'])(.*?)\2')
UNIT = re.compile(rb'\sbaseUnit=["\'](\d+)["\']')
SIZE = re.compile(rb'<(?:\w+:)?sz\b[^>]*>')
WIDTH = re.compile(rb'(\swidth=["\'])(\d+)')
SCRIPT = re.compile(rb'<(?:\w+:)?script\b[^>]*>(.*?)</(?:\w+:)?script>', re.S)

def hwpx_width(body, head, old, new, stat):
    """수식 요소의 내용에서 상자의 폭을 고친다"""
    z, s, u = SIZE.search(body), SCRIPT.search(body), UNIT.search(head); w = z and WIDTH.search(z[0]); v = None
    if w and s and u and not re.search(rb'\sprotect=["\'](?:1|true)', z[0]):
        v = refit(unescape(s[1].decode(), {'&quot;': '"', '&apos;': "'"}), int(u[1]), int(w[2]), old, new)
    stat['폭 유지' if v is None else '폭 보정'] += 1
    if v is None: return body
    a = z.start() + w.start(2); return body[:a] + str(v).encode() + body[a + len(w[2]):]

def hwpx(data, new, only, seen, stat):
    src = zipfile.ZipFile(io.BytesIO(data)); buf = io.BytesIO(); n = 0
    def equations(d):
        nonlocal n
        out, at = [], 0
        for m in EQ.finditer(d):
            t = m[0]; f = FONT.search(t); old = unescape(f[3].decode(), {'&quot;': '"'}) if f else ''
            seen[old] += 1
            if new is None or old == new or (only and old not in only): continue
            n += 1; v = escape(new, {'"': '&quot;'}).encode()
            if f: t = t[:f.start()] + f[1] + b'"' + v + b'"' + t[f.end():]
            else: end = -2 if t.endswith(b'/>') else -1; t = t[:end] + b' font="' + v + b'"' + t[end:]
            out += [d[at:m.start()], t]; at = m.end(); e = EQEND.search(d, at)
            if stat is None: continue
            if t.endswith(b'/>') or not e or EQ.search(d, at, e.start()): stat['폭 유지'] += 1; continue   # 캡션 안에 수식이 또 있다
            out.append(hwpx_width(d[at:e.start()], t, old, new, stat)); at = e.start()
        return b''.join(out) + d[at:]
    with zipfile.ZipFile(buf, 'w') as out:
        for i in src.infolist():            # 항목 순서와 압축 방식 유지 (mimetype 은 맨 앞, 무압축)
            d = src.read(i)
            if i.filename.startswith('Contents/') and i.filename.endswith('.xml'): d = equations(d)
            out.writestr(i, d, compress_type=i.compress_type)
    return buf.getvalue(), n

# ---------------------------------------------------------------- HWP 5.x (OLE 복합 파일)
FREE, END = 0xFFFFFFFF, 0xFFFFFFFE
HWPTAG_CTRL_HEADER, HWPTAG_EQEDIT = 0x10 + 55, 0x10 + 72

class Ole:
    """스트림을 읽고 바꿔 쓰기 위한 최소 구현. 바뀐 스트림은 파일 끝의 새 섹터에 기록한다."""
    def __init__(self, b):
        if b[:8] != bytes.fromhex('d0cf11e0a1b11ae1'): raise ValueError('HWP 5.x 문서가 아닙니다')
        self.b = bytearray(b); self.ss = 1 << struct.unpack_from('<H', b, 30)[0]
        self.b += bytes(-len(self.b) % self.ss)
        self.dir0, self.cut, self.mini0 = (struct.unpack_from('<I', b, o)[0] for o in (48, 56, 60))
        dif = list(struct.unpack_from('<109I', b, 76)); s = struct.unpack_from('<I', b, 68)[0]
        k = self.ss // 4; self.slot = [76 + 4 * j for j in range(109)]   # FAT 섹터 번호가 적힌 위치
        while s < END - 1:                                # 큰 문서: DIFAT 섹터가 이어진다
            if len(dif) > len(b): raise ValueError('손상된 문서입니다')
            v = struct.unpack_from(f'<{k}I', self.b, self.pos(s)); dif += v[:-1]
            self.slot += [self.pos(s) + 4 * j for j in range(k - 1)]; s = v[-1]
        self.fatsec = [x for x in dif if x < END - 1]; self.fat = []
        for x in self.fatsec: self.fat += struct.unpack_from(f'<{k}I', self.b, self.pos(x))
        self.dir = self.chain(self.dir0); d = b''.join(self.sec(x) for x in self.dir)
        self.ent = [d[i:i+128] for i in range(0, len(d), 128)]
        self.minifat = []
        for x in self.chain(self.mini0): self.minifat += struct.unpack(f'<{k}I', self.sec(x))
        self.mini = b''.join(self.sec(x) for x in self.chain(self.start(0)))
    def pos(self, s): return (s + 1) * self.ss
    def sec(self, s): return bytes(self.b[self.pos(s):self.pos(s) + self.ss])
    def chain(self, s):
        r = []
        while s < END - 1:
            r.append(s); s = self.fat[s]
            if len(r) > len(self.fat): raise ValueError('손상된 문서입니다')
        return r
    def start(self, i): return struct.unpack_from('<I', self.ent[i], 116)[0]
    def size(self, i): return struct.unpack_from('<I', self.ent[i], 120)[0]
    def name(self, i): return self.ent[i][:max(struct.unpack_from('<H', self.ent[i], 64)[0] - 2, 0)].decode('utf-16le')
    def paths(self):
        out = {}
        def walk(i, pre):
            if i >= END - 1: return
            l, r, c = struct.unpack_from('<3I', self.ent[i], 68); walk(l, pre)
            p = pre + self.name(i)
            if self.ent[i][66] == 2: out[p] = i
            else: walk(c, p + '/')
            walk(r, pre)
        walk(struct.unpack_from('<I', self.ent[0], 76)[0], ''); return out
    def read(self, i):
        n = self.size(i)
        if n >= self.cut: return b''.join(self.sec(x) for x in self.chain(self.start(i)))[:n]
        r, s = b'', self.start(i)
        while s < END - 1: r += self.mini[s*64:s*64+64]; s = self.minifat[s]
        return r[:n]
    def write(self, i, d):
        n = len(d)
        if n < self.cut:                                  # 작은 스트림은 같은 자리에 들어갈 때만 제자리 기록
            raise ValueError('small')
        old = self.chain(self.start(i)) if self.size(i) >= self.cut else []
        if not old:
            s = self.start(i)                             # 미니 섹터 반환
            while s < END - 1: self.minifat[s], s = FREE, self.minifat[s]
        need = -(-n // self.ss)
        for x in old[need:]: self.fat[x] = FREE
        self.hint = 0
        use = old[:need] + [self.alloc() for _ in range(need - len(old))]
        for k, x in enumerate(use):
            self.b[self.pos(x):self.pos(x)+self.ss] = d[k*self.ss:(k+1)*self.ss].ljust(self.ss, b'\0')
            self.fat[x] = use[k+1] if k + 1 < need else END
        e = bytearray(self.ent[i]); struct.pack_into('<II', e, 116, use[0], n); self.ent[i] = bytes(e)
    def alloc(self):
        while self.hint < len(self.fat) and self.fat[self.hint] != FREE: self.hint += 1
        x = self.hint
        if x == len(self.fat):
            self.fat += [FREE] * (self.ss // 4)    # 새 FAT 섹터를 x 에 둔다
            if len(self.fatsec) >= len(self.slot): raise ValueError('FAT 공간이 부족합니다')
            self.fatsec.append(x); self.fat[x] = 0xFFFFFFFD; x += 1
        self.fat[x] = END
        if len(self.b) < self.pos(x) + self.ss: self.b += bytes(self.pos(x) + self.ss - len(self.b))
        return x
    def dump(self):
        k = self.ss // 4; d = b''.join(self.ent)
        for j, x in enumerate(self.dir): self.b[self.pos(x):self.pos(x)+self.ss] = d[j*self.ss:(j+1)*self.ss]
        for j, x in enumerate(self.chain(self.mini0)):
            struct.pack_into(f'<{k}I', self.b, self.pos(x), *self.minifat[j*k:(j+1)*k])
        for j, x in enumerate(self.fatsec):
            struct.pack_into(f'<{k}I', self.b, self.pos(x), *self.fat[j*k:(j+1)*k]); struct.pack_into('<I', self.b, self.slot[j], x)
        struct.pack_into('<I', self.b, 44, len(self.fatsec)); return bytes(self.b)

def records(d):
    o = 0
    while o < len(d):
        h = struct.unpack_from('<I', d, o)[0]; o += 4; n = h >> 20
        if n == 0xFFF: n = struct.unpack_from('<I', d, o)[0]; o += 4
        yield h & 0xFFFFF, d[o:o+n]; o += n

def eqedit(p, new, only, seen, ctrl=None, stat=None):
    """속성(4) 스크립트(2+2n) 크기(4) 색(4) 기준선(2) 미상(2) 버전(2+2n) 글꼴(2+2n)"""
    def text(o):
        if o + 2 > len(p): return None, o                 # 구형 수식에는 버전과 글꼴 이름이 없을 수 있다
        e = o + 2 + 2 * struct.unpack_from('<H', p, o)[0]; return p[o+2:e].decode('utf-16le', 'replace'), e
    script, o = text(4); size = struct.unpack_from('<I', p, o)[0] if o + 4 <= len(p) else 0
    _, o = text(o + 12); old, end = text(o); seen[old] += 1
    if new is None or old is None or old == new or (only and old not in only): return p, 0
    if stat is not None:
        v = None                                          # ctrl: 개체 공통 속성. 4 속성(비트 20 크기 보호), 16 폭
        if ctrl is not None and not struct.unpack_from('<I', ctrl, 4)[0] >> 20 & 1:
            v = refit(script, size, struct.unpack_from('<I', ctrl, 16)[0], old, new)
        stat['폭 유지' if v is None else '폭 보정'] += 1
        if v is not None: struct.pack_into('<I', ctrl, 16, v)
    name = new.encode('utf-16le'); return p[:o] + struct.pack('<H', len(name) // 2) + name + p[end:], 1

def deflate(d, least=0):
    z = zlib.compressobj(9, zlib.DEFLATED, -15); r = z.compress(d) + z.flush()
    if len(r) >= least: return r
    pad = b''.join(b'\0\0\0\xff\xff' for _ in range((least - len(r)) // 5 + 1))   # 빈 stored 블록
    return pad + r

def hwp5(data, new, only, seen, stat):
    ole = Ole(data); P = ole.paths(); flags = struct.unpack_from('<I', ole.read(P['FileHeader']), 36)[0]
    if flags & 2: raise ValueError('암호가 걸린 문서입니다')
    if flags & 4: raise ValueError('배포용 문서입니다')
    total = 0
    for name, i in P.items():
        if not name.startswith('BodyText/Section') and name != 'DocInfo': continue
        raw = ole.read(i); d = zlib.decompress(raw, -15) if flags & 1 else raw; recs, ctrls, n = [], {}, 0
        for head, p in records(d):
            tag, level = head & 0x3FF, head >> 10 & 0x3FF
            if tag == HWPTAG_CTRL_HEADER: p = bytearray(p); ctrls[level] = p if p[:4] == b'deqe' and len(p) >= 24 else None
            if tag == HWPTAG_EQEDIT: p, c = eqedit(p, new, only, seen, ctrls.get(level - 1), stat); n += c
            recs.append((head, p))
        out = b''.join(struct.pack('<I', head | min(len(p), 0xFFF) << 20) + (struct.pack('<I', len(p)) if len(p) >= 0xFFF else b'') + p
                       for head, p in recs)
        if n:
            if not flags & 1 and len(out) < ole.cut: raise ValueError('압축하지 않은 작은 문서는 지원하지 않습니다')
            ole.write(i, deflate(out, ole.cut) if flags & 1 else out); total += n
    return (ole.dump() if total else data), total

# ----------------------------------------------------------------
def convert(data, new, only=(), seen=None, stat=None):
    """stat 에 Counter 를 주면 수식 상자의 폭도 고치고 개수를 센다"""
    seen = Counter() if seen is None else seen
    return (hwpx if data[:2] == b'PK' else hwp5)(data, new, only, seen, stat)

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    a = sub.add_parser('list'); a.add_argument('path', nargs='+')
    a = sub.add_parser('set'); a.add_argument('font'); a.add_argument('path', nargs='+')
    a.add_argument('--from', dest='only', action='append', default=[]); a.add_argument('--in-place', action='store_true')
    a.add_argument('--keep-width', action='store_true')
    a = ap.parse_args(); bad = 0; files = []
    for p in map(Path, a.path):
        files += sorted(x for x in p.rglob('*') if x.suffix.lower() in ('.hwp', '.hwpx')) if p.is_dir() else [p]
    for f in files:
        if '.eqfont.' in f.name and len(files) > 1: continue
        seen = Counter(); new = getattr(a, 'font', None); stat = None if getattr(a, 'keep_width', True) else Counter()
        try:
            data = f.read_bytes(); out, n = convert(data, new, getattr(a, 'only', ()), seen, stat)
            if new and n:                                     # 다시 읽어 확인한 뒤에만 저장
                chk = Counter(); convert(out, None, (), chk)
                if sum(chk.values()) != sum(seen.values()): raise ValueError('검증 실패: 수식 개수가 다릅니다')
        except (ValueError, KeyError, zlib.error, zipfile.BadZipFile, struct.error, OSError) as e:
            print(f'[건너뜀] {f}: {e}'); bad = 1; continue
        info = ', '.join(f'{"(글꼴 이름 없음)" if k is None else k or "(빈 이름)"} {v}개' for k, v in seen.most_common()) or '수식 없음'
        if not new or not n: print(f'{f}: {info}'); continue
        dst = f if a.in_place else f.with_name(f.stem + '.eqfont' + f.suffix)
        if a.in_place:
            bak = f.with_name(f.name + '.bak')
            if bak.exists(): print(f'[건너뜀] {f}: {bak.name} 이 이미 있습니다'); bad = 1; continue
            shutil.copy2(f, bak)
        fit = f" ({', '.join(f'{k} {stat[k]}개' for k in ('폭 보정', '폭 유지') if stat[k])})" if stat else ''
        dst.write_bytes(out); print(f'{f}: {info} → {new} {n}개 변경{fit}, 저장: {dst.name}')
    sys.exit(bad)

if __name__ == '__main__': main()
