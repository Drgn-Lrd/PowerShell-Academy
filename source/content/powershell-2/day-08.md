# Day 8: Files and text

**Goal:** read, write, add to and search text files, and avoid the encoding traps that break config files in Windows PowerShell 5.1.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### Reading: Get-Content

`Get-Content` reads a text file **one line at a time**, so you get an array of strings:

```powershell
$lines = Get-Content -Path C:\Lab\Config\web1.config
$lines.Count            # how many lines
$lines[0]               # the first line
$lines[-1]              # the last line
```

| You want | Use |
| --- | --- |
| the first few lines | `Get-Content -Path $f -TotalCount 5` |
| the last few lines | `Get-Content -Path $f -Tail 5` |
| the whole file as one string | `Get-Content -Path $f -Raw` |

`-Raw` matters when you're going to treat the file as one thing, like turning it into XML or JSON (Day 10) or searching across line breaks.

### Writing: Set-Content, Add-Content, Out-File

| Command | What it does |
| --- | --- |
| `Set-Content` | replaces the whole file with what you give it |
| `Add-Content` | adds lines to the end |
| `Out-File` | replaces the file with the **formatted output** you'd see on screen |

The difference between `Set-Content` and `Out-File` is easy to miss. `Set-Content` writes each object's own text, which for a service object is just its type name, `System.ServiceProcess.ServiceController`. `Out-File` writes what the screen would show, table headings and all. So pick the text you want first (`Select-Object -ExpandProperty Name`, or a string you build), then `Set-Content` it. For tables of data, use `Export-Csv`. For "save what I see", use `Out-File`.

### The encoding trap

Text is stored as bytes, and an **encoding** is the rule for turning letters into bytes. In Windows PowerShell 5.1, different commands use different encodings by default:

| Command | Default in 5.1 |
| --- | --- |
| `Set-Content`, `Add-Content` | the old Windows "ANSI" code page |
| `Out-File`, `>`, `>>` | UTF-16 ("Unicode"), two bytes per letter |
| `-Encoding UTF8` | UTF-8 **with** a BOM (three marker bytes at the start) |

Most tools are fine with all of these, but not all. A Linux tool, a Java app or some older programs choke on a BOM or on UTF-16, and a config file that looks right in Notepad can fail to load. When you change a file another program reads, keep the encoding it already had.

You can see the first bytes of a file with `-Encoding Byte`:

```powershell
Get-Content -Path C:\Lab\Config\web1.config -Encoding Byte -TotalCount 3       # 239 187 191: a UTF-8 BOM
Get-Content -Path C:\Lab\Config\appsettings.json -Encoding Byte -TotalCount 3  # 123 is '{': no BOM
```

| First bytes | Means |
| --- | --- |
| `239 187 191` | UTF-8 with a BOM |
| `255 254` | UTF-16 (Unicode) |
| anything else | UTF-8 without a BOM, or ANSI |

!!! warning "Security"
    An app that can't read its config file after your change is an outage. Before you change a file, check its encoding, and write it back with the same one. PowerShell 7 has `-Encoding utf8NoBOM`; Windows PowerShell 5.1 doesn't, so on 5.1 a file that must have no BOM needs a different way to write it (on your lab VM, try `[System.IO.File]::WriteAllLines($path, $lines)`, which writes UTF-8 without a BOM).

### Searching: Select-String

`Select-String` is PowerShell's `grep` or `findstr`. It searches files for a pattern and tells you the file, the line number and the line:

```powershell
Select-String -Path C:\Lab\Config\*.config -Pattern 'LogLevel'
```

Each result is an object, so you can keep just the parts you want:

```powershell
Select-String -Path C:\Lab\Config\* -Pattern 'LAB-SQL01' |
    Select-Object -Property Filename, LineNumber, Line
```

- `-SimpleMatch` searches for the exact text, with no pattern rules. Use it for text with dots or brackets, like an IP address.
- `-CaseSensitive` stops it ignoring case.
- `-List` gives only the first match in each file, which is quick for "which files mention this?".

!!! tip "Same command, different spelling"
    `gc`, `cat` and `type` are `Get-Content`. `sls` is `Select-String`. You'll also meet `findstr`, the old Windows program; it works, but gives text, not objects.

## Try it

```powershell
$lines = Get-Content -Path C:\Lab\Config\web1.config
$lines.Count
$lines[0]
Get-Content -Path C:\Lab\Config\web1.config -TotalCount 3
```

```powershell
Set-Content -Path C:\Lab\Notes\demo.txt -Value 'first line'
Add-Content -Path C:\Lab\Notes\demo.txt -Value 'second line'
Get-Content -Path C:\Lab\Notes\demo.txt
```

