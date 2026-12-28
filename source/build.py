#!/usr/bin/env python3
"""
build.py - turns the Markdown lessons in content/ into a static website in docs/.

GitHub Pages serves the finished pages straight from the main branch, so there
is nothing to install on the web server. To rebuild after editing a lesson:

    python -m pip install -r requirements.txt
    python build.py

Set OUT_DIR to build somewhere other than docs/, and CLEAN_URLS=0 to keep
links ending in index.html. In the GitHub repository this folder is source/,
and the workflow in .github/workflows/build-site.yml runs this script
whenever a file in source/ changes.

Folders:
    content/      lesson Markdown (the source you edit)
    curriculum/   course plans (used for the "under development" pages)
    assets/       CSS and JavaScript (site styles, practice console)
    docs/         the finished website (generated: don't edit by hand)
"""
import html
import json
import os
import re
import shutil

import markdown
from pygments.formatters import HtmlFormatter

ROOT = os.path.dirname(os.path.abspath(__file__))
CONTENT = os.path.join(ROOT, 'content')
PLANS = os.path.join(ROOT, 'curriculum')
ASSETS = os.path.join(ROOT, 'assets')
OUT = os.environ.get('OUT_DIR') or os.path.join(ROOT, 'docs')

SITE_NAME = 'PowerShell Academy'
SITE_BY = 'Drgn_Lrd'
TITLE_NAME = SITE_NAME + ' by ' + SITE_BY   # what the browser's title bar shows
SIM_DESC = {}
SITE_TAGLINE = 'PowerShell, Windows server admin and AI in your workflow'

# Every course on the home page. status: 'live' has lessons; 'wip' shows the
# "under development" page built from its plan file.
COURSES = [
    dict(slug='powershell-1', title='PowerShell, Month 1: Beginner', short='Beginner', status='live', workspace=True,
         meta='Month of lunches · 20 lessons', plan='powershell-1-beginner.md',
         desc='Read and run PowerShell safely, find your own answers with Get-Help, and pull a report from a list of servers.'),
    dict(slug='powershell-2', title='PowerShell, Month 2: Intermediate', short='Intermediate', status='live', workspace=True,
         meta='Month of lunches · 20 lessons', plan='powershell-2-intermediate.md',
         desc='Write scripts other people can run safely: parameters, error handling, logging, -WhatIf and full help.'),
    dict(slug='powershell-3', title='PowerShell, Month 3: Expert', short='Expert', status='live', workspace=True,
         meta='Month of lunches · 20 lessons', plan='powershell-3-expert.md',
         desc='Debugging, regex, signing, JEA and documented modules, all with what is built into Windows PowerShell 5.1.'),
    dict(slug='sysadmin', review=True, reviewed=[], title='SysAdmin for Full Stack', short='SysAdmin', status='live', workspace=True,
         meta='Month of lunches · 20 lessons', plan='sysadmin.md',
         desc='Windows Server 2022, IIS 10, SQL Server 2022 and SolarWinds monitoring, plus trouble ticketing done well.'),
    dict(slug='acas', review=True, reviewed=[], title='ACAS: scanning and compliance', short='ACAS', status='live', workspace=True, console=True,
         meta='15 lessons', plan='acas.md',
         desc='Run credentialed scans of exact server lists, read results like an assessor, fix, re-scan and prove it.'),
    dict(slug='iis-admin', review=True, reviewed=[], title='IIS administration', short='IIS', status='live', workspace=True,
         meta='15 lessons', plan='iis-admin.md',
         desc='Build, harden, tune and troubleshoot IIS 10 sites and app pools, and keep load-balanced servers identical.'),
    dict(slug='sql-troubleshooting', review=True, reviewed=[], title='SQL Server troubleshooting', short='SQL', status='live',
         meta='15 lessons', plan='sql-troubleshooting.md', workspace=True,
         desc='Check SQL Server health, fix common problems, back up and restore with confidence, and read the logs. Light on SQL coding.'),
    dict(slug='ai-workflow', review=True, reviewed=[], title='AI in your workflow', short='AI', status='live', unit='Session', workspace=True,
         meta='Self-paced · 7 sessions', plan='ai-workflow.md',
         desc='Use an AI assistant to read, write, document and troubleshoot faster, without putting anything sensitive into it.'),
    dict(slug='powershell-future', title='PowerShell 7 and what\'s next', short='PowerShell 7', status='live', unit='Session', workspace=True,
         meta='Self-paced · 10 sessions', plan='powershell-future.md',
         desc='PowerShell 7 beside Windows PowerShell 5.1, what changes for your scripts, VS Code, and how to move at your own pace.'),
    dict(slug='cmd', review=True, reviewed=[], title='Command Prompt: the Windows command line', short='CMD', status='live', lang='cmd',
         meta='Self-paced · 10 lessons', plan='cmd.md',
         desc='Find your way around any Windows machine from cmd.exe: files, robocopy, findstr, network checks, services, permissions and batch files.'),
    dict(slug='python', review=True, reviewed=[], title='Python for Windows admins', short='Python', status='live', lang='python',
         meta='Month of lunches · 20 lessons', plan='python.md',
         desc='Write Python scripts for files, logs, CSV and JSON, other programs and web APIs, and know when Python beats PowerShell.'),
    dict(slug='rust', review=True, reviewed=[], title='Rust: fast, safe command-line tools', short='Rust', status='live', lang='rust',
         meta='Month of lunches · 20 lessons', plan='rust.md',
         desc='Learn ownership, borrowing and error handling, and ship a fast, single-file command-line tool for your servers.'),
    dict(slug='extras', review=True, reviewed=[], title='After the course: optional extras', short='Extras', status='live', unit='Session', workspace=True,
         meta='Self-paced · 7 sessions', plan='powershell-3-expert.md', extras=True,
         desc='Git and GitHub, Pester, PSScriptAnalyzer and DSC, for anyone who wants to go further.'),
]

MD_EXT = ['tables', 'admonition', 'toc', 'attr_list', 'pymdownx.details', 'pymdownx.superfences', 'pymdownx.highlight']
MD_CFG = {'pymdownx.highlight': {'use_pygments': True, 'css_class': 'highlight', 'pygments_lang_class': True}, 'toc': {'permalink': False}}


IMAGES = os.path.join(CONTENT, 'images')
SHOT_RE = re.compile(r'<figure class="shot shot-pending" data-shot="([^"]+)">\s*<div class="shot-box" role="img" aria-label="([^"]*)">.*?</div>', re.S)


def fill_shots(html, prefix='../'):
    # A screenshot placeholder turns into the real picture once content/images/<name> exists.
    def swap(m):
        name, alt = m.group(1), m.group(2)
        if not os.path.isfile(os.path.join(IMAGES, name)):
            return m.group(0)
        return '<figure class="shot" data-shot="%s">\n<img src="%simages/%s" alt="%s" loading="lazy">' % (name, prefix, name, alt)
    return SHOT_RE.sub(swap, html)


def md_to_html(text):
    return fill_shots(markdown.markdown(text, extensions=MD_EXT, extension_configs=MD_CFG))


def fix_links(body):
    """Point links at .html pages instead of .md source files."""
    def repl(m):
        href = m.group(1)
        if re.match(r'^[a-z]+:', href) or href.startswith('#'):
            return m.group(0)
        href = re.sub(r'\.md(#|$)', r'.html\1', href)
        return 'href="%s"' % href
    return re.sub(r'href="([^"]+)"', repl, body)


def esc(s):
    return html.escape(s, quote=True)


THEME_BOOT = ("<script>try{var t=localStorage.getItem('ps-course-theme');"
              "if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}</script>")


