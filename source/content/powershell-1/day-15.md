# Day 15: Comparisons and decisions

**Goal:** test values with comparison operators, and make a script choose what to do with `if` and `switch`.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### Comparison operators

| Operator | True when | Example |
| --- | --- | --- |
| `-eq` | equal | `$status -eq 'Running'` |
| `-ne` | not equal | `$status -ne 'Running'` |
| `-gt`, `-ge` | greater than (or equal) | `$daysLeft -gt 60` |
| `-lt`, `-le` | less than (or equal) | `$freePct -lt 10` |
| `-like` | matches a wildcard pattern | `$name -like 'LAB-WEB*'` |
| `-notlike` | doesn't match | |
| `-match` | matches a regular expression | `$name -match '^LAB-(WEB|SQL)\d+$'` |
| `-contains` | a list holds a value | `$servers -contains 'LAB-SQL01'` |
| `-in` | a value is in a list | `'LAB-SQL01' -in $servers` |

All of these ignore case. Add `c` for case-sensitive: `-ceq`, `-clike`, `-cmatch`.

`-contains` and `-in` are the same test written in opposite directions. Use whichever reads better.

`-match` uses **regular expressions**, a pattern language you'll meet properly in Month 2. For now, `-like` with `*` covers most needs.

### Combining tests

```powershell
$daysLeft -gt 0 -and $daysLeft -le 60      # both true
$status -eq 'Stopped' -or $status -eq 'Paused'   # either true
-not $cert.HasPrivateKey                   # the opposite
```

### if, elseif, else

```powershell
if ($daysLeft -lt 0) {
    'Expired'
}
elseif ($daysLeft -le 60) {
    'Warning'
}
else {
    'OK'
}
```

PowerShell checks each test in order and runs the first block whose test is true.

### switch

When you compare one value against many choices, `switch` is tidier than a long `if` chain:

```powershell
switch ($role) {
    'Web'      { 'Check IIS' }
    'Database' { 'Check SQL Server' }
    default    { 'No checks defined' }
}
```

`switch -Wildcard` lets each choice use `*`:

```powershell
switch -Wildcard ($server) {
    'LAB-WEB*' { 'Web server' }
    'LAB-SQL*' { 'SQL server' }
    default    { 'Unknown' }
}
```

!!! info "Automate it"
    Decisions are where scripts start replacing judgment calls you'd otherwise make by eye, like "is this certificate getting close?". Write the rule once, and every certificate on every server is judged the same way.

## Try it

```powershell
5 -gt 3
'LAB-WEB01' -like 'LAB-WEB*'
'LAB-WEB01' -in 'LAB-WEB01', 'LAB-SQL01'
$svc = Get-Service Spooler
if ($svc.Status -eq 'Running') { 'Spooler is up' } else { 'Spooler is down' }
```

## Example script

```powershell
<#
    Day 15 example: label every certificate OK, Warning or Expired.

    Rules:
      Expired  - expiry date has passed
      Warning  - expires within $warnDays days
      OK       - everything else
    Also flags certificates with no private key, since IIS can't use those for HTTPS.
#>

$warnDays = 60
$now      = Get-Date

Get-ChildItem -Path Cert:\LocalMachine\My |
    Select-Object -Property Subject, NotAfter,
        @{ Name = 'DaysLeft'; Expression = { ($_.NotAfter - $now).Days } },
        @{ Name = 'State'; Expression = {
            # This block runs once per certificate; $_ is the certificate.
            if ($_.NotAfter -lt $now) {
                'Expired'
            }
            elseif ($_.NotAfter -lt $now.AddDays($warnDays)) {
                'Warning'
            }
            else {
                'OK'
            }
        } },
        @{ Name = 'KeyNote'; Expression = {
            if (-not $_.HasPrivateKey) { 'No private key' } else { '' }
        } } |
    Sort-Object -Property NotAfter
```

## Lab

1. Predict, then test: `'Server01' -eq 'server01'`, `'Server01' -ceq 'server01'`, `'LAB-SQL01' -like '*SQL*'`.
2. Using your `$servers` array from Day 14, test whether `LAB-SQL01` is in it with `-contains` and with `-in`.
3. Write an `if` that prints "Low disk" when C: has less than 20% free, otherwise "Disk OK". (Reuse the disk variables from Day 13.)
4. Write a `switch -Wildcard` that prints a role for each name pattern in your lab.
5. Run the example script against the test certificates you made on Day 11. The 30-day one should say **Warning**.
6. Change `$warnDays` to `20`. What happens to the label?

## Check yourself

1. What's the difference between `-like` and `-match`?

    ??? question "Answer"
        `-like` uses simple wildcards (`*`, `?`). `-match` uses regular expressions, which are more powerful and more complex.

2. In an `if` / `elseif` / `else`, how many blocks run?

    ??? question "Answer"
        Only one: the first whose test is true, or `else` if none are.

3. When is `switch` better than `if`?

    ??? question "Answer"
        When one value is compared against many possible choices.
