# Session 4: Windows Terminal and VS Code

**Goal:** set up the tools that replace the ISE for PowerShell 7: Windows Terminal for working at the prompt, and VS Code with the PowerShell extension for writing and debugging scripts, with the ISE keys you already know.

**Time:** about 40 minutes, including the exercise.

## Read

### The ISE isn't going away, but it isn't coming along

The PowerShell ISE is still part of Windows and still works for Windows PowerShell 5.1. It doesn't support PowerShell 7 and won't get new features. So as scripts move to 7, the editor moves too. You can keep using the ISE for 5.1 scripts while you learn the new tools.

### Windows Terminal

Windows Terminal is a host for shells: one window with tabs and split panes, each running whatever you like.

- **Profiles:** one per shell: Windows PowerShell, PowerShell 7, Command Prompt, and SSH sessions you set up. PowerShell 7 adds its own profile when it's installed.
- **Tabs and panes:** `Ctrl+Shift+T` opens a tab; `Alt+Shift+Plus` and `Alt+Shift+Minus` split the pane; `Alt+Arrow` moves between panes. Two servers side by side, or a log and a prompt.
- **Default profile:** Settings > Startup picks which shell opens first. Set it to the one you use most.
- **Run as administrator:** right-click a profile in the drop-down, or set a profile to always run elevated, and give it a different color so you can always tell which window is elevated.

Windows Terminal is the default terminal on current Windows desktops. On servers it often isn't installed; get it through the approved software process like anything else.

### VS Code and the PowerShell extension

Visual Studio Code is a free code editor; the **PowerShell extension** from Microsoft turns it into the successor to the ISE. It works with Windows PowerShell 5.1 and PowerShell 7, and you choose which one runs your script.

| In the ISE | In VS Code |
| --- | --- |
| Script pane and console | Editor and the **PowerShell Extension** terminal |
| F5: run script | F5: run (or debug) script |
| F8: run selection | F8: run selection |
| F9: toggle breakpoint | F9: toggle breakpoint |
| F10 / F11: step over / into | F10 / F11: step over / into |
| Show-Command, IntelliSense | IntelliSense, plus parameter hints and help on hover |
| Nothing like it | PSScriptAnalyzer warnings as you type, formatting (`Shift+Alt+F`), Git, search across files |

Two settings make it feel familiar:

- **ISE Mode:** press `Ctrl+Shift+P`, type *ISE Mode*, and choose *PowerShell: Enable ISE Mode*. It sets the keys, layout and colors close to the ISE.
- **Session picker:** click the PowerShell version shown in the status bar at the bottom (or run *PowerShell: Show Session Menu*) to switch between Windows PowerShell 5.1 and PowerShell 7 for this window.

### Debugging

The debugger is the biggest reason to switch, and it's more than the ISE had:

- **Breakpoints:** click left of a line number or press F9. Right-click one to make it conditional, like "stop only when `$server -eq 'LAB-WEB02'`".
- **Variables pane:** every variable and its value while stopped, with objects you can open up.
- **Watch:** an expression you want to see at every step, like `$results.Count`.
- **Debug console:** run any command in the script's current state while stopped.

### Analyzer and formatting

The extension runs PSScriptAnalyzer as you type: it underlines aliases in scripts, unused variables, `Write-Host` where output belongs, and commands that don't exist. Treat the warnings like a reviewer's comments. `Shift+Alt+F` formats the file to one consistent style, which makes reviews of real changes easier.

!!! warning "Security"
    VS Code extensions are code that runs with your account. Install only approved extensions, from the approved source (on a closed network, usually as an offline `.vsix` file). Don't turn on Settings Sync or sign in with a personal account on a government network unless it's allowed, and never open scripts with secrets in them in an AI extension (the AI course says why).

!!! success "Name it"
    VS Code's search across files (`Ctrl+Shift+F`) makes it easy to find every script that names a server. When a server is renamed or retired, search for its exact name, not just the group it was in.

## Try it

The lab console here is a simulated 5.1 prompt, so this session's practice is on your own machine. What you can check here: which host you're in, which is what VS Code's session picker changes.

```powershell
$Host.Name
$PSVersionTable.PSVersion
```

In the ISE `$Host.Name` says `Windows PowerShell ISE Host`; in VS Code's PowerShell terminal it says `Visual Studio Code Host`; in Windows Terminal or a plain console it's `ConsoleHost`. A script that relies on the ISE (its `$psISE` object, say) should check first:

```powershell
if ($Host.Name -eq 'Windows PowerShell ISE Host') { 'In the ISE' } else { 'Not in the ISE' }
```

## Exercise

On your lab VM:

1. In Windows Terminal, open a Windows PowerShell tab and a PowerShell 7 tab, then split one tab into two panes. Set your default profile.
2. Install VS Code and the PowerShell extension through the approved process. Turn on ISE Mode.
3. Open one of the course's example scripts. Switch the session between 5.1 and 7 with the session picker, and run it in each with F5.
4. Set a breakpoint inside a loop, run with F5, and step through with F10. Look at the Variables pane, add a Watch, and run a command in the debug console while stopped.
5. Make the breakpoint conditional so it stops only for one server name.
6. Read every PSScriptAnalyzer warning in the script. Fix one, and write down one you'd leave and why.

## Check yourself

1. Does the ISE support PowerShell 7?

    ??? question "Answer"
        No. It still works for Windows PowerShell 5.1, but not PowerShell 7.

2. How do you make VS Code behave like the ISE?

    ??? question "Answer"
        Ctrl+Shift+P, then PowerShell: Enable ISE Mode.

3. How do you choose between 5.1 and 7 for a script in VS Code?

    ??? question "Answer"
        With the session picker: the PowerShell version in the status bar, or PowerShell: Show Session Menu.

4. What does a conditional breakpoint do?

    ??? question "Answer"
        It stops only when its condition is true, like one particular server in a loop.
