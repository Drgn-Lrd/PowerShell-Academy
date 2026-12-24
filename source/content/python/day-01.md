# Day 1: Why Python, and setting it up on Windows

**Goal:** install Python 3 on a lab machine, check which version you're running, use the interactive prompt, and run your first script from a file.

**Time:** about 20 minutes reading, 20 minutes lab.

## Read

### What Python is, and why an admin might want it

**Python** is a general-purpose programming language that's easy to read and runs almost everywhere: Windows, Linux, network appliances, cloud services. Where PowerShell is built around Windows and objects, Python is built around a huge standard library and a very large community. You'll meet it when:

- a vendor tool, monitoring check or automation platform expects Python scripts;
- you work with Linux servers, network gear or cloud APIs, where Python is the common language;
- you want to read or fix a script a colleague or a project online already wrote in Python.

You don't have to choose. Most admins who know both use PowerShell for Windows management and Python for cross-platform jobs, data wrangling and anything a vendor ships in Python. The lessons point out where the two differ.

### Getting Python on Windows

Python doesn't come with Windows. Get it from **python.org** or from your organization's approved software source, never from a random download site.

- **The Python install manager** is python.org's current way to install Python on Windows. It installs and updates Python versions and gives you three commands: `py` to manage and run versions, and `python` and `python3` to run the default one.
- **The traditional installer** (a `.exe` for one version) is being phased out, but you'll still see it on older machines and in older guides.
- **The Microsoft Store** listing installs the same install manager.

After installing, open a new terminal and check:

```bat
py --version
python --version
py list
```

`py list` shows every Python version installed. With the install manager, `py install 3.14` adds a version and `py uninstall 3.14` removes one.

!!! warning "Security"
    Install Python only from python.org or your approved source, on a lab machine first. At work, ask before installing anything on a server: Python is a full programming language, and many organizations control where it may run.

!!! tip "Coming from PowerShell"
    `py` is to Python roughly what `pwsh` and `powershell` are to PowerShell: the program that runs your scripts. `$PSVersionTable` becomes `python --version`.

### The interactive prompt

Type `python` (or `py`) on its own and you get the **REPL** (read, evaluate, print, loop), with a `>>>` prompt:

```pycon
>>> 2 + 2
4
>>> 120 * 1024
122880
>>> "lab-web01".upper()
'LAB-WEB01'
>>> exit()
```

It's the quickest way to try a line or check what something does. Type `exit()` or press Ctrl+Z then Enter to leave. `help(str)` shows help for a type, and `help()` on its own starts an interactive help system.

### Running a script

A Python script is a plain text file ending in `.py`. Save this as `hello.py` in `C:\Lab\Python`:

```python
# hello.py - the first script
print("Hello from Python")
print("2 + 2 is", 2 + 2)
```

Run it from a terminal in that folder:

```bat
cd C:\Lab\Python
py hello.py
```

Python reads the file top to bottom and runs each line. A line starting with `#` is a comment, ignored by Python.

### An editor: VS Code

Notepad works, but an editor that understands Python makes life easier. **Visual Studio Code** with Microsoft's **Python** extension gives you colors, completion, error underlines and a Run button. Install both from approved sources. In VS Code, open the `C:\Lab\Python` folder, open `hello.py`, and press the Run button at the top right.

!!! note "More than one way"
    You can run a script with `py hello.py`, `python hello.py`, the Run button in VS Code, or by double-clicking the file (which opens a window that closes as soon as the script ends, so it's useful only for scripts that wait for input). Running from a terminal is the habit to build: you see every message and error.

### Indentation matters

Python uses indentation, not braces, to group lines. You'll see it from Day 4 on. Use 4 spaces per level (VS Code does this for you), and never mix tabs and spaces.

## Try it

In a terminal on your lab machine:

```bat
py --version
python -c "print('Python works:', 6 * 7)"
python
```

Then at the `>>>` prompt:

```pycon
>>> name = "LAB-WEB01"
>>> name.lower()
'lab-web01'
>>> len(name)
9
>>> exit()
```

## Example

A first useful script: where Python is, which version, and which computer it's running on. `import` loads a module from Python's standard library; `sys` and `platform` come with every Python.

```python
# about.py - which Python is this, and where is it running?
import platform  # facts about the computer and operating system
import sys       # facts about this Python itself

print("Python version:", platform.python_version())
print("Python program:", sys.executable)
print("Computer name: ", platform.node())
print("Windows:       ", platform.platform())
```

Run it with `py about.py`. `sys.executable` is worth remembering: when two Pythons are installed, it tells you which one ran your script.

## Lab

Use a lab machine, never production.

1. Install Python 3 from python.org or your approved source.
2. Check the version with `py --version` and `python --version`. Do they agree? What does `py list` show?
3. Start the REPL, work out how many bytes are in 2 GB (`2 * 1024 ** 3`), and leave it.
4. Make `C:\Lab\Python`, save `hello.py` and `about.py` there, and run both from a terminal.
5. Install VS Code and the Python extension, open the folder, and run `about.py` with the Run button.
6. Break `hello.py` on purpose by deleting one closing bracket, run it, and read the error. Which line does Python point to?

## Check yourself

1. How do you check which Python versions are installed with the install manager?

    ??? question "Answer"
        `py list`. `py --version` and `python --version` show the default one.

2. What's the REPL, and how do you leave it?

    ??? question "Answer"
        The interactive `>>>` prompt that runs one line at a time. Leave with `exit()` or Ctrl+Z then Enter.

3. What does `sys.executable` tell you?

    ??? question "Answer"
        The full path of the Python program that is running the script, useful when more than one Python is installed.

4. How does Python know which lines belong together in a block?

    ??? question "Answer"
        By indentation: lines indented the same amount under a line ending in `:` form a block. Use 4 spaces.
