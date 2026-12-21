<#
    Day 9 example: services that should be running but aren't.

    "Should be running" = StartType Automatic.
    Some automatic services stop on their own after doing their job,
    so we keep a short list of names to ignore.
#>

# Services known to stop by themselves. Add to this list as you learn your servers.
$ignore = 'gupdate', 'sppsvc', 'RemoteRegistry', 'tiledatamodelsvc'

Get-Service |
    Where-Object {
        $_.StartType -eq 'Automatic' -and     # should start with Windows
        $_.Status    -eq 'Stopped'   -and     # but isn't running
        $ignore -notcontains $_.Name          # and isn't on our ignore list
    } |
    Select-Object -Property Name, DisplayName, Status, StartType
