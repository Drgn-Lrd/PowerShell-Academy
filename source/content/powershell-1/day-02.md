# Day 2: Setting up safely

**Goal:** know which PowerShell you're running, pick an editor, and know when you're running as administrator.

**Time:** about 15 minutes reading, 20 minutes lab.

## Read

### Two PowerShells

There are two versions you'll meet, and they install side by side.

| | Windows PowerShell 5.1 | PowerShell 7 |
| --- | --- | --- |
| Program name | `powershell.exe` | `pwsh.exe` |
| Comes with Windows Server 2022 | Yes | No, installed separately |
| Still getting new features | No, only fixes | Yes |
| Works with every Windows admin module | Yes | Most, not all |

This course uses **Windows PowerShell 5.1** because it's on every Windows Server 2022 machine already. When PowerShell 7 does something differently, the lesson says so.

### Where you type

Day 1 introduced the console and the ISE. Here's how the three main places compare.

- **The console:** the plain blue (5.1) or black (7) window. Fine for quick commands.
- **Windows PowerShell ISE:** built into Windows. It has a script pane on top and a console below, and you run a script with **F5**. It only works with 5.1 and isn't getting new features, but it's always there.
- **Visual Studio Code:** a free editor. With the PowerShell extension it colors your code, catches mistakes as you type and works with both versions. Install it only if your organization allows it.

### Administrator or not

Some commands need administrator rights, like installing a feature or stopping a system service. Most commands, like reading service status, don't.

Run as yourself by default. Open an elevated window (right-click, **Run as administrator**) only when a task needs it, and close it when you're done. An elevated window says **Administrator:** in its title bar.

!!! warning "Security"
    An elevated window can change anything on the machine. A typo in a normal window gets "Access denied". The same typo in an elevated window gets done. Least privilege means using only the rights a task needs.

### Typing less: Tab and Ctrl+Space

You rarely need to type a whole command name, parameter or path. Two keys finish them for you, in different ways:

- **Tab** fills in the first match. Press it again for the next match, and **Shift+Tab** to go back. Type `Get-Ser` and press Tab: you get `Get-Service`.
- **Ctrl+Space** shows a menu of every match at once, and you pick one with the arrow keys. In the console this comes from PSReadLine; in the ISE and VS Code it's the IntelliSense list, which also pops up on its own as you type.

Both work for commands, parameters (type `-` then the key), and file paths.

!!! note "More than one way"
    Tab and Ctrl+Space get you to the same finished command, but they work differently. Tab is fast when you roughly know the name. Ctrl+Space is better when you don't, because you see every choice at once. Try both and use whichever suits the moment.

### Labs stay in the lab

Every lab in this course runs on a lab machine. Even a "read-only" command can be heavy on a busy server, and a copied command from a lab can do real damage on production. If you're ever unsure which machine a window is connected to, run `hostname`.

## Try it

```powershell
# Which version am I running? Look at PSVersion and PSEdition.
$PSVersionTable

# Which machine is this window on?
hostname

# Am I running as administrator? True or False.
([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
```

That last line is long and ugly. You don't need to understand it yet. It's a good example of something you'd save in a script instead of typing.

## Example script

```powershell
<#
    Day 2 example: "Where am I?" check.

    Run this at the start of any session to confirm:
      - which machine you're on
      - which PowerShell you're running
      - whether you're elevated (administrator)
#>

# Machine name, from an environment variable Windows always sets.
$computer = $env:COMPUTERNAME

# Version details live in the built-in $PSVersionTable variable.
$version = $PSVersionTable.PSVersion
$edition = $PSVersionTable.PSEdition    # 'Desktop' means 5.1, 'Core' means 7

# Work out whether this session is elevated.
# Step 1: get the identity of whoever is running this window.
$identity  = [Security.Principal.WindowsIdentity]::GetCurrent()
# Step 2: wrap it so we can ask about group membership.
$principal = New-Object Security.Principal.WindowsPrincipal($identity)
# Step 3: ask "is this the built-in Administrator role?"
$isAdmin   = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

# Report it all in one tidy block.
Write-Output "Machine:     $computer"
Write-Output "PowerShell:  $version ($edition)"
Write-Output "Elevated:    $isAdmin"

# A friendly warning if elevated, as a reminder to be careful.
if ($isAdmin) {
    Write-Warning 'This window is running as administrator. Double-check every command.'
}
```

!!! note "More than one way"
    You'll see this check written other ways in other people's scripts. The shortest is a line at the very top of a script:

    ```powershell
    #Requires -RunAsAdministrator
    ```

    It looks like a comment, but PowerShell reads it and refuses to run the script unless the window is elevated. The long version in the example lets the script decide what to do instead of just stopping.

## Lab

1. Open **Windows PowerShell** (console) and run `$PSVersionTable`. Note the PSVersion.
2. Open **Windows PowerShell ISE**. Run `$PSVersionTable` in its lower pane. Is it the same version?
3. If PowerShell 7 is installed, open it and compare. If not, note that it isn't installed. Don't install it unless your organization allows it.
4. Paste the example script into the ISE script pane, save it as `C:\Lab\Scripts\Where-AmI.ps1`, and press **F5**.
5. Open the ISE again with **Run as administrator** and run the script. Watch the warning appear.
6. In the console, type `Get-Ch` and press Tab a few times, then Shift+Tab. Then type `Get-Ch` and press Ctrl+Space instead. Do the same after `Get-ChildItem -` to see the parameters.
7. Optional: if your organization allows VS Code, install it with the PowerShell extension and open your script there.

## Check yourself

1. Which program is Windows PowerShell 5.1, and which is PowerShell 7?

    ??? question "Answer"
        `powershell.exe` is 5.1. `pwsh.exe` is 7.

2. How can you tell a window is elevated just by looking at it?

    ??? question "Answer"
        The title bar starts with **Administrator:**.

3. Why open an elevated window only when you need one?

    ??? question "Answer"
        Least privilege. A mistake in a normal window is usually blocked. The same mistake in an elevated window goes through.