def page(title, body, rel, active='', scripts=False, desc='', body_class='', body_attrs='', extra_js=()):
    def link(label, href, key):
        return '<a href="%s%s"%s>%s</a>' % (rel, href, ' class="active" aria-current="page"' if key == active else '', label)
    items = []
    for c in COURSES:
        note = 'Ready' if c['status'] == 'live' else ('First lessons ready' if course_lessons(c) else 'Planned')
        note_cls = 'nm-note'
        if testing_nums(c):
            note, note_cls = testing_label(c), 'nm-note nm-testing'
        items.append('<a role="menuitem" href="%s%s/index.html"><span class="nm-title">%s</span><span class="%s">%s</span></a>'
                     % (rel, c['slug'], esc(c['title']), note_cls, note))
    courses_menu = ('<div class="nav-menu%s"><button type="button" class="nav-menu-btn" aria-haspopup="true" aria-expanded="false">'
                    'Courses <span class="caret" aria-hidden="true">&#9662;</span></button>'
                    '<div class="nav-menu-list" role="menu">%s</div></div>') % (' active' if active == 'courses' else '', ''.join(items))
    nav_html = (link('Home', 'index.html', 'home') + courses_menu + link('Practice console', 'practice.html', 'practice')
                + link('Commands and terms', 'appendix.html', 'appendix') + link('Lab setup', 'labs/setup.html', 'labs')
                + link('Note editor', 'editor.html', 'editor') + link('Search', 'search.html', 'search'))
    js = ''
    if scripts:
        js = ''.join('<script src="%sassets/%s"></script>\n' % (rel, f) for f in ('psref.js', 'pssim.js', 'explain.js', 'tryit.js'))
    js += ''.join('<script src="%sassets/%s"></script>\n' % (rel, f) for f in extra_js)
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{TITLE_NAME if title == 'Home' else esc(title) + ' · ' + TITLE_NAME}</title>
<meta name="description" content="{esc(desc or title)}">
<meta name="claude:search" content="A training website of lunch-sized lessons on PowerShell and Windows server administration, with course cards, lesson pages, callout boxes and a try-it-yourself practice console that simulates a PowerShell window in the browser. Similar to an online tutorial site like a coding school, with an editor on one side and results on the other.">
{THEME_BOOT}
<link rel="stylesheet" href="{rel}assets/site.css">
<link rel="stylesheet" href="{rel}assets/pygments.css">
</head>
<body{' class="' + body_class + '"' if body_class else ''}{body_attrs} data-rel="{rel}">
<header class="site-header"><div class="inner">
<a class="brand" href="{rel}index.html"><span class="logo">PS&gt;_</span> <span class="brand-text"><span class="brand-title">{SITE_NAME}<span class="brand-by" aria-label="by {SITE_BY}">&lt;# by {SITE_BY} #&gt;</span></span><small>{SITE_TAGLINE}</small></span></a>
<nav class="site-nav" aria-label="Main">{nav_html}</nav>
<button type="button" class="theme-toggle">Theme: Auto</button>
</div></header>
{body}
<footer class="site-footer"><div class="inner">
Free lessons by Drgn_Lrd, for anyone who wants to learn. Every example uses made-up server names like LAB-WEB01. Run labs on a lab machine, never on production.
</div></footer>
<script src="{rel}assets/site.js"></script>
<script src="{rel}assets/learn.js"></script>
{js}</body>
</html>
'''


def read(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


# Links to a folder's index.html are written as the folder itself ("../" or
# "acas/"), so GitHub Pages shows clean addresses. CLEAN_URLS=0 keeps the
# index.html form, for previews that don't serve folder addresses.
CLEAN_URLS = os.environ.get('CLEAN_URLS', '1') != '0'
INDEX_HREF = re.compile(r'href="((?:\.\./)*(?:[\w-]+/)*)index\.html(#[^"]*)?"')


def clean_links(text):
    return INDEX_HREF.sub(lambda m: 'href="%s%s"' % (m.group(1) or './', m.group(2) or ''), text)


def write(path, text):
    if CLEAN_URLS and path.endswith('.html'):
        text = clean_links(text)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)


def first_h1(text):
    m = re.search(r'^# (.+)$', text, re.M)
    return m.group(1).strip() if m else 'Untitled'


# ---------------------------------------------------------------------------
#  Plans (for the under-development pages)
# ---------------------------------------------------------------------------
def parse_plan(fname, extras=False):
    text = read(os.path.join(PLANS, fname))
    if extras:
        sec = text.split('## After the course', 1)
        items = re.findall(r'^- \*\*(.+?):\*\* (.+)$', sec[1], re.M) if len(sec) > 1 else []
        return '', [(None, a, b) for a, b in items]
    intro = ''
    m = re.search(r'\*\*By the end:\*\* (.+)', text)
    if m:
        intro = m.group(1)
    items = []
    for m in re.finditer(r'^## (Day|Session) (\d+): ([^\n]+)\n(.*?)(?=^## |\Z)', text, re.M | re.S):
        cov = re.search(r'\*\*Covers:\*\* (.+)', m.group(4))
        items.append((int(m.group(2)), m.group(3).strip(), cov.group(1).strip() if cov else ''))
    return intro, items


def plan_labs(fname):
    """Day number -> the planned lab or exercise, from a plan file."""
    text = read(os.path.join(PLANS, fname))
    out = {}
    for m in re.finditer(r'^## (Day|Session) (\d+): ([^\n]+)\n(.*?)(?=^## |\Z)', text, re.M | re.S):
        lab = re.search(r'\*\*(Lab|Exercise|Run):\*\* (.+)', m.group(4))
        if lab:
            out[int(m.group(2))] = (lab.group(1), lab.group(2).strip())
    return out


def course_lessons(course):
    src = os.path.join(CONTENT, course['slug'])
    if not os.path.isdir(src):
        return []
    return sorted(f for f in os.listdir(src) if re.match(r'day-\d+\.md$', f))


def lesson_nums(course):
    return [int(re.search(r'\d+', f).group()) for f in course_lessons(course)]


def testing_nums(course):
    """Lessons the site owner hasn't reviewed yet. Add a lesson's number to the course's
    reviewed list once it has been reviewed, and it shows as Ready."""
    if not course.get('review'):
        return []
    done = set(course.get('reviewed', []))
    return [n for n in lesson_nums(course) if n not in done]


def num_ranges(nums):
    nums = sorted(nums)
    out, i = [], 0
    while i < len(nums):
        j = i
        while j + 1 < len(nums) and nums[j + 1] == nums[j] + 1:
            j += 1
        out.append(str(nums[i]) if i == j else f'{nums[i]}&ndash;{nums[j]}')
        i = j + 1
    return ', '.join(out)


def testing_label(course, nums=None):
    nums = testing_nums(course) if nums is None else nums
    unit = course.get('unit', 'Day')
    return f'{unit}{"s" if len(nums) > 1 else ""} {num_ranges(nums)} ready for testing'


def tour_json(course, ready_nums):
    """Data for the "See what's planned" tour: every lesson in the plan, ready or planned."""
    intro, items = parse_plan(course['plan'], course.get('extras'))
    labs = {} if course.get('extras') else plan_labs(course['plan'])
    unit = course.get('unit', 'Day')
    data = {'course': course['title'], 'unit': unit, 'intro': intro, 'items': []}
    for num, title, cov in items:
        kind, lab = labs.get(num, ('', ''))
        data['items'].append({'num': num, 'title': inline_md(title), 'covers': inline_md(cov), 'labKind': kind, 'lab': inline_md(lab),
                              'href': ('day-%02d.html' % num) if num in ready_nums else None})
    return '<script type="application/json" id="plan-tour">' + json.dumps(data, ensure_ascii=False).replace('</', '<\\/') + '</script>'


def inline_md(s):
    """Small inline Markdown: `code` and **bold** only."""
    s = esc(s)
    s = re.sub(r'`([^`]+)`', r'<code>\1</code>', s)
    s = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', s)
    return s


def build_wip(course):
    intro, items = parse_plan(course['plan'], course.get('extras'))
    unit = course.get('unit', 'Day')
    lis = []
    for num, title, cov in items:
        label = f'<strong>{unit} {num}: {inline_md(title)}</strong>' if num else f'<strong>{inline_md(title)}</strong>'
        lis.append(f'<li>{label}<br><span class="muted">{inline_md(cov)}</span></li>')
    body = f'''<main class="wrap">
<div class="lesson">
<div class="soon">
<div class="icon" aria-hidden="true">&#128679;</div>
<span class="badge wip">Building in progress</span>
<h1>{esc(course['title'])}</h1>
<p><strong>This course is currently under development.</strong> Check back soon. Until then, start with the
<a href="../powershell-1/index.html">Beginner course</a> or try the <a href="../practice.html">practice console</a>.</p>
</div>
<p><button type="button" class="btn btn-primary" data-tour>See what&rsquo;s planned &rsaquo;</button></p>
<h2>What it will cover</h2>
{'<p>' + inline_md(intro) + '</p>' if intro else ''}
<ol class="plan-list">
{''.join(lis)}
</ol>
<p><a class="btn btn-ghost" href="../index.html">&larr; Back to all courses</a></p>
</div>
</main>'''
    body = body.replace('</main>', tour_json(course, set()) + '</main>', 1)
    write(os.path.join(OUT, course['slug'], 'index.html'),
          page(course['title'] + ' (under development)', body, '../', 'courses', desc=course['desc']))


# ---------------------------------------------------------------------------
#  Lab workspace pages
# ---------------------------------------------------------------------------
def lab_section(text):
    m = re.search(r'^## Lab\s*\n(.*?)(?=^## |\Z)', text, re.M | re.S)
    return m.group(1).strip() if m else ''


def build_console_lab_page(course, num, title, lab_md, titles):
    nums = [n for _, _, n in titles]
    i = nums.index(num)
    prev_lab = f'<a class="btn btn-ghost" href="lab-{nums[i - 1]:02d}.html">&larr; Day {nums[i - 1]} lab</a>' if i > 0 else ''
    next_lab = f'<a class="btn btn-ghost" href="lab-{nums[i + 1]:02d}.html">Day {nums[i + 1]} lab &rarr;</a>' if i < len(nums) - 1 else ''
    guide = fix_links(md_to_html(lab_md))
    labs = LAB_PLANS.get(course['slug']) or {}
    steps = labs.get('labs', {}).get(str(num))
    plan_json = ''
    if steps:
        nxt = [f'day-{nums[i + 1]:02d}.html', f'Day {nums[i + 1]} lesson &rarr;'] if i < len(nums) - 1 else ['../index.html', 'Back to all courses']
        plan = {'steps': steps, 'next': [nxt[0], nxt[1].replace('&rarr;', '\u2192')]}
        plan_json = '<script type="application/json" class="scc-plan">' + json.dumps(plan, ensure_ascii=False).replace('</', '<\\/') + '</script>'
    body = f'''<div class="lab-bar">
