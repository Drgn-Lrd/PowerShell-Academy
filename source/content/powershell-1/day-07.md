# Day 7: Get-Member shows what an object holds

**Goal:** find out everything an object can tell you, so you know what to ask for.

**Time:** about 15 minutes reading, 20 minutes lab.

## Read

Yesterday you saw that the screen only shows a few of an object's properties. `Get-Member` shows them all.

```powershell
Get-Service | Get-Member
```

The output starts with a **TypeName**, the kind of object it is:

```text
TypeName: System.ServiceProcess.ServiceController
```

Then a list of **members**, sorted by kind:

| MemberType | What it is | Example |
| --- | --- | --- |
| **Property** | A fact about the object | `Status`, `StartType` |
| **AliasProperty** | A second name for a property | `Name` (for `ServiceName`) |
| **ScriptProperty** / **NoteProperty** | A property PowerShell added for convenience | |
| **Method** | Something the object can *do* | `Stop()`, `Refresh()` |

### Seeing the values

`Get-Member` shows names and types, not values. To see values, use `Select-Object *` or `Format-List *`:

```powershell
Get-Service -Name Spooler | Format-List *
```

### Methods

Methods are actions, called with parentheses. Dates have useful ones:

```powershell
(Get-Date).AddDays(30)      # the date 30 days from now
(Get-Date).AddDays(-7)      # a week ago
```

Prefer cmdlets for changes (`Stop-Service` instead of the `Stop()` method). Cmdlets support `-WhatIf` and write better errors.

### Certificates

Certificates are a great example, because what you need often isn't on screen:

```powershell
Get-ChildItem -Path Cert:\LocalMachine\My | Get-Member
```

You'll find `NotAfter` (expiry date), `Thumbprint`, `Subject`, `HasPrivateKey` and more. The default display shows only Thumbprint and Subject.

## Try it

```powershell
Get-Process | Get-Member -MemberType Property
Get-Item -Path C:\Windows | Get-Member
Get-Date | Get-Member -MemberType Method
Get-ChildItem -Path Cert:\LocalMachine\My | Select-Object -First 1 | Format-List *
```

If the last line shows nothing, the machine has no certificates in that store yet. You'll make one on Day 11.

## Example script

```powershell
<#
    Day 7 example: from "I don't know what's in there" to a useful report.

    Goal: list this machine's certificates with their expiry dates.
    The default display hides the expiry date, so we use what we
    learned from Get-Member to ask for it.
#>

# Step 1 (done once, at the prompt): discover the properties.
#   Get-ChildItem -Path Cert:\LocalMachine\My | Get-Member
# That shows NotAfter is the expiry date and HasPrivateKey says
# whether the private key is present (needed to use it for HTTPS).

# Step 2: ask for exactly those properties.
Get-ChildItem -Path Cert:\LocalMachine\My |
    Select-Object -Property Subject, NotAfter, HasPrivateKey, Thumbprint |
    Sort-Object -Property NotAfter     # soonest expiry first
```

!!! note "More than one way"
    Three ways to see every property and its value, all common in scripts you'll read:

    ```powershell
    Get-Service -Name Spooler | Format-List *
    Get-Service -Name Spooler | Select-Object *
    (Get-Service -Name Spooler).PSObject.Properties | Select-Object Name, Value
    ```

    And two ways to read one property: `Get-Service Spooler | Select-Object -ExpandProperty Status` or `(Get-Service Spooler).Status`. The second, with parentheses and a dot, is very common.

## Lab

1. Run `Get-Service | Get-Member`. Find the property that says how a service starts.
2. Run `Get-Process | Get-Member`. Find the property that holds when a process started.
3. Run `Get-Item C:\Windows\notepad.exe | Get-Member`. Which property holds the file's version? (Hint: look for `VersionInfo`.) Show it with `(Get-Item C:\Windows\notepad.exe).VersionInfo`.
4. Use `(Get-Date).AddDays()` to show the date 90 days from today.
5. If the lab machine has certificates, run the example script. If not, keep it for Day 11.

## Check yourself

1. What does `Get-Member` show, and what doesn't it show?

    ??? question "Answer"
        It shows the type and the names and kinds of every property and method. It doesn't show their values.

2. What's the difference between a property and a method?

    ??? question "Answer"
        A property is a fact about the object. A method is something it can do, called with parentheses.

3. Which certificate property holds the expiry date?

    ??? question "Answer"
        `NotAfter`.
