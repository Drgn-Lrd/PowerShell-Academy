<#
    Day 14 example: match the server list file against a table of roles.

    Shows each server with its role, and flags any server in the list
    that has no role recorded, so gaps stand out.
#>

# --- The server list: exact names, one per line ---------------------
$servers = Get-Content -Path 'C:\Lab\servers.txt' |
    ForEach-Object { $_.Trim() } |
    Where-Object { $_ -ne '' }

# --- What we know about each server --------------------------------------
# In real life this might come from a CSV your team keeps up to date.
$roles = @{
    'LAB-WEB01' = 'Web'
    'LAB-WEB02' = 'Web'
    'LAB-SQL01' = 'Database'
}

# --- Build one row per server -------------------------------------------
# ForEach-Object runs the { } once for each name. You'll learn loops properly
# on Day 16; for now, read it as "for each server, make a row".
$servers | ForEach-Object {
    $name = $_
    [PSCustomObject]@{
        Server = $name
        # If the hashtable has this name, use its role; otherwise flag it.
        Role   = if ($roles.ContainsKey($name)) { $roles[$name] } else { 'NOT RECORDED' }
    }
} | Sort-Object Role, Server
