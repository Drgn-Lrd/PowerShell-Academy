# Day 1: Why PowerShell, and why automate

**Goal:** To know what PowerShell is, find your way around the console, the ISE and the terminal, and see why doing a job with a command beats doing it by hand.

**Time:** about 20 minutes reading, 20 minutes lab.

## Read

PowerShell is two things at once. It's a **shell**, a window where you type commands and see results, like the old Command Prompt. It's also a **scripting language**, so you can save those commands in a file and run them again tomorrow, on fifty servers, exactly the same way.

The big difference from older shells is that PowerShell commands hand back **objects**, not lines of text. When you ask for a list of services, you don't get a block of words to squint at. You get a list of service objects, and each one knows its name, its status and how it starts. That makes it easy to sort, filter and report on them. You'll see why that matters on Day 6.

### Meet your tools: the terminal, the console and the ISE

Three words get mixed up a lot, so here's what each one means.

- The **terminal** is the window you type into. On Windows Server 2022 that's the classic console window. **Windows Terminal** is a newer terminal app with tabs; it comes with Windows 11 and can be added to servers, but you don't need it for this course.
- The **shell** is the program running inside that window and reading what you type. It might be the old Command Prompt (`cmd.exe`) or PowerShell. The prompt tells you which: `C:\>` is Command Prompt, `PS C:\>` is PowerShell.
- **PowerShell** is the shell you'll use. Windows PowerShell 5.1 is built into every Windows Server 2022 machine; Day 2 covers the newer PowerShell 7.

#### The PowerShell console

<figure class="shot shot-pending" data-shot="day01-console.png">
<div class="shot-box" role="img" aria-label="The Windows PowerShell 5.1 console: a blue window showing the version banner and a PS C:\&gt; prompt"><span class="shot-label">Screenshot coming</span><span class="shot-what">The Windows PowerShell 5.1 console</span></div>
<figcaption>The Windows PowerShell 5.1 console. The PS at the start of the prompt tells you it's PowerShell, not Command Prompt.</figcaption>
</figure>

Open the Start menu, type **PowerShell** and pick **Windows PowerShell**. You get a blue window with a prompt like `PS C:\Users\you>`. Type a command, press **Enter**, and it runs straight away. The console is quick for one-off commands, but nothing you type there is saved.

To run as an administrator, right-click **Windows PowerShell** and pick **Run as administrator**. The title bar then starts with **Administrator:**. Day 2 explains when you need that, and why not to by default.

To check which PowerShell you're in, type `$PSVersionTable.PSVersion` and press Enter. `Get-Host` shows the version too, along with the name of the program you typed it in, like ConsoleHost or Windows PowerShell ISE Host.

#### Windows Terminal

**Windows Terminal** is a newer window for the same shells. Its main advantage is tabs: one window can hold several sessions side by side, each running a different shell.

The **+** button opens a new tab with your default shell. The small **arrow** next to it opens the menu in the picture below, which adds the rest:

| Menu item | What it does |
| --- | --- |
| **Windows PowerShell** (Ctrl+Shift+1) | A new tab running Windows PowerShell 5.1, the same shell as the console. |
| **Command Prompt** (Ctrl+Shift+2) | A new tab running the old `cmd.exe`, for older tools and batch files. |
| **Azure Cloud Shell** (Ctrl+Shift+3) | A shell in Microsoft's cloud. It doesn't reach your servers, so you won't use it here. |
| **Settings** (Ctrl+,) | Pick the default shell, the start folder, fonts and colors. |
| **Command palette** (Ctrl+Shift+P) | Search every Terminal action by name, like *split pane* or *rename tab*. |

Each entry in the list is a **profile**. If PowerShell 7 is installed, it adds its own profile to the list. Holding **Alt** while you pick a profile opens it as a split pane in the current tab instead of a new tab.

