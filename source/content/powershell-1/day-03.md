# Day 3: Commands are verbs and nouns

**Goal:** find the command you need without searching the web.

**Time:** about 15 minutes reading, 20 minutes lab.

## Read

### Verb-Noun

PowerShell commands, called **cmdlets** (say "command-lets"), are named *Verb-Noun*:

- `Get-Service`: get services
- `Stop-Process`: stop a process
- `New-Item`: make a new item, like a file or folder
- `Restart-Computer`: you can guess

The verb says what happens. The noun says what it happens to. Once you know that, you can often guess a command's name.

The verbs come from an approved list, so the same word means the same thing everywhere. `Get` only reads. `Set` changes. `Remove` deletes. See the full list with `Get-Verb`.

!!! warning "Security"
    The verb is your first warning sign. `Get-` commands read. `Set-`, `Remove-`, `Stop-`, `Restart-`, `Clear-` and `Disable-` commands change things. Slow down when you see them.

### Get-Command finds commands

`Get-Command` searches everything PowerShell can run:

```powershell
Get-Command -Noun Service      # everything that works with services
Get-Command -Verb Restart      # everything that restarts something
Get-Command *cert*             # anything with "cert" in the name
```

The `*` is a **wildcard**. It means "anything here".

### Command types

`Get-Command` shows a **CommandType** for each result:

- **Cmdlet:** a built-in PowerShell command, like `Get-Service`.
- **Function:** a command written in PowerShell itself. You'll write your own in Month 2.
- **Alias:** a short nickname for another command.
- **Application:** an old-style program, like `ipconfig.exe` or `robocopy.exe`. PowerShell runs these too.

### Aliases

Aliases save typing at the prompt. `dir`, `ls` and `gci` are all aliases for `Get-ChildItem`. `Get-Alias` lists them.

Use aliases when you're typing. In scripts, write the full name. Someone reading `gci | ? {$_.Length -gt 1mb}` has to translate it. `Get-ChildItem | Where-Object { $_.Length -gt 1MB }` explains itself.

## Try it

```powershell
# All approved verbs
Get-Verb

# Every command that works with services
Get-Command -Noun Service

# What is "dir", really?
Get-Alias -Name dir

# Find the real program behind robocopy
Get-Command robocopy
```

## Example script

```powershell
<#
    Day 3 example: a "command finder" for a topic.

    Change $topic to whatever you're looking for, like Service, Process,
    Item or Certificate, and the script lists every matching command
    grouped by whether it only reads or makes changes.
#>

# The noun to search for. Wildcards * are allowed, e.g. '*Cert*'.
$topic = 'Service'

# Find every command whose noun matches.
$commands = Get-Command -Noun $topic

# Split them by verb: Get, Test, Find, Measure and Show only read.
$readVerbs = 'Get', 'Test', 'Find', 'Measure', 'Show'

Write-Output "Commands that only READ $topic"
$commands | Where-Object { $readVerbs -contains $_.Verb } | Select-Object Name, CommandType

Write-Output ''
Write-Output "Commands that CHANGE $topic (be careful with these)"
$commands | Where-Object { $readVerbs -notcontains $_.Verb } | Select-Object Name, CommandType
```

!!! note "More than one way"
    You don't have to remember a command's parameters to build it. **Show-Command** builds commands for you:

    - At the prompt, `Show-Command Get-Service` opens a window with a box for every parameter. Fill in the boxes, and it shows the finished command, ready to copy or run.
    - In the ISE it's built in: **View, Show Command Add-on** opens a Commands pane beside your script. Search for a command, fill in its boxes, and press **Insert** to drop the finished command into your script.

    It's a great way to learn a command, and the command it builds is ordinary PowerShell you can read and keep.

!!! tip "Same command, different spelling"
    `Get-Command -Noun Service` and `Get-Command *-Service` find the same commands. `gcm` is an alias for `Get-Command`.

## Lab

Using only `Get-Command`, `Get-Verb` and `Get-Alias` (no web searching):

1. Find every command that works with **processes**. Which one would end a process?
2. Find every command with **Certificate** in the noun.
3. Find the command that **tests** a network connection. Hint: `Get-Command -Verb Test`.
4. What are `ls`, `cd` and `cls` aliases for?
5. Is `ipconfig` a cmdlet? What CommandType is it?
6. Use `Show-Command Stop-Service` to build a command that stops the Spooler service with `-WhatIf`. Copy what it builds and run it.
7. In the ISE, open **View, Show Command Add-on**, find `Get-ChildItem`, fill in a path and tick **Recurse**, and insert the command into the script pane.
8. Run the example script with `$topic` set to `Item`, then `Process`.

## Check yourself

1. What does the verb in a command name tell you?

    ??? question "Answer"
        What the command does, like reading (`Get`) or changing (`Set`, `Remove`).

2. Why avoid aliases in scripts?

    ??? question "Answer"
        Scripts get read by other people. Full names explain themselves, aliases make readers translate.

3. What does `*` mean in `Get-Command *cert*`?

    ??? question "Answer"
        It's a wildcard meaning "anything here", so it finds any command with "cert" anywhere in the name.
