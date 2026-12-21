# Day 4: Pipeline input to your functions

**Goal:** let your functions take input from the pipeline, like `Get-Content servers.txt | Test-Server`, and know when to use begin, process and end.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### Why pipeline input

Cmdlets fit together because each one takes what the last one sends. Your functions can join in:

```{.powershell .no-try}
Get-Content C:\Lab\servers.txt | Test-ServerOnline
```

reads better, and works with any source of names, than:

```{.powershell .no-try}
foreach ($s in Get-Content C:\Lab\servers.txt) { Test-ServerOnline -ComputerName $s }
```

### ValueFromPipeline: take the whole object

Mark the parameter that should receive pipeline input:

```powershell
function Test-ServerOnline {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory, ValueFromPipeline)]
        [string]$ComputerName
    )
    process {
        [pscustomobject]@{
            Server = $ComputerName
            Online = Test-Connection -ComputerName $ComputerName -Count 1 -Quiet
        }
    }
}
```

Each item that comes down the pipe lands in `$ComputerName`, one at a time.

### begin, process and end

Notice the `process { }` block. A function that takes pipeline input can have three blocks:

| Block | Runs | Use it for |
| --- | --- | --- |
| `begin { }` | once, before the first item | setting things up: a counter, a list, a connection |
| `process { }` | once **per item** | the work on each item |
| `end { }` | once, after the last item | totals, summaries, writing a file |

Without a `process` block, all the code runs once at the end and only sees the **last** item. That's the most common pipeline bug: the function "works" on one server and quietly skips the rest.

```powershell
function Measure-Server {
    param([Parameter(ValueFromPipeline)][string]$Name)
    begin   { $count = 0 }
    process { $count++; "Checked $Name" }
    end     { "Total: $count servers" }
}
'LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01' | Measure-Server
```

### ValueFromPipelineByPropertyName: take one property

Sometimes the thing coming down the pipe is an object, and you want one of its properties. `ValueFromPipelineByPropertyName` matches by **name**: if the incoming object has a property with the same name as your parameter (or one of its aliases), that's what you get.

```powershell
function Show-ServiceState {
    param(
        [Parameter(ValueFromPipelineByPropertyName)]
        [string]$Name,
        [Parameter(ValueFromPipelineByPropertyName)]
        [string]$Status
    )
    process { "$Name is $Status" }
}
Get-Service -Name Spooler, W32Time | Show-ServiceState
```

Services have `Name` and `Status` properties, so they bind straight in. This is also how CSV files feed functions: a column called `ComputerName` in `Import-Csv` fills a `-ComputerName` parameter.

`[Alias()]` widens the match. With `[Alias('Server', 'CN')]`, a CSV column called `Server` works too.

### Supporting both ways in

A well-built function works both ways:

```powershell
Test-ServerOnline -ComputerName LAB-WEB01, LAB-SQL01      # by parameter
'LAB-WEB01', 'LAB-SQL01' | Test-ServerOnline              # by pipeline
```

For the first form, make the parameter an array (`[string[]]`) and loop over it inside `process`. When input comes from the pipe, the array just holds one item each time, so the same loop handles both.

!!! tip "Same command, different spelling"
    `[Parameter(ValueFromPipeline = $true)]` and `[Parameter(ValueFromPipeline)]` are the same. You'll also see both attributes on one parameter: `[Parameter(ValueFromPipeline, ValueFromPipelineByPropertyName)]`.

!!! warning "Security"
    Pipeline input makes a function easy to point at a lot of servers at once. That's the point, but it also means a bad list does damage fast. A function that changes things should support `-WhatIf` (Day 3) so you can pipe the list in and read the plan first.

## Try it

```powershell
function Measure-Server {
    param([Parameter(ValueFromPipeline)][string]$Name)
    begin   { $count = 0 }
    process { $count++; "Checked $Name" }
    end     { "Total: $count servers" }
}
'LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01' | Measure-Server
Get-Content C:\Lab\servers.txt | Measure-Server
```

Now see the bug a missing `process` block causes:

```powershell
function Measure-Broken {
    param([Parameter(ValueFromPipeline)][string]$Name)
    "Checked $Name"
}
'LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01' | Measure-Broken
```