```powershell
Get-Service -Name Spooler | Out-File -FilePath C:\Lab\Notes\screen.txt
Get-Service -Name Spooler | Set-Content -Path C:\Lab\Notes\data.txt
Get-Content -Path C:\Lab\Notes\screen.txt
Get-Content -Path C:\Lab\Notes\data.txt
```

The second file holds only `System.ServiceProcess.ServiceController`: the service's own text is its type name. Pick the text first:

```powershell
Get-Service -Name Spooler, W32Time | ForEach-Object { "$($_.Name) is $($_.Status)" } | Set-Content -Path C:\Lab\Notes\data.txt
Get-Content -Path C:\Lab\Notes\data.txt
```

```powershell
Get-Content -Path C:\Lab\Notes\screen.txt -Encoding Byte -TotalCount 2
Get-Content -Path C:\Lab\Notes\data.txt -Encoding Byte -TotalCount 2
Get-Content -Path C:\Lab\Config\web1.config -Encoding Byte -TotalCount 3
```

```powershell
Select-String -Path C:\Lab\Config\* -Pattern 'LAB-SQL01' | Select-Object -Property Filename, LineNumber, Line
```

## Example script

```powershell
<#
    Day 8 example: find which config files mention a value, and where.

    Searches every file in a folder for some text and reports the file name,
    line number and the line itself. Uses -SimpleMatch so dots and brackets
    in the text are taken literally.

    Example:
        .\day-08-Find-ConfigValue.ps1 -Text '9988776655443322110099887766554433221100'
#>
param(
    [Parameter(Mandatory)]
    [string]$Text,

    [ValidateScript({ Test-Path -Path $_ -PathType Container })]
    [string]$Folder = 'C:\Lab\Config'
)

$files = Get-ChildItem -Path $Folder -File
"Searching $($files.Count) files in $Folder for: $Text"

$hits = Select-String -Path $files.FullName -Pattern $Text -SimpleMatch

if (-not $hits) {
    "Not found in any file."
    return
}

$hits | Select-Object -Property Filename, LineNumber, @{ Name = 'Line'; Expression = { $_.Line.Trim() } }

# Which files did NOT mention it? Often that's the more useful answer.
$found   = $hits.Filename | Sort-Object -Unique
$missing = $files.Name | Where-Object { $_ -notin $found }
''
"Found in $(@($found).Count) of $($files.Count) files."
if ($missing) { "Not in: $($missing -join ', ')" }
```

!!! note "More than one way"
    - **`Select-String`**: searches the files directly and tells you the line number. Best for "where is this?".
    - **`Get-Content` then `-match` or `Where-Object`**: reads the lines yourself, so you can do more with each one, like split it or compare it with the line before.
    - **Read the file as data** (`[xml]` or `ConvertFrom-Json`, Day 10): best when the file has structure and you want one setting by name, not by text.

!!! info "Automate it"
    Searching a folder of config files on every server is a one-liner with `Invoke-Command`: `Invoke-Command -ComputerName $servers -ScriptBlock { Select-String -Path 'C:\inetpub\wwwroot\web.config' -Pattern 'LogLevel' }`. The `PSComputerName` on each result tells you which server it came from.

## Lab

1. Read `C:\Lab\Config\web1.config` three ways: all lines, the first 3, and as one string with `-Raw`. What does `.Count` give for each?
2. Write a file with `Set-Content`, add two lines with `Add-Content`, and read it back.
3. Save `Get-Service -Name Spooler` with `Out-File` and with `Set-Content`, read both files, then compare their first bytes with `-Encoding Byte`. Which one is UTF-16, and which one holds only a type name?
4. Check the first bytes of `web1.config` and `appsettings.json`. Which one has a BOM?
5. Run the example script (`C:\Lab\Scripts\day-08-Find-ConfigValue.ps1`) to find the retired certificate's thumbprint, `9988776655443322110099887766554433221100`. Which files mention it, and which don't?
6. Search `C:\Lab\WebLogs` for `ERROR` and list just the file name and line number of each hit.

## Check yourself

1. What's the difference between `Set-Content` and `Out-File`?

    ??? question "Answer"
        `Set-Content` writes the text of each object. `Out-File` writes the formatted output you'd see on screen, and in 5.1 it uses UTF-16 by default.

2. What do the first three bytes `239 187 191` tell you?

    ??? question "Answer"
        The file is UTF-8 with a byte order mark (BOM).

3. When would you add `-SimpleMatch` to `Select-String`?

    ??? question "Answer"
        When you're searching for exact text that contains characters with special meaning in a pattern, like dots in an IP address or brackets.

4. Why check a config file's encoding before you change it?

    ??? question "Answer"
        Because writing it back with a different encoding can stop the app that reads it from loading it, even though it looks the same in Notepad.