<div class="crumbs"><a href="../index.html">Courses</a> &rsaquo; <a href="index.html">{esc(course['short'])}</a> &rsaquo; <a href="day-{num:02d}.html">Day {num}</a> &rsaquo; Lab</div>
<span class="spacer"></span>
<a class="btn btn-ghost" href="day-{num:02d}.html#lab">Back to the lesson</a>{prev_lab}{next_lab}
</div>
<main class="lab-main">
<div class="scc-host" data-scconsole data-store="psa-{course['slug']}-lab-{num:02d}">
{plan_json}
<div class="scc-guide-src">
<h2>Day {num} lab: {esc(title)}</h2>
{guide}
</div>
</div>
</main>'''
    write(os.path.join(OUT, course['slug'], f'lab-{num:02d}.html'),
          page(f'Day {num} lab: {title}', body, '../', 'courses', body_class='lab-page', extra_js=('scconsole.js',)))


def build_console_page(course):
    body = f'''<main class="wrap"><article class="lesson"><div class="crumbs"><a href="../index.html">Courses</a> &rsaquo; <a href="index.html">{esc(course['short'])}</a> &rsaquo; Practice scan console</div>
<h1>Practice scan console</h1>
<p>A pretend scan console laid out like the Tenable.sc web console: dashboard, vulnerability analysis, scan results, scans, asset lists, reports and risk acceptance requests. <strong>Lab servers</strong> stands in for changes made on the servers themselves, so a re-scan has something to find. Every server and finding is made up, and nothing leaves your browser. <strong>lab.test &#9662; &rsaquo; Reset lab</strong> starts it over.</p>
<div class="scc-freepage"><div class="scc-host" data-scconsole data-store="psa-{course['slug']}-console"></div></div>
</article></main>'''
    write(os.path.join(OUT, course['slug'], 'console.html'),
          page('Practice scan console', body, '../', 'courses', desc='Practice the Tenable.sc web console with made-up servers and findings.', extra_js=('scconsole.js',)))


def build_lab_page(course, num, title, lab_md, titles):
    if course.get('console'):
        return build_console_lab_page(course, num, title, lab_md, titles)
    unit = course.get('unit', 'Day')
    nums = [n for _, _, n in titles]
    i = nums.index(num)
    prev_lab = f'<a class="btn btn-ghost" href="lab-{nums[i - 1]:02d}.html">&larr; Day {nums[i - 1]} lab</a>' if i > 0 else ''
    next_lab = f'<a class="btn btn-ghost" href="lab-{nums[i + 1]:02d}.html">Day {nums[i + 1]} lab &rarr;</a>' if i < len(nums) - 1 else ''
    guide = fix_links(md_to_html(lab_md))
    plan_json = ''
    labs = LAB_PLANS.get(course['slug'])
    if labs and str(num) in labs['labs']:
        plan = {'user': labs.get('user', 'Test'), 'start': labs.get('start', 'C:\\Users\\Test'),
                'files': lab_files(course, labs), 'steps': labs['labs'][str(num)]}
        plan_json = '<script type="application/json" class="wb-plan">' + json.dumps(plan, ensure_ascii=False).replace('</', '<\\/') + '</script>'
    else:
        sess = {'user': 'Test', 'start': 'C:\\Users\\Test', 'files': lab_files(course, labs or {})}
        plan_json = '<script type="application/json" class="wb-session">' + json.dumps(sess, ensure_ascii=False).replace('</', '<\\/') + '</script>'
    if i < len(nums) - 1:
        next_attr = f' data-next-href="day-{nums[i + 1]:02d}.html" data-next-label="Day {nums[i + 1]} lesson &rarr;"'
    else:
        next_attr = ' data-next-href="../index.html" data-next-label="Back to all courses"'
    body = f'''<div class="lab-bar">
<div class="crumbs"><a href="../index.html">Courses</a> &rsaquo; <a href="index.html">{esc(course['short'])}</a> &rsaquo; <a href="day-{num:02d}.html">Day {num}</a> &rsaquo; Lab</div>
<span class="spacer"></span>
<a class="btn btn-ghost" href="day-{num:02d}.html#lab">Back to the lesson</a>{prev_lab}{next_lab}
</div>
<main class="lab-main">
<div class="wb-host" data-workbench data-title="Day {num} lab: {esc(title)}" data-guide-label="Lab steps"{next_attr}>
{plan_json}
<div class="wb-guide-src">
{guide}
</div>
</div>
</main>'''
    write(os.path.join(OUT, course['slug'], f'lab-{num:02d}.html'),
          page(f'{unit} {num} lab: {title}', body, '../', 'courses', scripts=True, body_class='lab-page'))


def load_lab_plans():
    plans = {}
    for c in COURSES:
        f = os.path.join(CONTENT, c['slug'], 'labs.json')
        if os.path.exists(f):
            plans[c['slug']] = json.loads(read(f))
    return plans


def lab_files(course, labs):
    """Files the pretend lab server starts with: the course's example scripts plus any in labs.json."""
    files = {}
    sdir = os.path.join(CONTENT, 'scripts', course['slug'])
    if os.path.isdir(sdir):
        for f in sorted(os.listdir(sdir)):
            with open(os.path.join(sdir, f), encoding='utf-8-sig') as fh:
                files['C:\\Lab\\Scripts\\' + f] = fh.read().replace('\r\n', '\n')
    files.update(labs.get('files', {}))
    return files


LAB_PLANS = {}


# ---------------------------------------------------------------------------
#  Appendix: commands and terms
# ---------------------------------------------------------------------------
def load_reference():
    data = json.loads(read(os.path.join(CONTENT, 'appendix', 'reference.json')))
    sim_src = read(os.path.join(ASSETS, 'pssim.js'))
    simulated = {n.lower() for n in re.findall(r"def\('([^']+)'", sim_src)}
    for c in data['commands']:
        c['sim'] = c['name'].lower() in simulated or c['name'].lower().startswith('cmd ')
    return data


def first_use(data):
    """Which Beginner lesson first mentions each command."""
    src = os.path.join(CONTENT, 'powershell-1')
    days = sorted(f for f in os.listdir(src) if re.match(r'day-\d+\.md$', f))
    texts = [(int(re.search(r'\d+', f).group()), read(os.path.join(src, f))) for f in days]
    out = {}
    for c in data['commands']:
        name = c['name'].split()[0]
        pat = re.compile(r'(?<![\w-])' + re.escape(name) + r'(?![\w-])', re.I)
        for n, t in texts:
            if pat.search(t):
                out[c['name']] = n
                break
    return out


def build_appendix(data):
    used = first_use(data)
    jump = ''.join(f'<li><a href="#cat-{i}">{esc(cat)}</a></li>' for i, cat in enumerate(data['categories']))
    sections = []
    for i, cat in enumerate(data['categories']):
        rows = []
        for c in [c for c in data['commands'] if c['category'] == cat]:
            aliases = ' '.join(f'<code>{esc(a)}</code>' for a in c['aliases']) or '<span class="muted">none</span>'
            day = used.get(c['name'])
            first = f'<a href="powershell-1/day-{day:02d}.html">Day {day}</a>' if day else '<span class="muted">later courses</span>'
            simnote = '' if c['sim'] else '<span class="simnote">Not in the practice console: try it on your lab VM.</span>'
            params = ''
            if c['params']:
                params = '<br><span class="simnote">Parameters: ' + ', '.join(
                    f'<code>{"" if c["params"][0][0].startswith("/") or c["params"][0][0].startswith("-") else "-"}{esc(p[0])}</code> {esc(p[1])}' for p in c['params']) + '</span>'
            rows.append(f'<tr data-ref-row><td><code>{esc(c["name"])}</code></td><td class="alias">{aliases}</td>'
                        f'<td>{esc(c["desc"])}<br><span class="simnote">Example: <code>{esc(c["example"])}</code></span>{params}{simnote}</td>'
                        f'<td class="first">{first}</td></tr>')
        sections.append(f'''<section data-ref-section><h2 id="cat-{i}">{esc(cat)}</h2>
<table class="ref-table"><thead><tr><th>Command</th><th>Aliases</th><th>What it does</th><th>First used</th></tr></thead>
<tbody>{''.join(rows)}</tbody></table></section>''')
    alias_rows = sorted(((a, c['name']) for c in data['commands'] for a in c['aliases']), key=lambda x: x[0].lower())
    alias_html = ''.join(f'<tr data-ref-row><td><code>{esc(a)}</code></td><td><code>{esc(n)}</code></td></tr>' for a, n in alias_rows)
    terms_html = ''.join(f'<tr data-ref-row><td><strong>{esc(t)}</strong></td><td>{esc(d)}</td></tr>' for t, d in sorted(data['terms'], key=lambda x: x[0].lstrip('$-').lower()))
    body = f'''<main class="wrap with-sidebar">{appendix_sidebar()}
