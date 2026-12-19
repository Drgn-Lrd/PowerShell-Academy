<#
    Day 5 example: check a list of paths and report which are missing,
    without letting the red text hide the results.

    Uses -ErrorAction SilentlyContinue on purpose, together with
    -ErrorVariable, so every failure is still counted and named.
#>

$paths = 'C:\Lab\Logs', 'C:\Lab\Reports', 'C:\Lab\NotThere', 'C:\Lab\Scripts', 'D:\Data'

# Errors are expected here, so hide them on screen and collect them instead.
$found = Get-Item -Path $paths -ErrorAction SilentlyContinue -ErrorVariable missing

"Found $(@($found).Count) of $($paths.Count) paths:"
$found | Select-Object -Property FullName, LastWriteTime

if ($missing) {
    ''
    "Missing $($missing.Count):"
    foreach ($err in $missing) {
        # TargetObject is the thing the command was working on.
        '  ' + $err.TargetObject + '  (' + $err.CategoryInfo.Category + ')'
    }
}