<figure class="shot shot-pending" data-shot="day01-terminal.png">
<div class="shot-box" role="img" aria-label="Windows Terminal with a Windows PowerShell tab open and the new-tab menu listing Windows PowerShell, Command Prompt and Azure Cloud Shell"><span class="shot-label">Screenshot coming</span><span class="shot-what">Windows Terminal with a Windows PowerShell tab open</span></div>
<figcaption>Windows Terminal with its new-tab menu open: a profile for each shell (Windows PowerShell, Command Prompt, Azure Cloud Shell), then Settings and the Command palette, each with its shortcut.</figcaption>
</figure>

#### The PowerShell ISE

The **Windows PowerShell ISE** (Integrated Scripting Environment) is also built into Windows. Open it from the Start menu (type **ISE**), or type `ise` in a PowerShell window. It's where many Windows admins do most of their PowerShell work, so this course leans on it. It has three parts:

<figure class="shot shot-pending" data-shot="day01-ise.png">
<div class="shot-box" role="img" aria-label="The Windows PowerShell ISE: an empty script pane on top, a blue console pane with a PS C:\&gt; prompt below, and the Commands add-on listing commands on the right"><span class="shot-label">Screenshot coming</span><span class="shot-what">The Windows PowerShell ISE with the script pane on top, the console pane below and the Commands add-on on the right</span></div>
<figcaption>The Windows PowerShell ISE set up the way this course uses it: the script pane on top (Untitled1.ps1), the blue console pane underneath, and the Commands add-on on the right, listing every command you can search and run.</figcaption>
</figure>

| Part | Where | What it's for |
| --- | --- | --- |
| **Script pane** | Top | Write and save scripts (`.ps1` files). **Enter** just starts a new line: nothing runs until you run it. |
| **Console pane** | Bottom | A PowerShell prompt, like the console. Commands typed here run when you press Enter, and a script's output shows here. |
| **Commands add-on** | Right side | Search for a command, fill in its parameters in a form, then insert or run it. Day 3 covers it. |

**Make sure all three parts are showing.** The ISE remembers its layout, so on a server someone else set up you may only see the console. Two settings bring everything back:

- **View > Show Script Pane** (or **Ctrl+R**) shows the script pane. The three layout buttons at the right end of the toolbar put it on top, on the right, or full size. *Top* matches the picture.
- **View > Show Command Add-on** shows the Commands add-on. Type part of a name in its **Name** box to filter the list, like `service`.

If a pane is there but squeezed, drag the bar between the panes to resize it.

The keys you'll use most in the ISE:

| Key | What it does |
| --- | --- |
| **F5** | Run the whole script in the script pane |
| **F8** | Run only the selected text, or the line the cursor is on |
| **Ctrl+Space** | Show the list of matching commands, parameters or paths (IntelliSense) |
| **Ctrl+S** | Save the script |

The ISE only works with Windows PowerShell 5.1 and isn't getting new features. Microsoft points new work toward Visual Studio Code, which Day 2 mentions. The ISE is still on every server, though, and it's a comfortable place to learn.

!!! tip "The Try it panes on this site"
    Every **Try it yourself** button opens a practice pane laid out like the ISE: a script pane on top with **Run Script** (F5) and **Run Selection** (F8) above it, a console pane underneath where you can also type at the prompt, and a side pane that explains what your code does. It's a simulation of a lab server, not real PowerShell, so nothing you do there touches a real machine.

### The cost of doing it by hand

Think about a job you've done more than once: checking a setting on every server, copying files to several machines, or pasting the same value into several config files. Doing it by hand has three hidden costs.

1. **Time.** Each server takes a few minutes. Multiply by every server, every month.
2. **Typos.** People mistype long values. A 40-character certificate thumbprint pasted by hand into several config files only needs one wrong character to take a site down.
3. **Forgotten servers.** When the list lives in your head, one gets missed, and nobody knows until something breaks.

A command doesn't get tired, doesn't mistype, and runs against every name on the list you give it.

### More than one way

Most jobs can be done more than one way, even without leaving PowerShell. Moving a file, for example:

- `Move-Item`, the PowerShell command
- `move` from the old Command Prompt (`cmd /c move`), which you'll still find in older scripts
- `robocopy` with its move option, for big jobs that need retries and a log
- `Get-ChildItem` piped to `Move-Item`, to move many files picked by a rule