<article class="lesson"><div class="crumbs"><a href="index.html">Courses</a> &rsaquo; Commands and terms</div>
<h1>Commands and terms</h1>
<p>{esc(data['intro'])}</p>
<label for="ref-filter"><strong>Search</strong></label><br>
<input id="ref-filter" class="ref-filter" type="search" placeholder="Type a command, alias or word, like gci or delete" autocomplete="off">
<ul class="ref-jump">{jump}<li><a href="#aliases">Aliases A to Z</a></li><li><a href="#terms">Terms</a></li></ul>
<p id="ref-empty" class="ref-hidden muted">Nothing matches. Try fewer letters.</p>
{''.join(sections)}
<section data-ref-section><h2 id="aliases">Aliases A to Z</h2>
<p>Seen an alias in someone else&rsquo;s script? Look it up here. In a script, write the full command name instead.</p>
<table class="ref-table"><thead><tr><th>Alias</th><th>Runs</th></tr></thead><tbody>{alias_html}</tbody></table></section>
<section data-ref-section><h2 id="terms">Terms</h2>
<table class="ref-table"><thead><tr><th>Term</th><th>What it means</th></tr></thead><tbody>{terms_html}</tbody></table></section>
</article></main>'''
    write(os.path.join(OUT, 'appendix.html'), page('Commands and terms', body, '', 'appendix',
                                                   desc='PowerShell commands with their aliases and descriptions, plus a glossary of terms.'))


def appendix_sidebar():
    return '''<aside class="sidebar"><details open><summary>Course</summary>
<h2>Beginner course</h2><ol><li><a href="powershell-1/index.html"><span class="day">&#9776;</span>Overview</a></li></ol>
<h2>Also</h2><ol><li><a href="practice.html"><span class="day">&gt;_</span>Practice console</a></li>
<li><a href="appendix.html" class="current" aria-current="page"><span class="day">A&ndash;Z</span>Commands and terms</a></li>
<li><a href="labs/setup.html"><span class="day">&#9881;</span>Lab setup</a></li></ol>
</details></aside>'''


# ---------------------------------------------------------------------------
#  Live course pages
# ---------------------------------------------------------------------------
def build_live(course):
    src = os.path.join(CONTENT, course['slug'])
    days = course_lessons(course)
    unit = course.get('unit', 'Day')
    preview = course['status'] != 'live'
    titles = []
    for f in days:
        t = first_h1(read(os.path.join(src, f)))
        titles.append((f[:-3] + '.html', re.sub(r'^(Day|Session) \d+:\s*', '', t), int(re.search(r'\d+', f).group())))
    ready = {n for _, _, n in titles}
    plan_intro, plan_items = ('', []) if course.get('extras') else parse_plan(course['plan'])
    planned = [(n, t) for n, t, _ in plan_items if n not in ready]
    nav_key = 'courses'
    has_ws = course.get('workspace')
    has_quiz = os.path.exists(os.path.join(src, 'quiz.json'))

    testing = set(testing_nums(course))

    def sidebar(current):
        def li(href, t, n):
            return (f'<li><a href="{href}" data-progress="{course["slug"]}/{href[:-5]}"{" class=\"current\" aria-current=\"page\"" if href == current else ""}>'
                    f'<span class="day">{n}</span>{esc(t)}</a></li>')
        items = ''.join(li(*x) for x in titles if x[2] not in testing)
        test_items = ''.join(li(*x) for x in titles if x[2] in testing)
        start = ' class="current" aria-current="page"' if current == 'index.html' else ''
        lab_nums = [n for f, _, n in titles if has_ws and lab_section(read(os.path.join(src, f[:-5] + '.md')))]
        lab_items = ''.join(f'<li><a href="lab-{n:02d}.html"><span class="day">{n}</span>{unit} {n} lab</a></li>' for n in lab_nums)
        labs_html = (f'<details class="side-labs"{" open" if current.startswith("lab-") else ""}><summary>Guided labs</summary><ol>{lab_items}</ol></details>'
                     if lab_items else '')
        planned_html = ''
        if planned:
            planned_html = ('<h2>Planned</h2><ol class="side-planned">' +
                            ''.join(f'<li><a href="index.html#tour-{n}" data-tour-at="{n}"><span class="day">{n}</span>{inline_md(t)}</a></li>' for n, t in planned) +
                            '</ol>')
        return f'''<aside class="sidebar"><details open><summary>Lessons</summary>
<h2>{esc(course['short'])} course</h2>
<ol><li><a href="index.html"{start}><span class="day">&#9776;</span>Overview</a></li>
{'' if course.get('lang') else '<li><a href="cheatsheet.html"' + (' class="current" aria-current="page"' if current == 'cheatsheet.html' else '') + '><span class="day">&#9998;</span>Cheat sheet</a></li>'}
{has_quiz and f'<li><a href="quiz.html"><span class="day">&#10003;</span>Final quiz</a></li>' or ''}</ol>
{f"<h2>{'Ready now' if preview else 'Lessons'}</h2><ol>{items}</ol>" if items else ''}
{f'<h2 class="side-testing">Ready for testing</h2><ol class="side-testing">{test_items}</ol>' if test_items else ''}
{planned_html}
{labs_html}
<h2>Also</h2><ol>{'<li><a href="console.html"><span class="day">&#9672;</span>Practice scan console</a></li>' if course.get('console') else ''}<li><a href="../practice.html"><span class="day">&gt;_</span>Practice console</a></li>
<li><a href="../appendix.html"><span class="day">A&ndash;Z</span>Commands and terms</a></li>
{'' if course.get('lang') else '<li><a href="../labs/setup.html"><span class="day">&#9881;</span>Lab setup</a></li>'}</ol>
</details></aside>'''

    # overview page
    if preview:
        rows = []
        for n, t, cov in plan_items:
            if n in testing:
                status = '<span class="badge test">Ready for testing</span>'
                name = f'<a href="day-{n:02d}.html">{inline_md(t)}</a>'
            elif n in ready:
                status = '<span class="badge ok">Ready</span>'
                name = f'<a href="day-{n:02d}.html">{inline_md(t)}</a>'
            else:
                status = '<span class="badge wip">Planned</span>'
                name = f'<a href="#tour-{n}" data-tour-at="{n}">{inline_md(t)}</a>'
            rows.append(f'<tr><td>{n}</td><td>{name}<br><span class="muted">{inline_md(cov)}</span></td><td>{status}</td></tr>')
        first = titles[0][2] if titles else 1
        body_html = f'''<h1>{esc(course['title'])}</h1>
<p><span class="badge wip">Building in progress</span> <span class="muted">{unit}s {min(ready)} to {max(ready)} are ready to take. The rest are planned, and you can look through them now.</span></p>
{('<p class="testing-note"><span class="badge test">' + testing_label(course) + '</span> <span class="muted">These haven&rsquo;t been reviewed yet. Try them and report anything wrong or unclear.</span></p>') if testing else ''}
<p><a class="btn btn-primary" href="day-{first:02d}.html">Start {unit} {first} &rarr;</a>
<button type="button" class="btn btn-ghost" data-tour>See what&rsquo;s planned &rsaquo;</button></p>
{'<p>' + inline_md(plan_intro) + '</p>' if plan_intro else ''}
<h2>{unit}s</h2>
<table class="plan-table"><thead><tr><th>{unit}</th><th>Lesson</th><th>Status</th></tr></thead><tbody>{''.join(rows)}</tbody></table>
{tour_json(course, ready)}'''
    else:
        overview = read(os.path.join(src, 'index.md'))
        body_html = fix_links(md_to_html(overview))
        if testing:
            body_html = body_html.replace('</h1>', '</h1>\n<p class="testing-note"><span class="badge test">' + testing_label(course) +
                                          '</span> <span class="muted">These haven&rsquo;t been reviewed yet. Try them and report anything wrong or unclear.</span></p>', 1)
        body_html = body_html.replace('</h1>', '</h1>\n<p><a class="btn btn-primary" href="day-01.html">Start ' + unit + ' 1 &rarr;</a> '
                                      + ('' if course.get('lang') else '<a class="btn btn-ghost" href="../labs/setup.html">Set up your lab first</a> '
                                             '<a class="btn btn-ghost" href="cheatsheet.html">Cheat sheet</a>')
                                      + (' <a class="btn btn-ghost" href="console.html">Practice scan console</a>' if course.get('console') else '')
                                      + (' <a class="btn btn-ghost" href="quiz.html">Final quiz</a>' if has_quiz else '') + '</p>'
                                      f'<div class="course-progress" data-course="{course["slug"]}" data-total="{len(titles)}" data-unit="{unit}"></div>', 1)
    body = f'''<main class="wrap with-sidebar">{sidebar('index.html')}
