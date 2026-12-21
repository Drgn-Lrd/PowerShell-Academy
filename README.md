# PowerShell Academy

Free, lunch-sized lessons on PowerShell, Windows server administration and AI in your workflow, by Drgn_Lrd. Every example uses made-up servers, so you can follow along on a lab machine.

**The site:** https://drgn-lrd.github.io/PowerShell-Academy/

## What's in this repository

| Where | What it is |
| --- | --- |
| The top folder | The finished website that GitHub Pages serves. Don't edit these pages by hand: they're rebuilt from `source/`. |
| `source/content/` | The lessons, written in Markdown. This is what you edit. |
| `source/build.py` | The script that turns the lessons into web pages. |
| `source/assets/` | The site's styles and JavaScript (theme, practice console, quizzes, search, note editor). |
| `.github/workflows/build-site.yml` | The GitHub Actions workflow that runs `build.py` for you. |

## Fixing a lesson on github.com

1. Open the lesson in `source/content/<course>/day-NN.md` and click the pencil icon.
2. Make the change and click **Commit changes**.
3. Open the **Actions** tab: a run called "Build the site" starts. When it shows a green tick, it has committed the rebuilt pages, and GitHub Pages updates the site a minute or so later.

If a run fails, click it to see which step failed and why. The lesson's example scripts (`source/content/scripts/`) and guided lab steps (`source/content/<course>/labs.json`) are separate files, so a change to a lesson's example code may need the matching script updated too.

## Building on your own machine

```
cd source
python -m pip install -r requirements.txt
python build.py
```

The pages land in `source/docs/`. Copying them to the top folder and pushing works exactly like before; the workflow just does it for you.

## License

Everything in this repository, the lessons and the code, is released under the MIT License. See `LICENSE`.
