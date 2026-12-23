"""Reads words.txt, the one file that holds every word the app shows, and explains any mistake in plain words."""
from pathlib import Path
import re

def read_words():
    words,affirmations,vibes={},[],False
    for n,line in enumerate(Path('words.txt').read_text(encoding='utf-8-sig').splitlines(),1):
        line=line.strip()
        if not line or line.startswith('#'):continue
        def stop(why):raise SystemExit(f'words.txt, line {n}: {why}\n  {line}')
        if line=='[affirmations]':vibes=True;continue
        if re.search(r'[<>"]',line):stop('please take out < > and straight double quotes.')
        if vibes:
            if line in affirmations:stop('this affirmation is already in the list.')
            affirmations.append(line);continue
        name,equals,text=line.partition('=')
        name,text=name.strip(),text.strip()
        if not equals or not re.fullmatch(r'\w+',name):stop('this should look like  name = the words.')
        if name in words:stop(f'"{name}" is in the file twice.')
        if not text:stop('there are no words after the = sign.')
        words[name]=text
    return words,affirmations

def check_words(words,code):
    """Every name the code asks for has a line, and every line is used."""
    asked=set(re.findall(r"say\('(\w+)'",code))|set(re.findall(r'\{(\w+)\}(?=[<" ])',code[code.index('<main>'):]))
    asked|={m for call in re.findall(r'say\(([^,(){}]*(?:\([^()]*\)[^,(){}]*)*)',code) for m in re.findall(r"'(\w+)'",call) if m in words}
    asked|={'tabToday','tabArrange','tabHerbarium'}
    missing=asked-set(words)-{'tab'}
    if missing:raise SystemExit('words.txt has lost these lines: '+', '.join(sorted(missing)))
    unused=set(words)-asked
    if unused:raise SystemExit('Nothing in the app uses these lines of words.txt: '+', '.join(sorted(unused)))
