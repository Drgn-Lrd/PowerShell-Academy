# Day 6: The pipeline passes objects, not text

**Goal:** chain commands together with `|` and explain what each step hands to the next.

**Time:** about 15 minutes reading, 20 minutes lab.

## Read

The pipe character `|` takes the output of one command and hands it to the next:

```powershell
Get-Service | Sort-Object Status
```

That reads: *get the services, then sort them by status.*

### Objects, not text

In older shells, the pipe passes **text**. To pull out one piece of information, you have to cut lines apart by position or by spaces, and if the layout ever changes, your script breaks.

PowerShell passes **objects**. A service object isn't a line of words; it's a bundle of named facts:

| Property | Example value |
| --- | --- |
| Name | Spooler |
| DisplayName | Print Spooler |
| Status | Running |
| StartType | Automatic |

So the next command in the pipeline can ask for `Status` by name. Nothing to cut, nothing to break.

Compare these two ways of finding this machine's IPv4 addresses:

```powershell
# Text: you have to read it yourself, or write fragile text-cutting code
ipconfig

# Objects: ask for exactly what you want
Get-NetIPAddress -AddressFamily IPv4 | Select-Object InterfaceAlias, IPAddress
```

### What the screen shows isn't everything

When objects reach the end of the pipeline, PowerShell draws them as a table or list. The screen usually shows only a few properties. The objects hold many more. Tomorrow you'll learn to see all of them.

### Commands that take pipeline input

Many commands accept objects from the pipeline directly:

```powershell
Get-Service -Name Spooler | Stop-Service -WhatIf
Get-ChildItem -Path 'C:\Lab\Logs' -Filter '*.tmp' | Remove-Item -WhatIf
Get-Process -Name notepad | Stop-Process -WhatIf
```

`Stop-Service` knows what to do with a service object, so you don't have to tell it the name again.

!!! info "Automate it"
    A pipeline is a small automated workflow: find things, narrow them down, act on them. Every step is visible, so it's easy to check with `-WhatIf` before the last step does anything.

## Try it

```powershell
# The five processes using the most memory
Get-Process | Sort-Object WorkingSet -Descending | Select-Object -First 5

# Stopped services, sorted by name
Get-Service | Where-Object Status -eq 'Stopped' | Sort-Object Name

# How many files are in the Windows folder (top level only)?
Get-ChildItem -Path C:\Windows -File | Measure-Object
```

## Example script

```powershell
<#
    Day 6 example: a pipeline, one step per line, explained.

    Question: which five processes are using the most memory right now,
    and how much, in MB?
#>

Get-Process |
    # Step 1: Get-Process hands over one object per running process.

    Sort-Object -Property WorkingSet -Descending |
    # Step 2: sort them by WorkingSet (memory in use, in bytes), biggest first.

    Select-Object -First 5 -Property Name, Id,
        @{ Name = 'MemoryMB'; Expression = { [math]::Round($_.WorkingSet / 1MB, 1) } }
    # Step 3: keep only the first five, and only three properties.
    # The third is "calculated": we make a new property, MemoryMB,
    # by dividing bytes by 1MB and rounding to one decimal place.
    # $_ means "the object currently going through the pipeline".

# Ending a line with | lets the pipeline continue on the next line,
# which makes long pipelines much easier to read.
```

## Lab

For each pipeline, write down what each step hands to the next. Then run it.

1. `Get-Service | Where-Object Status -eq 'Running' | Measure-Object`
2. `Get-ChildItem -Path C:\Windows\System32 -Filter *.exe | Sort-Object Length -Descending | Select-Object -First 3`
3. `Get-Service -Name Spooler | Restart-Service -WhatIf`
4. Write your own pipeline that lists the three oldest files in `C:\Windows\Logs` (hint: sort by `LastWriteTime`).
5. Run `ipconfig` and `Get-NetIPAddress -AddressFamily IPv4`. Which output would be easier to put in a report, and why?

## Check yourself

1. What does `|` do?

    ??? question "Answer"
        It hands the output objects of one command to the next command as input.

2. Why are objects easier to work with than text?

    ??? question "Answer"
        You ask for a property by name, like `Status`, instead of cutting text apart by position, which breaks when the layout changes.

3. In a calculated property, what does `$_` stand for?

    ??? question "Answer"
        The object currently passing through the pipeline.
