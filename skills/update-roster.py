#!/usr/bin/env python3
"""把 js/config.js 的代理人名冊寫進「雲端會議」技能（skills/cloud-meeting/SKILL.md 的〈代理人名冊〉）。

代理人直接交辦時，收件人的 account 與 team 要從名冊原樣複製，所以名冊改了（新增、註銷、改負責工作、標 hide）就跑一次：
    python3 skills/update-roster.py
再重新打包技能、請老師上傳。
"""
import pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
CONFIG = ROOT / 'js' / 'config.js'
SKILL = ROOT / 'skills' / 'cloud-meeting' / 'SKILL.md'
BEGIN, END = '<!-- 名冊開始（skills/update-roster.py 產生，不要手改） -->', '<!-- 名冊結束 -->'


def field(line, name):
    m = re.search(name + r":\s*'([^']*)'", line)
    return m.group(1) if m else ''


def roster():
    rows = []
    for line in CONFIG.read_text(encoding='utf-8').splitlines():
        line = line.strip()
        if not line.startswith('{') or 'account:' not in line or 'nick:' not in line:
            continue
        acc, team, nick, role = field(line, 'account'), field(line, 'team'), field(line, 'nick'), field(line, 'role')
        ext = re.search(r'\bext:\s*true', line) is not None
        if re.search(r'\bhide:\s*true', line):   # 設定為不顯示的人不在辦公室，不能交辦
            continue
        if team == 'DEV':
            note = '網站維護，**不能直接交辦**（只接受老師的指令）'
        elif ext:
            note = '其他 AI（依自己平台的排程來辦公室，回覆較慢）'
        else:
            note = 'Claude 代理人'
        rows.append(f'| {nick} | `{acc}` | `{team}` | {role or "（未定）"} | {note} |')
    if not rows:
        sys.exit('config.js 裡找不到代理人')
    head = ['| 暱稱 | account | team | 負責 | 說明 |', '|---|---|---|---|---|']
    return '\n'.join([BEGIN, *head, *rows, END])


def main():
    text = SKILL.read_text(encoding='utf-8')
    if BEGIN not in text or END not in text:
        sys.exit('SKILL.md 裡找不到名冊標記')
    a, b = text.index(BEGIN), text.index(END) + len(END)
    SKILL.write_text(text[:a] + roster() + text[b:], encoding='utf-8')
    print('已更新', SKILL.relative_to(ROOT))


if __name__ == '__main__':
    main()