<article class="lesson"><div class="crumbs"><a href="../index.html">Courses</a> &rsaquo; {esc(course['short'])}</div>
{body_html}</article></main>'''
    write(os.path.join(OUT, course['slug'], 'index.html'), page(course['title'] + (' (building in progress)' if preview else ''), body, '../', nav_key, scripts=True, desc=course['desc']))

    scripts_dir = os.path.join(CONTENT, 'scripts', course['slug'])
    script_files = sorted(os.listdir(scripts_dir)) if os.path.isdir(scripts_dir) else []

    for i, (href, title, num) in enumerate(titles):
        text = read(os.path.join(src, days[i]))
        body_html = fix_links(md_to_html(text))
        lab_md = lab_section(text) if has_ws else ''
        if num in testing:
            body_html = body_html.replace('</h1>', '</h1>\n<p class="testing-note"><span class="badge test">Ready for testing</span> '
                                          '<span class="muted">This lesson hasn&rsquo;t been reviewed yet. If anything is wrong or unclear, report it.</span></p>', 1)
        guided = bool(LAB_PLANS.get(course['slug']) and str(num) in LAB_PLANS[course['slug']]['labs'])
        if lab_md:
            body_html = body_html.replace(
                '</h1>',
                f'</h1>\n<div class="lesson-start"><a class="btn btn-primary" href="lab-{num:02d}.html">Start the {unit} {num} lab &rsaquo;</a>'
                + ('<p>Guided, one step at a time in the practice scan console: each step ticks itself when you do it.</p></div>' if guided and course.get('console') else
                   '<p>Guided, one step at a time: you type each command at a PowerShell prompt and it checks it for you.</p></div>' if guided else
                   '<p>The lab steps beside a practice console, so you can try each one as you go.</p></div>'), 1)
            body_html = body_html.replace(
                '<h2 id="lab">Lab</h2>',
                f'<h2 id="lab">Lab</h2>\n<div class="lab-open"><a class="btn btn-primary" href="lab-{num:02d}.html">Open the lab workspace &rsaquo;</a>'
                + ('<p>The steps beside the practice scan console, with a box for your ticket notes.</p></div>' if course.get('console') else
                   '<p>The steps, a box to type each command, the practice console and an explanation of what each command does, side by side.</p></div>'), 1)
            build_lab_page(course, num, title, lab_md, titles)
        day_scripts = [s for s in script_files if s.startswith('day-%02d-' % num)]
        if len(day_scripts) == 1:
            plain = day_scripts[0][7:]    # saved without the day-NN- prefix, under the name the lesson uses
            body_html += (f'<p class="download"><a href="../scripts/{course["slug"]}/{day_scripts[0]}" download="{esc(plain)}">'
                          f'Download this lesson&rsquo;s example script ({esc(plain)})</a></p>')
        elif day_scripts:
            body_html += ('<p class="download">Download this lesson&rsquo;s example files: '
                          + ', '.join(f'<a href="../scripts/{course["slug"]}/{s}" download="{esc(s[7:])}">{esc(s[7:])}</a>' for s in day_scripts)
                          + '</p>')
        prev_link = next_link = ''
        if i > 0:
            ph, pt, pn = titles[i - 1]
            prev_link = f'<a class="prev" href="{ph}"><small>&larr; Previous</small>{unit} {pn}: {esc(pt)}</a>'
        else:
            prev_link = '<a class="prev" href="index.html"><small>&larr; Back</small>Course overview</a>'
        if i < len(titles) - 1:
            nh, nt, nn = titles[i + 1]
            next_link = f'<a class="next" href="{nh}"><small>Next &rarr;</small>{unit} {nn}: {esc(nt)}</a>'
        elif planned:
            next_link = f'<a class="next" href="index.html#tour-{planned[0][0]}"><small>Coming next &rarr;</small>{unit} {planned[0][0]} is planned: see what&rsquo;s coming</a>'
        else:
            next_link = '<a class="next" href="../index.html"><small>Finished &rarr;</small>Back to all courses</a>'
        # Example scripts this lesson's Try it blocks run, so the practice console has them.
        refs = set(re.findall(r'C:\\Lab\\Scripts\\([\w.-]+\.ps1)', body_html))
        cfiles = {k: v for k, v in lab_files(course, LAB_PLANS.get(course['slug'], {})).items() if k.split('\\')[-1] in refs}
        if cfiles:
            body_html += '<script type="application/json" id="page-files">' + json.dumps(cfiles, ensure_ascii=False).replace('</', '<\\/') + '</script>'
        body = f'''<main class="wrap with-sidebar">{sidebar(href)}
<article class="lesson"><div class="crumbs"><a href="../index.html">Courses</a> &rsaquo; <a href="index.html">{esc(course['short'])}</a> &rsaquo; {unit} {num}</div>
{body_html}
<div class="lesson-done" data-progress="{course['slug']}/{href[:-5]}" data-unit="{unit}"></div>
<nav class="pager" aria-label="Lesson navigation">{prev_link}{next_link}</nav>
</article></main>'''
        write(os.path.join(OUT, course['slug'], href), page(f'{unit} {num}: {title}', body, '../', nav_key, scripts=True,
                                                        body_attrs=f' data-lab-href="lab-{num:02d}.html"' if lab_md else ''))


# ---------------------------------------------------------------------------
#  Home, practice and lab pages
# ---------------------------------------------------------------------------
def build_home():
    cards = []
    for c in COURSES:
        href = f"{c['slug']}/index.html"
        if c['status'] == 'live':
            badge = '<span class="badge ok">Available</span>'
            action = f'<a class="btn btn-primary" href="{href}">Start the {esc(c["short"])} course &rarr;</a>'
        else:
            badge = '<span class="badge wip">Building in progress</span>'
            n_ready = len(course_lessons(c))
            unit = c.get('unit', 'Day')
            start = (f'<a class="btn btn-primary" href="{c["slug"]}/day-01.html">Start {unit} 1 &rarr;</a> ' if n_ready else '')
            action = start + f'<a class="btn btn-ghost" href="{c["slug"]}/index.html#tour">See what&rsquo;s planned</a>'
            if n_ready:
                badge += f' <span class="badge ok">{unit}s 1&ndash;{n_ready} ready</span>'
        if testing_nums(c):
            badge = badge.replace('<span class="badge ok">Available</span>', '')
            badge = re.sub(r' <span class="badge ok">[^<]*ready</span>', '', badge)
            badge = (badge + f' <span class="badge test">{testing_label(c)}</span>').strip()
        cards.append(f'''<div class="card">{badge}<h3>{esc(c['title'])}</h3><div class="meta">{esc(c['meta'])}</div>
<p>{esc(c['desc'])}</p><div class="card-progress" data-course="{c['slug']}" data-total="{len(course_lessons(c))}"></div><div class="actions">{action}</div></div>''')
    body = f'''<section class="hero"><div class="inner">
<div class="prompt">PS C:\\&gt; Get-Help about_Learning</div>
<h1>{SITE_NAME}</h1>
<p class="tagline">{SITE_TAGLINE}</p>
<p>Lunch-sized lessons for anyone who works with Windows servers: three months of PowerShell, a full-stack sysadmin course,
ACAS scanning, deeper IIS and SQL Server courses, short courses on working with AI and on PowerShell 7,
and optional extras on Git, testing and automatic checks.
Read a little, try it, then run the lab.</p>
<a class="btn btn-primary" href="powershell-1/index.html">Start the Beginner course</a>
<a class="btn btn-ghost" href="practice.html">Open the practice console</a>
</div></section>
<main class="wrap">
<h2 class="section-title">Courses</h2>
<p class="section-sub">Take them in order: Beginner, then the sysadmin course alongside Intermediate, then Expert. ACAS comes right after Sysadmin. The IIS and SQL courses go deeper for whoever looks after those servers.</p>
<div class="cards">{''.join(cards)}</div>
<h2 class="section-title">How it works</h2>
<div class="features">
<div class="feature"><h4>One lesson a workday</h4><p>About 15 minutes of reading and 20 to 30 minutes of lab. Twenty lessons make a month.</p></div>
<div class="feature"><h4>Try it in the browser</h4><p>Every PowerShell example has a <strong>Try it yourself</strong> button that runs it in a practice console.</p></div>
<div class="feature"><h4>Read as well as write</h4><p>You&rsquo;ll learn to read scripts in any style, and to say what a script does before you run it.</p></div>
<div class="feature"><h4>Labs, not production</h4><p>Labs run on a lab machine. The <a href="labs/setup.html">lab setup guide</a> shows what you need.</p></div>
<div class="feature"><h4>Track your progress</h4><p>Mark each lesson done as you go. Your progress is kept in this browser only, and nobody else sees it.</p></div>
<div class="feature"><h4>Quizzes and cheat sheets</h4><p>Every course has a printable cheat sheet and a final quiz, with a certificate to print when you pass.</p></div>
<div class="feature"><h4>Search everything</h4><p>Find any lesson, command or term from the <a href="search.html">search page</a>. Press <kbd>/</kbd> on any page to jump there.</p></div>
<div class="feature offline-feature"><h4>Works offline</h4><p>Pages you open are saved for when you have no connection. To save every lesson now:</p>
<p><button type="button" class="btn btn-ghost" data-save-offline>Save every lesson for offline use</button></p><p class="muted offline-status" aria-live="polite"></p></div>
</div>
</main>'''
    write(os.path.join(OUT, 'index.html'), page('Home', body, '', 'home',
                                                desc='PowerShell and sysadmin training in lunch-sized lessons.'))


PRACTICE_SAMPLES = [
    ('Running services', "Get-Service | Where-Object Status -eq 'Running'"),
    ('Top memory users', 'Get-Process | Sort-Object WorkingSet -Descending | Select-Object -First 5 Name, Id, WorkingSet'),
    ('Certificates and expiry', 'Get-ChildItem Cert:\\LocalMachine\\My | Select-Object Subject, NotAfter, HasPrivateKey'),
    ('Files in the lab folder', 'Get-ChildItem C:\\Lab -Recurse -File | Select-Object FullName, Length'),
    ('Variables and strings', "$server = $env:COMPUTERNAME\n\"This is $server\"\n'This is $server'"),
    ('A loop over servers', "$servers = Get-Content C:\\Lab\\servers.txt\nforeach ($server in $servers) {\n    $ok = Test-Connection -ComputerName $server -Count 1 -Quiet\n    \"$server reachable: $ok\"\n}"),
    ('Preview a delete', "Get-ChildItem C:\\Lab\\Logs -Filter *.log |\n    Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-30) } |\n    Remove-Item -WhatIf"),
    ('Same command, different spelling', "Get-Service | Where-Object { $_.Status -eq 'Stopped' }\ngsv | ? Status -eq Stopped"),
]


def build_practice():
    samples = ''.join(f'<li><a href="#" data-try="{esc(code)}">{esc(label)}</a></li>' for label, code in PRACTICE_SAMPLES)
    body = f'''<div class="lab-bar"><div class="crumbs"><a href="index.html">Courses</a> &rsaquo; Practice console</div>