Only the last server shows.

```powershell
function Show-ServiceState {
    param(
        [Parameter(ValueFromPipelineByPropertyName)][string]$Name,
        [Parameter(ValueFromPipelineByPropertyName)][string]$Status
    )
    process { "$Name is $Status" }
}
Get-Service -Name Spooler, W32Time, wuauserv | Show-ServiceState
```

## Example script

```powershell
<#
    Day 4 example: a function that takes server names any way you like.

      Test-ServerOnline -ComputerName LAB-WEB01, LAB-SQL01
      Get-Content C:\Lab\servers.txt | Test-ServerOnline
      Import-Csv servers.csv | Test-ServerOnline   (a Server or ComputerName column)
#>

function Test-ServerOnline {
    [CmdletBinding()]
    param(
        # Takes names by parameter, straight from the pipe, or from a
        # property called ComputerName, Server or CN.
        [Parameter(Mandatory, ValueFromPipeline, ValueFromPipelineByPropertyName)]
        [Alias('Server', 'CN')]
        [string[]]$ComputerName
    )

    begin {
        # Runs once: start the tally.
        $checked = 0
        $offline = 0
    }

    process {
        # Runs once per pipeline item. When names come by parameter,
        # $ComputerName holds all of them, so loop either way.
        foreach ($name in $ComputerName) {
            $checked++
            Write-Verbose "Testing $name"
            $ok = Test-Connection -ComputerName $name -Count 1 -Quiet
            if (-not $ok) { $offline++ }
            [pscustomobject]@{ Server = $name; Online = $ok }
        }
    }

    end {
        # Runs once: a summary that goes to the screen, not the output.
        Write-Verbose "Checked $checked servers, $offline offline"
    }
}

Get-Content -Path C:\Lab\servers.txt | Test-ServerOnline -Verbose
```

!!! note "More than one way"
    Three ways to run one function against a list:

    - **Pipeline input**, as here: `Get-Content list.txt | Test-ServerOnline`.
    - **An array parameter**: `Test-ServerOnline -ComputerName (Get-Content list.txt)`.
    - **`ForEach-Object`** around a function that takes one name: `Get-Content list.txt | ForEach-Object { Test-ServerOnline -ComputerName $_ }`. Works with any function, but adds a layer to read.

!!! info "Automate it"
    A function that takes pipeline input slots into reports with no extra code: `Get-Content servers.txt | Test-ServerOnline | Export-Csv online.csv`.

## Lab

1. Run `Measure-Server` and `Measure-Broken` from **Try it** with the same three names. Explain the difference in one sentence.
2. Pipe `Get-Content C:\Lab\servers.txt` into `Measure-Server`. How many servers does it count?
3. Run `Show-ServiceState` with `Get-Service -Name Spooler, W32Time, wuauserv`. Which properties of the service objects fed which parameters?
4. Run the example script (`C:\Lab\Scripts\day-04-Test-ServerOnline.ps1`). Which server is offline?
5. Dot-source the example (`. C:\Lab\Scripts\day-04-Test-ServerOnline.ps1`) so `Test-ServerOnline` stays defined, then call it all three ways: `-ComputerName` with two names, a pipe of names, and `[pscustomobject]@{ Server = 'LAB-WEB01' } | Test-ServerOnline`.
6. On your lab VM: give one of your Day 2 functions a pipeline parameter and a `process` block.

## Check yourself

1. What goes wrong if a pipeline function has no `process` block?

    ??? question "Answer"
        All its code runs once, at the end, so it only sees the last item that came down the pipe.

2. What's the difference between `ValueFromPipeline` and `ValueFromPipelineByPropertyName`?

    ??? question "Answer"
        `ValueFromPipeline` takes the whole incoming item. `ValueFromPipelineByPropertyName` takes one property of it, the one whose name matches the parameter or one of its aliases.

3. Where would you put a counter that totals every item?

    ??? question "Answer"
        Set it to 0 in `begin`, add to it in `process`, and report it in `end`.

4. Why loop over `$ComputerName` inside `process`?

    ??? question "Answer"
        So the function works both ways: from the pipeline the array holds one name each time, and by parameter it holds them all.
