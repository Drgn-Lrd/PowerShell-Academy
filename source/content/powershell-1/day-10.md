# Day 10: Formatting and output

**Goal:** show results neatly on screen, and save them as CSV and HTML reports.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### Formatting is for your eyes

```powershell
Get-Service | Format-Table -Property Name, Status, StartType -AutoSize
Get-Service -Name Spooler | Format-List -Property *
```

- `Format-Table`: columns. `-AutoSize` fits the columns to the data.
- `Format-List`: one property per line. Good for one object with many properties.

### The golden rule: Format goes last

`Format-*` commands turn objects into drawing instructions for the screen. After that, they aren't service objects anymore. So this breaks:

```powershell
# Wrong: the CSV fills with formatting junk
Get-Service | Format-Table Name, Status | Export-Csv C:\Lab\Reports\services.csv
```

Use `Select-Object` to choose properties when the output goes anywhere other than your screen. Use `Format-*` only as the very last command, and only for the screen.

### Saving output

| Command | Makes | Good for |
| --- | --- | --- |
| `Out-File` | A text file, exactly as the screen would show it | Quick notes, logs |
| `Export-Csv` | A CSV file, one row per object | Excel, other scripts, sharing results |
| `ConvertTo-Html` | HTML text (save it with `Out-File`) | Reports people open in a browser |
| `Out-GridView` | A sortable, filterable window | Exploring results by eye |

```powershell
Get-Service | Out-File -FilePath C:\Lab\Reports\services.txt

Get-Service | Select-Object Name, Status, StartType |
    Export-Csv -Path C:\Lab\Reports\services.csv -NoTypeInformation

Get-Service | Select-Object Name, Status, StartType |
    ConvertTo-Html -Title 'Services' | Out-File C:\Lab\Reports\services.html
```

In Windows PowerShell 5.1, always add `-NoTypeInformation` to `Export-Csv`. Without it the first line of the file is a `#TYPE` line that confuses Excel. PowerShell 7 leaves it out by default.

`Import-Csv` reads a CSV back into objects, so a CSV from one script can feed the next.

## Try it

```powershell
Get-Process | Sort-Object CPU -Descending | Select-Object -First 5 | Format-Table Name, CPU, Id -AutoSize
Get-Service | Out-GridView
Get-Service | Select-Object Name, Status | Export-Csv C:\Lab\Reports\test.csv -NoTypeInformation
Import-Csv C:\Lab\Reports\test.csv | Select-Object -First 3
```

## Example script

```powershell
<#
    Day 10 example: one set of data, three outputs.

    Collects service information once, then saves:
      - a CSV (for Excel or the next script)
      - an HTML page (for people)
    and shows a short table on screen.

    Each file name includes the computer name and today's date,
    so reports from different servers and days never overwrite each other.
#>

# Where reports go.
$reportFolder = 'C:\Lab\Reports'

# Build a file name like LAB-WEB01_services_2026-12-19
$stamp    = Get-Date -Format 'yyyy-MM-dd'
$baseName = "$($env:COMPUTERNAME)_services_$stamp"

# Collect the data ONCE, keeping only the properties we want.
$services = Get-Service |
    Select-Object -Property Name, DisplayName, Status, StartType |
    Sort-Object -Property Status, Name

# Output 1: CSV. -NoTypeInformation keeps the file clean in 5.1.
$services | Export-Csv -Path "$reportFolder\$baseName.csv" -NoTypeInformation

# Output 2: HTML. -PreContent adds a heading above the table.
$services |
    ConvertTo-Html -Title "Services on $env:COMPUTERNAME" -PreContent "<h1>Services on $env:COMPUTERNAME ($stamp)</h1>" |
    Out-File -FilePath "$reportFolder\$baseName.html"

# Output 3: the screen. Format goes LAST, and only here.
$services | Where-Object Status -eq 'Stopped' | Format-Table -AutoSize

Write-Output "Reports saved to $reportFolder as $baseName.csv and .html"
```

!!! note "More than one way"
    `Export-Csv` writes a file in one step. You'll also see it done in two: `ConvertTo-Csv` makes CSV text, and `Out-File` or `Set-Content` saves it. The two-step form is handy when you want the CSV text for something else, like the body of an email.

## Lab

1. Run the example script. Open the CSV in Notepad (and Excel, if you have it) and the HTML in a browser.
2. Run the "wrong" example from the reading (`Format-Table` piped to `Export-Csv`). Open the file. What happened?
3. Export running processes (Name, Id, WorkingSet) to CSV, then read it back with `Import-Csv` and sort by WorkingSet. What do you notice about the sort? (Hint: CSV turns everything into text.)
4. Use `Out-GridView` on `Get-Process`, then filter the window for "svchost".

## Check yourself

1. Why does `Format-Table` have to go last?

    ??? question "Answer"
        It turns objects into screen formatting instructions, so anything after it gets formatting junk instead of real objects.

2. What does `-NoTypeInformation` do in Windows PowerShell 5.1?

    ??? question "Answer"
        Stops `Export-Csv` writing a `#TYPE` line at the top of the file.

3. Why did the Lab 3 sort look wrong?

    ??? question "Answer"
        `Import-Csv` brings everything back as text, so numbers sort like words ("100" before "20"). Convert them back to numbers to sort correctly, for example `Sort-Object { [int64]$_.WorkingSet }`.
