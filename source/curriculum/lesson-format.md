# Lesson format and site layout

## PowerShell lesson pages

1. **Goal:** one sentence on what you'll be able to do.
2. **Read:** about 15 minutes of explanation, with short command examples.
3. **Try it:** a few commands to run as you read.
4. **Example script:** a complete, heavily commented script, written so someone new can read it top to bottom.
5. **Lab:** 20 to 30 minutes on a lab machine, never production. Labs include reading and rewriting code written in other styles.
6. **Check yourself:** three or four short questions, answers hidden until clicked.

Boxes: **Automate it**, **More than one way** (genuinely different tools or approaches to the same result), **Same command, different spelling** (aliases and short forms to recognize when reading) and **Security**. No ticketing content.

## Sysadmin lesson pages

The same parts, plus:

- **Three ways:** the click way, the command way and the at-scale way, where the job allows.
- **Ticket it:** the ticket note, attachments and search terms you'd leave for that lab.

Boxes: **Automate it**, **Three ways**, **Ticket it**, **Name it** and **Security**.

## Content rules

- Generic to the products only: no employer, internal hostnames, IP addresses, domain names or ticket numbers.
- Example server names are obviously fake, like `LAB-WEB01` and `LAB-SQL01`.
- Never state how many servers the real environment has.
- No passwords, keys or real thumbprints in any example.

## Site layout (for the later build)

Suggested tool: MkDocs with the Material theme, published with GitHub Pages. It turns Markdown into a searchable site with callout boxes, copy buttons on code and dark mode, and it builds from plain files in the repo.

```
course-site/
  mkdocs.yml
  docs/
    index.md                  # home: the courses and the three habits
    powershell-1/             # day-01.md ... day-20.md
    powershell-2/
    powershell-3/
    sysadmin/
    ai-workflow/              # session-1.md ... session-7.md
    labs/                     # lab setup guide and sample files
    scripts/                  # commented example scripts, one per lesson
  curriculum/                 # these planning files
```