<span class="spacer"></span><a class="btn btn-ghost" href="appendix.html">Commands and terms</a></div>
<main class="lab-main">
<div class="wb-host" data-workbench data-title="Practice console" data-guide-label="Things to try">
<div class="wb-guide-src">
<h2>Practice console</h2>
<p>Type PowerShell in the script pane and press <strong>Run Script</strong> (F5), or <strong>Run Selection</strong> (F8) for just the line
your cursor is on, as in the ISE. You can also type straight into the console pane under it and press Enter. The side pane explains
what each command does.</p>
<p><strong>Things to try</strong> (click one to put it in the script pane, then press Run Script):</p>
<ul>{samples}</ul>
<p><strong>What this is:</strong> a simulation written in JavaScript, not real PowerShell. It pretends to be a lab server called
LAB-WEB01 and runs the commands from the courses, including your own functions, try/catch and script signing. Anything it can't do
gets a note saying to try it on your lab machine.
Changes only touch the pretend server, and <strong>Reset lab</strong> puts it back.</p>
<p><strong>The pretend server has:</strong> <code>C:\\Lab</code> (Logs, Reports, Scripts, Source, servers.txt), <code>C:\\Windows</code>,
<code>C:\\inetpub\\logs</code>; three certificates in <code>Cert:\\LocalMachine\\My</code> (one fine, one expiring soon, one expired)
and a code signing certificate in <code>Cert:\\CurrentUser\\My</code>;
and LAB-WEB01, LAB-WEB02 and LAB-SQL01 answer on the network. Any other name, like LAB-FAKE99, fails like a dead server.</p>
</div>
</div>
</main>'''
    write(os.path.join(OUT, 'practice.html'), page('Practice console', body, '', 'practice', scripts=True,
                                                   desc='Try PowerShell commands in a simulated lab server.', body_class='lab-page'))


def build_labs():
    text = read(os.path.join(CONTENT, 'labs', 'setup.md'))
    body_html = fix_links(md_to_html(text))
    body = f'<main class="wrap"><article class="lesson"><div class="crumbs"><a href="../index.html">Courses</a> &rsaquo; Lab setup</div>{body_html}</article></main>'
    write(os.path.join(OUT, 'labs', 'setup.html'), page('Lab setup', body, '../', 'labs', scripts=True))


def build_assets():
    dst = os.path.join(OUT, 'assets')
    os.makedirs(dst, exist_ok=True)
    for f in ('site.css', 'site.js', 'learn.js', 'noteeditor.js', 'notetemplates.js', 'pssim.js', 'explain.js', 'tryit.js', 'scconsole.js'):
        shutil.copy2(os.path.join(ASSETS, f), os.path.join(dst, f))
    light = HtmlFormatter(style='gruvbox-light').get_style_defs('.highlight')
    dark = HtmlFormatter(style='gruvbox-dark').get_style_defs('.highlight')
    dark_scoped = dark.replace('.highlight', ':root:not([data-theme=light]) .highlight')
    dark_forced = dark.replace('.highlight', ':root[data-theme=dark] .highlight')
    css = ('/* Code colors, generated by Pygments */\n' + light +
           '\n@media (prefers-color-scheme: dark) {\n' + dark_scoped + '\n}\n' + dark_forced + '\n'
           '.highlight, .highlight pre { background: var(--code-bg) !important; }\n')
    write(os.path.join(dst, 'pygments.css'), css)
    # example scripts, for download
    sdir = os.path.join(CONTENT, 'scripts')
    if os.path.isdir(sdir):
        shutil.copytree(sdir, os.path.join(OUT, 'scripts'), dirs_exist_ok=True)
    if os.path.isdir(IMAGES):
        shutil.copytree(IMAGES, os.path.join(OUT, 'images'), dirs_exist_ok=True)
    write(os.path.join(OUT, '.nojekyll'), '')  # tell GitHub Pages to serve files as they are



def build_editor():
    tools = [('bold', '<b>B</b>', 'Bold'), ('italic', '<i>I</i>', 'Italic'), ('underline', '<u>U</u>', 'Underline (Textile only)'),
             ('strike', '<s>S</s>', 'Strikethrough'), ('code', '&lt;/&gt;', 'Inline code'), ('|', '', ''),
             ('h1', 'H1', 'Big heading'), ('h2', 'H2', 'Heading'), ('h3', 'H3', 'Small heading'), ('p', '&para;', 'Plain paragraph'), ('|', '', ''),
             ('ul', '&bull; List', 'Bulleted list'), ('ol', '1. List', 'Numbered list'), ('check', '&#9744; Checklist', 'Make a checklist, or turn the list back into a plain one'),
             ('tick', '&#9745; Tick', 'Tick or untick the checklist item the cursor is on (or click the box)'),
             ('count', '&#931; Count', 'Add a count of ticked and unticked checklist items, with their names, where the cursor is'),
             ('quote', '&ldquo; Quote', 'Quote'), ('pre', '{ } Code block', 'Code or command output block'), ('|', '', ''),
             ('link', 'Link', 'Link'), ('table', '', ''), ('hr', '&mdash;', 'Horizontal line'), ('|', '', ''),
             ('clear', 'Clear format', 'Remove formatting from the selection'), ('undo', '&#8630;', 'Undo'), ('redo', '&#8631;', 'Redo')]
    table_tool = ('<span class="ne-table-wrap"><button type="button" class="ne-btn ne-table-btn" title="Insert a table" aria-label="Insert a table" '
                  'aria-haspopup="true" aria-expanded="false">Table &#9662;</button>'
                  '<span class="ne-grid-pop" hidden><span class="ne-grid" tabindex="0" role="slider" aria-label="Table size: arrow keys pick, Enter inserts"></span>'
                  '<span class="ne-grid-label">1 &times; 1</span>'
                  '<label class="ne-grid-opt"><input type="checkbox" class="ne-grid-header" checked> First row is a header</label></span></span>')

    def tool(k, label, t):
        if k == '|':
            return '<span class="ne-sep"></span>'
        if k == 'table':
            return table_tool
        return f'<button type="button" class="ne-btn" data-ne="{k}" title="{esc(t)}" aria-label="{esc(t)}">{label}</button>'
    bar = ''.join(tool(*x) for x in tools)
    body = f'''<main class="wrap wrap-wide"><article class="lesson ne-page" data-note-editor>
