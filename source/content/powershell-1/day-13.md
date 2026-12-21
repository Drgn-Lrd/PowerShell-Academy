# Day 13: Variables and strings

**Goal:** store values in variables and build clear text from them.

**Time:** about 15 minutes reading, 20 minutes lab.

## Read

### Variables

A **variable** is a named box that holds a value. Variable names start with `$`.

```powershell
$server = 'LAB-WEB01'
$days   = 30
$today  = Get-Date
$svc    = Get-Service -Name Spooler     # a whole object fits in a variable too
```

Use the variable anywhere you'd use the value:

```powershell
Get-Service -Name Spooler -ComputerName $server
$today.AddDays($days)
$svc.Status
```

Name variables for what they hold. `$cutoffDate` beats `$x`. Variables last until you close the window (or the script ends).

### Types

Every value has a **type**. `GetType()` tells you which:

```powershell
'LAB-WEB01'.GetType().Name    # String
(30).GetType().Name           # Int32 (a whole number)
(Get-Date).GetType().Name     # DateTime
```

You can force a type by putting it in square brackets:

```powershell
[int]$days = '30'      # the text '30' becomes the number 30
[datetime]'2026-12-31' # text becomes a date
```

This matters with CSV files, where everything comes back as text (remember Day 10).

### Single and double quotes

This trips up everyone once:

```powershell
$name = 'LAB-WEB01'
'Server: $name'     # Server: $name       (single quotes: exactly as typed)
"Server: $name"     # Server: LAB-WEB01   (double quotes: variables are filled in)
```

Use single quotes unless you want variables filled in. It avoids surprises.

Inside double quotes, a simple variable works, but a **property** needs `$( )`:

```powershell
"Status: $svc.Status"       # Status: System.ServiceProcess.ServiceController.Status  (wrong)
"Status: $($svc.Status)"    # Status: Running                                         (right)
```

### Special characters

The backtick `` ` `` is PowerShell's escape character inside double quotes: `` `n `` is a new line, `` `t `` is a tab.

### Here-strings

For several lines of text, use a **here-string**. `@"` and `"@` must each be on their own line:

```powershell
$note = @"
Task:    Disk check
Server:  $server
Date:    $(Get-Date -Format 'yyyy-MM-dd')
"@
```

### The format operator

`-f` fills numbered slots, with optional formatting:

```powershell
'{0} has {1:N1} GB free' -f $server, 12.3456     # LAB-WEB01 has 12.3 GB free
```

!!! note "More than one way"
    Three ways to build the same text, all common:

    ```powershell
    "Server $server has $freeGB GB free"                 # variables inside double quotes
    'Server {0} has {1} GB free' -f $server, $freeGB     # the format operator
    'Server ' + $server + ' has ' + $freeGB + ' GB free'  # joining with +
    ```

    The first is easiest to read. The second is best when you need number formatting. The third works but gets messy fast.

## Try it

```powershell
$server = $env:COMPUTERNAME
"This is $server"
'This is $server'
$os = Get-CimInstance Win32_OperatingSystem
"OS: $($os.Caption), build $($os.BuildNumber)"
'{0:N2} GB of RAM' -f ($os.TotalVisibleMemorySize / 1MB)
```

`TotalVisibleMemorySize` is in kilobytes, so dividing by `1MB` (1,048,576) gives gigabytes.

## Example script

```powershell
<#
    Day 13 example: build a report header and a short summary from variables.
#>

# --- Collect facts into variables ---------------------------------------
$server   = $env:COMPUTERNAME
$runDate  = Get-Date -Format 'yyyy-MM-dd HH:mm'
$os       = Get-CimInstance -ClassName Win32_OperatingSystem
$disk     = Get-CimInstance -ClassName Win32_LogicalDisk -Filter "DeviceID='C:'"

# Work out free space as a percentage. [math]::Round(value, decimals).
$freeGB   = [math]::Round($disk.FreeSpace / 1GB, 1)
$sizeGB   = [math]::Round($disk.Size / 1GB, 1)
$freePct  = [math]::Round(($disk.FreeSpace / $disk.Size) * 100, 0)

# --- A one-line header with the format operator -------------------------
'{0} | {1} | C: {2} GB free of {3} GB ({4}%)' -f $server, $runDate, $freeGB, $sizeGB, $freePct

# --- A summary block with a here-string --------------------------------
# Double-quoted here-string, so the variables are filled in.
# $( ) is needed for the property $os.Caption.
$summary = @"
Disk check for $server
Run at:  $runDate
OS:      $($os.Caption)
C:       $freeGB GB free of $sizeGB GB ($freePct%)
"@

# Show it, and save it to a text file.
$summary
$summary | Out-File -FilePath "C:\Lab\Reports\disk-check_$server.txt"
```

## Lab

1. Store your lab server's name in `$server` and print `"Checking $server"` with double quotes, then single quotes.
2. Get the Spooler service into `$svc` and print its status inside a sentence. Get it wrong first (without `$( )`), then right.
3. Make `[int]$a = '5'` and `$b = '5'`. What's `$a + 1`? What's `$b + 1`? Why?
4. Run the example script and open the text file it saves in `C:\Lab\Reports`.
5. Change the example to also report how long the server has been up (Day 1 showed how).

## Check yourself

1. What's the difference between `'$name'` and `"$name"`?

    ??? question "Answer"
        Single quotes print exactly `$name`. Double quotes fill in the variable's value.

2. Why does `"Status: $svc.Status"` print the wrong thing?

    ??? question "Answer"
        Only `$svc` is filled in, then `.Status` is printed as text. Use `"Status: $($svc.Status)"`.

3. Why is `$b + 1` equal to `51` when `$b = '5'`?

    ??? question "Answer"
        `$b` is text, so `+` joins text: "5" and "1" make "51". `[int]` turns it into a number first.