Each one has a job it's best at, and a well-rounded admin knows the options. Boxes marked **More than one way** show them as you go.

### Same way, different spelling

Aliases and shortcuts aren't a different way. They're the **same** way written differently. These three lines are all the same command:

```powershell
Get-Service | Where-Object { $_.Status -eq 'Running' }
Get-Service | Where-Object Status -eq 'Running'
gsv | ? Status -eq Running
```

You'll write in one clear style, but you'll **read** scripts written in every style. Boxes marked **Same command, different spelling** show the short forms, so you can recognize them even if you'd need to look them up to write them.

## Try it

Open **Windows PowerShell** from the Start menu and type each line, then press Enter.

```powershell
# What date and time does this machine think it is?
Get-Date

# Every service on this machine, with its status
Get-Service

# Just one service, by name
Get-Service -Name Spooler

# Only the running services, then count them
Get-Service | Where-Object Status -eq 'Running' | Measure-Object
```

Don't worry about understanding every part yet. Notice that each command reads almost like English: *get the date*, *get the services*.

## Example script

This is the kind of script you'll be able to read, and write, by the end of the month. Read the comments (the lines starting with `#`) from top to bottom.

```powershell
<#
    Day 1 example: a quick health check of THIS machine.

    It answers three questions:
      1. What's this machine called?
      2. How long since it last restarted?
      3. Are any services set to start automatically, but stopped?

    It only READS information. It changes nothing.
#>

# $env:COMPUTERNAME holds this machine's name.
# Write-Output sends text to the screen.
Write-Output "Health check for $env:COMPUTERNAME"

# Ask Windows for operating system details.
# Get-CimInstance reads management information. Win32_OperatingSystem is the "class" holding OS facts.
$os = Get-CimInstance -ClassName Win32_OperatingSystem

# Subtracting the last boot time from now gives how long it has been running.
$uptime = (Get-Date) - $os.LastBootUpTime
Write-Output "Up for $($uptime.Days) days and $($uptime.Hours) hours"

# Find services that SHOULD be running (StartType Automatic) but AREN'T (Status Stopped).
# Where-Object keeps only the items that match the test inside the { }.
$problems = Get-Service | Where-Object { $_.StartType -eq 'Automatic' -and $_.Status -eq 'Stopped' }

# Show them, or say all is well.
if ($problems) {
    Write-Output 'Automatic services that are stopped:'
    $problems | Select-Object Name, DisplayName
} else {
    Write-Output 'All automatic services are running.'
}
```

!!! note "More than one way"
    A few automatic services, like some update services, stop on their own once their work is done. A stopped automatic service isn't always a problem. It's a list of things to look at, not a list of things to fix.

## Lab

On your lab machine:

1. **Find your tools.** Open the PowerShell console from the Start menu and check the prompt starts with `PS`. Then open the ISE and find the script pane, the console pane and the Commands add-on (if the add-on is hidden, open **View, Show Command Add-on**).
1. **By hand.** Start a timer. Open `services.msc`. Write down the Status of these three services: Print Spooler, Windows Update and Windows Time. Stop the timer.
2. **With a command.** Start the timer again. In PowerShell, run:
    ```powershell
    Get-Service -Name Spooler, wuauserv, W32Time
    ```
    Stop the timer.
3. Compare the two times. Now picture doing step 1 on every server you look after.
4. Copy the example script into the ISE (Start menu, **Windows PowerShell ISE**), press **F5** to run it, and read what it reports.

## Check yourself

1. What's the main difference between PowerShell output and Command Prompt output?

    ??? question "Answer"
        PowerShell commands hand back objects with properties you can sort and filter. The Command Prompt hands back plain text.

2. Name the three hidden costs of doing a job by hand.

    ??? question "Answer"
        Time, typos and forgotten servers.

3. Is using the alias `?` instead of `Where-Object` a different way of doing the job?

    ??? question "Answer"
        No. It's the same command, just spelled differently. A different way would be a different tool or approach, like `robocopy` instead of `Move-Item`.