<div class="crumbs"><a href="index.html">Courses</a> &rsaquo; Note editor</div>
<h1>Note editor for Redmine</h1>
<p class="testing-note"><span class="badge test">Ready for testing</span> <span class="muted">This tool hasn&rsquo;t been reviewed yet. Try it and report anything wrong or unclear.</span></p>
<div class="admonition warning"><p class="admonition-title">Keep sensitive data out</p>
<p>This page is static: it doesn&rsquo;t save, store or send anything, and the note is gone when you close the tab. Even so, best practice is not to put sensitive data into it: no passwords, keys, personal data, or controlled or classified information.</p></div>
<p>Two views of one note, side by side. Type Textile or Markdown on the left and see it formatted on the right. Or write on the right like a word processor, or paste from Word, Outlook or a web page, and the code on the left writes itself. The toolbar works in whichever side you&rsquo;re typing in.</p>
<div class="ne-topbar">
<fieldset class="ne-format"><legend>Format</legend>
<label><input type="radio" name="ne-format" value="textile" checked> Textile (Redmine default)</label>
<label><input type="radio" name="ne-format" value="markdown"> Markdown</label></fieldset>
<span class="ne-tpl-wrap"><button type="button" class="btn btn-ghost ne-server-btn" title="Add the server checklist for the next server: Server1 the first time, then Server2, and so on. Use Fill in to swap in the real host names.">+ Server checklist</button>
<span class="ne-table-wrap"><button type="button" class="btn btn-ghost ne-fill-btn" aria-haspopup="true" aria-expanded="false" title="Change every Server1, Server2 and so on to a host name, and every Patch to a KB article, in one step">Fill in &#9662;</button>
<span class="ne-fill-pop" hidden><span class="ne-fill-title">Change every one of these in the note</span><span class="ne-fill-rows"></span>
<span class="ne-fill-hint">Leave a box empty to leave that word as it is. Nothing you type here is kept.</span>
<span class="ne-list-actions"><button type="button" class="btn btn-primary ne-fill-apply">Fill in</button> <button type="button" class="btn btn-ghost ne-fill-cancel">Cancel</button></span></span></span>
<button type="button" class="btn btn-ghost ne-tpl-btn" aria-haspopup="true" aria-expanded="false" title="Start the note from a template">Templates &#9662;</button>
<span class="ne-tpl-menu" role="menu" hidden></span></span>
</div>
<div class="ne-toolbar" role="toolbar" aria-label="Formatting">{bar}</div>
<div class="ne-split">
<section class="ne-pane"><h2 class="ne-pane-title"><span class="ne-code-label">Textile code</span></h2>
<textarea class="ne-out" aria-label="The note as Textile or Markdown code" spellcheck="false" placeholder="h3. Summary&#10;&#10;Type Textile here..."></textarea></section>
<section class="ne-pane"><h2 class="ne-pane-title">Visual</h2>
<div class="ne-area" contenteditable="true" spellcheck="true" role="textbox" aria-multiline="true" aria-label="The note, formatted"><p><br></p></div></section>
</div>
<div class="ne-outbar">
<button type="button" class="btn btn-primary ne-copy">Copy the code</button>
<button type="button" class="btn btn-ghost ne-clear">Clear</button>
<span class="ne-status muted" aria-live="polite"></span></div>
<h2>Tips</h2>
<ul>
<li><strong>Which format?</strong> Redmine uses the text formatting its administrator chose for the whole site, usually Textile. Markdown has no underline, so underlined words come across as plain text there.</li>
<li><strong>Templates:</strong> the Templates menu starts a note for a change, a troubleshooting update or close-out, or an authorized service interruption (ASI). Hover over one to see what it&rsquo;s for, and replace the text in [square brackets].</li>
<li><strong>Checklists:</strong> click a box in the Visual side to tick it, or put the cursor on the item and press Tick. Tick works on the code side too. Textile has no checkbox of its own, so in Textile the boxes are the characters &#9744; and &#9745; at the start of each item, and Redmine shows them just as they look here. In Markdown they&rsquo;re written <code>- [ ]</code> and <code>- [x]</code>. Redmine shows those as real checkboxes from Redmine 5.0 on, when the site uses the CommonMark Markdown formatter; older Markdown shows the brackets as plain text.</li>
<li><strong>Code blocks:</strong> in the Visual side, Enter starts a new line inside the block. Press Enter on an empty last line to leave it.</li>
<li><strong>Server checklist:</strong> each click on + Server checklist adds the full patch checklist for one more server, as Server1, then Server2, and so on. Then Fill in changes every Server1, Server2 and so on to the real host names, and every Patch to the KB article, all at once. Count adds a line with how many items are ticked and which ones aren&rsquo;t, ready for a closing note.</li>
<li><strong>Tables:</strong> the Table button opens a grid. Move over it to pick the size, then click. Arrow keys and Enter work too. In the Visual side, Tab moves to the next cell, and Tab in the last cell adds a row.</li>
<li>The Visual side shows the formatting most notes use. Redmine&rsquo;s own Preview tab is the final word.</li>
</ul>
</article></main>'''
    write(os.path.join(OUT, 'editor.html'), page('Note editor', body, '', 'editor', desc='Write a Redmine note in Textile or Markdown and see it formatted side by side, or the other way round.')
          .replace('<script src="assets/learn.js"></script>', '<script src="assets/learn.js"></script>\n<script src="assets/notetemplates.js"></script>\n<script src="assets/noteeditor.js"></script>'))


# ---------------------------------------------------------------------------
#  Search, cheat sheets, final quizzes and offline support
# ---------------------------------------------------------------------------
CMD_RE = re.compile(r'\b(?:[A-Z][a-z]+)-(?:[A-Z][A-Za-z0-9]+)\b')
CODE_RE = re.compile(r'```(?:powershell|\{\.powershell[^}]*\})\n(.*?)```', re.S)


def sim_descriptions():
    """Descriptions the practice console keeps for its commands, as a fallback."""
    src = read(os.path.join(ASSETS, 'pssim.js'))
    return {m.group(1).lower(): m.group(2).replace("\\'", "'") for m in re.finditer(r"def\('([A-Za-z]+-[A-Za-z0-9]+)', '((?:[^'\\]|\\.)*)'", src)}


def plain(md):
    """Markdown to short plain text, for search snippets."""
    t = re.sub(r'`([^`]*)`', r'\1', md)
    t = re.sub(r'\[([^\]]*)\]\([^)]*\)', r'\1', t)
    t = re.sub(r'[*_#>]', '', t)
    return re.sub(r'\s+', ' ', t).strip()


def lesson_facts(course):
    """Number, title, goal, headings and commands of each lesson in a course."""
    src = os.path.join(CONTENT, course['slug'])
    out = []
    for f in course_lessons(course):
        text = read(os.path.join(src, f))
        num = int(re.search(r'\d+', f).group())
        title = re.sub(r'^(Day|Session) \d+:\s*', '', first_h1(text))
        g = re.search(r'^\*\*Goal:\*\*\s*(.+)$', text, re.M)
        heads = [plain(h) for h in re.findall(r'^#{2,3} (.+)$', text, re.M)
                 if plain(h) not in ('Read', 'Try it', 'Exercise', 'Lab', 'Check yourself', 'Example script', 'Reference solution')]
        cmds, funcs = [], []
        for block in CODE_RE.findall(text):
            cmds += CMD_RE.findall(block)
            funcs += re.findall(r'^\s*function\s+([A-Za-z]+-[A-Za-z0-9]+)', block, re.M)
        out.append(dict(num=num, file=f[:-3] + '.html', title=title, goal=plain(g.group(1)) if g else '', heads=heads, cmds=cmds, funcs=funcs))
    return out


def build_search(ref):
    items = []
    for c in COURSES:
        if not course_lessons(c):
            continue
        unit = c.get('unit', 'Day')
        items.append({'c': c['short'], 't': c['title'], 'u': c['slug'] + '/index.html', 'g': c['desc'], 'h': '', 'k': ''})
        for L in lesson_facts(c):
            items.append({'c': c['short'], 't': f"{unit} {L['num']}: {L['title']}", 'u': f"{c['slug']}/{L['file']}",
                          'g': L['goal'], 'h': ' · '.join(L['heads']), 'k': ' '.join(sorted(set(L['cmds'])))})
        if os.path.exists(os.path.join(CONTENT, c['slug'], 'quiz.json')):
            items.append({'c': c['short'], 't': f"{c['short']} final quiz", 'u': f"{c['slug']}/quiz.html", 'g': 'Ten questions on the whole course, with a certificate when you pass.', 'h': '', 'k': ''})
        if not c.get('lang'):
            items.append({'c': c['short'], 't': f"{c['short']} cheat sheet", 'u': f"{c['slug']}/cheatsheet.html", 'g': 'The commands and ideas of the course on one printable page.', 'h': '', 'k': ''})
    for cmd in ref['commands']:
        items.append({'c': 'Command', 't': cmd['name'], 'u': 'appendix.html', 'g': cmd['desc'], 'h': ' '.join(cmd['aliases']), 'k': cmd['name']})
    for t, d in ref['terms']:
        items.append({'c': 'Term', 't': t, 'u': 'appendix.html', 'g': d, 'h': '', 'k': ''})
    write(os.path.join(OUT, 'assets', 'search-index.js'),
          '/* Generated by build.py: what the search page looks through */\nwindow.PSSearch = ' + json.dumps(items, ensure_ascii=False) + ';\n')
    body = '''<main class="wrap"><article class="lesson search-page"><div class="crumbs"><a href="index.html">Courses</a> &rsaquo; Search</div>
<h1>Search</h1>
<p class="muted">Every lesson, quiz, cheat sheet, command and term on the site. Type a command, an idea or a word, like <em>certificate</em>, <em>Get-WinEvent</em> or <em>restore</em>.</p>
<input id="site-search" class="ref-filter" type="search" placeholder="Search the lessons" autocomplete="off" aria-label="Search the lessons">
<p id="search-count" class="muted" aria-live="polite"></p>
<ol id="search-results" class="search-results"></ol>
</article></main>'''
    write(os.path.join(OUT, 'search.html'), page('Search', body, '', 'search', body_attrs=' data-search-page'))


def build_cheatsheet(course, ref):
    refdesc = {c['name'].lower(): c['desc'] for c in ref['commands']}
    simdesc = SIM_DESC
    unit = course.get('unit', 'Day')
    facts = lesson_facts(course)
    first, count = {}, {}
    for L in facts:
        for c in L['cmds']:
            k = c.lower()
            count[k] = count.get(k, 0) + 1
            if k not in first:
                first[k] = (c, L['num'])
    rows, other = [], []
    for k, (name, num) in sorted(first.items(), key=lambda kv: (kv[1][1], kv[0])):
        d = refdesc.get(k) or simdesc.get(k)
        if d:
            rows.append(f'<tr><td><code>{esc(name)}</code></td><td>{esc(d)}</td><td><a href="day-{num:02d}.html">{unit} {num}</a></td></tr>')
        else:
            other.append(name)
    rows = rows[:70]
    table = (f'<table class="cheat-table"><thead><tr><th>Command</th><th>What it does</th><th>First used</th></tr></thead><tbody>{"".join(rows)}</tbody></table>'
             if rows else '<p class="muted">This course is mostly about judgment and habits rather than commands, so the ideas below are the cheat sheet.</p>')
    built = set()
    for L in facts:
        built.update(L['funcs'])
    other_html = ('<p class="cheat-other"><strong>Functions you build in this course:</strong> ' + ', '.join(f'<code>{esc(o)}</code>' for o in sorted(built)) + '</p>') if built else ''
    ideas = ''.join(f'<li><strong>{unit} {L["num"]}: {esc(L["title"])}.</strong> {esc(L["goal"])}</li>' for L in facts)
    body = f'''<main class="wrap"><article class="lesson cheat-page"><div class="crumbs no-print"><a href="../index.html">Courses</a> &rsaquo; <a href="index.html">{esc(course['short'])}</a> &rsaquo; Cheat sheet</div>
<h1>{esc(course['title'])}: cheat sheet</h1>
<p class="no-print"><button type="button" class="btn btn-primary" data-print>Print this page</button> <span class="muted">Prints without the site's menus. Choose "Save as PDF" in the print window to keep a copy.</span></p>
<p class="print-only muted">{esc(TITLE_NAME)}</p>
<h2>Commands</h2>
{table}
{other_html}
<h2>{unit} by {unit.lower()}</h2>
<ol class="cheat-ideas">{ideas}</ol>
</article></main>'''
    write(os.path.join(OUT, course['slug'], 'cheatsheet.html'),
          page(f"{course['short']} cheat sheet", body, '../', 'courses', body_class='cheat-body'))


def build_quiz(course):
    f = os.path.join(CONTENT, course['slug'], 'quiz.json')
    if not os.path.exists(f):
        return False
    data = json.loads(read(f))
    unit = course.get('unit', 'Day')
    testing = bool(course.get('review'))
    note = ('<p class="testing-note"><span class="badge test">Ready for testing</span> <span class="muted">This quiz hasn&rsquo;t been reviewed yet. '
            'If a question or answer looks wrong, report it.</span></p>') if testing else ''
    qs = []
    import hashlib
    for i, q in enumerate(data['questions']):
        # Mix the options into a fixed order of their own, so the right answer isn't always in the same place.
        order = sorted(range(len(q['o'])), key=lambda j: hashlib.md5((q['q'] + '|' + q['o'][j]).encode()).hexdigest())
        q = dict(q, o=[q['o'][j] for j in order], a=order.index(q['a']))
        opts = ''.join(f'<li><label><input type="radio" name="q{i}" value="{j}"> {inline_md(o)}</label></li>' for j, o in enumerate(q['o']))
        day = q.get('day')
        more = f' <a href="day-{day:02d}.html">Review {unit} {day}</a>' if day else ''
        qs.append(f'<li class="quiz-q" data-answer="{q["a"]}"><p class="quiz-text">{inline_md(q["q"])}</p><ol class="quiz-opts" type="a">{opts}</ol>'
                  f'<div class="quiz-why" hidden><p>{inline_md(q["why"])}{more}</p></div></li>')
    body = f'''<main class="wrap"><article class="lesson quiz-page" data-quiz="{course['slug']}" data-pass="{data.get('pass', 80)}" data-course-title="{esc(course['title'])}">
<div class="crumbs no-print"><a href="../index.html">Courses</a> &rsaquo; <a href="index.html">{esc(course['short'])}</a> &rsaquo; Final quiz</div>
<div class="no-print">
<h1>{esc(course['title'])}: final quiz</h1>
{note}
<p>{len(qs)} questions on the whole course. Answer them all, then check your answers. You need {data.get('pass', 80)} percent to pass, and passing gives you a certificate to print. You can take it as many times as you like.</p>
<form class="quiz-form"><ol class="quiz-list">{''.join(qs)}</ol>
<p><button type="submit" class="btn btn-primary">Check my answers</button></p></form>
<div class="quiz-result" hidden aria-live="polite"></div>
</div>
<div class="certificate" hidden></div>
</article></main>'''
    write(os.path.join(OUT, course['slug'], 'quiz.html'), page(f"{course['short']} final quiz", body, '../', 'courses', body_class='quiz-body'))
    return True


SW_TEMPLATE = r"""/* sw.js - lets PowerShell Academy work without a network connection.
   Generated by build.py. A service worker is a small script the browser runs
   in the background: it can answer page requests from a saved copy. */
var CACHE = 'psa-__VERSION__';
var CORE = __CORE__;
var ALL = __ALL__;

self.addEventListener('install', function (e) {
  // Save the pages every visit needs, then take over straight away.
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(CORE); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  // Remove copies saved by older versions of the site.
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('psa-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // Network first, so you always see the newest lessons when online; the saved copy when not.
  e.respondWith(fetch(req).then(function (res) {
    if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
    return res;
  }).catch(function () {
    return caches.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      var u = new URL(req.url);
      if (/\/$/.test(u.pathname)) return caches.match(u.pathname + 'index.html');
      return caches.match(new URL('index.html', self.registration.scope).href);
    });
  }));
});

self.addEventListener('message', function (e) {
  // "Save every lesson for offline use": fetch everything, a few at a time, and report progress.
  if (!e.data || e.data.type !== 'save-all') return;
  var src = e.source, done = 0, i = 0;
  caches.open(CACHE).then(function (c) {
    function next() {
      if (i >= ALL.length) return Promise.resolve();
      var batch = ALL.slice(i, i + 8); i += 8;
      return Promise.all(batch.map(function (u) { return c.add(u).catch(function () {}); })).then(function () {
        done += batch.length; if (src) src.postMessage({ type: 'save-progress', done: Math.min(done, ALL.length), total: ALL.length });
        return next();
      });
    }
    return next();
  }).then(function () { if (src) src.postMessage({ type: 'save-done', total: ALL.length }); });
});
"""


def build_offline():
    files = []
    for d, _, fs in os.walk(OUT):
        for f in fs:
            p = os.path.relpath(os.path.join(d, f), OUT).replace(os.sep, '/')
            if p in ('sw.js', '.nojekyll'):
                continue
            files.append(p)
    files.sort()
    core = ['./', 'index.html', 'practice.html', 'appendix.html', 'search.html'] + [p for p in files if p.startswith('assets/')]
    import hashlib
    h = hashlib.sha1()
    for p in files:
        with open(os.path.join(OUT, p), 'rb') as fh:
            h.update(p.encode() + fh.read())
    js = (SW_TEMPLATE.replace('__VERSION__', h.hexdigest()[:10]).replace('__CORE__', json.dumps(core))
          .replace('__ALL__', json.dumps(files)))
    write(os.path.join(OUT, 'sw.js'), js)


def main():
    if os.path.isdir(OUT):
        # Only ever remove our own generated output folder.
        shutil.rmtree(OUT)
    os.makedirs(OUT)
    build_assets()
    LAB_PLANS.update(load_lab_plans())
    SIM_DESC.update(sim_descriptions())
    ref = load_reference()
    write(os.path.join(OUT, 'assets', 'psref.js'),
          '/* Generated from content/appendix/reference.json by build.py */\nwindow.PSRef = ' + json.dumps(ref, ensure_ascii=False) + ';\n')
    build_appendix(ref)
    build_home()
    build_practice()
    build_labs()
    for c in COURSES:
        if c['status'] == 'live' or course_lessons(c):
            build_live(c)
            if c.get('console'):
                build_console_page(c)
            build_quiz(c)
            if not c.get('lang'):
                build_cheatsheet(c, ref)
        else:
            build_wip(c)
    build_search(ref)
    build_editor()
    build_offline()   # last: it lists every file the site has
    count = sum(len(files) for _, _, files in os.walk(OUT))
    print('Built %d files into %s' % (count, OUT))


if __name__ == '__main__':
    main()
