<#
    Day 3 example: a "command finder" for a topic.

    Change $topic to whatever you're looking for, like Service, Process,
    Item or Certificate, and the script lists every matching command
    grouped by whether it only reads or makes changes.
#>

# The noun to search for. Wildcards * are allowed, e.g. '*Cert*'.
$topic = 'Service'

# Find every command whose noun matches.
$commands = Get-Command -Noun $topic

# Split them by verb: Get, Test, Find, Measure and Show only read.
$readVerbs = 'Get', 'Test', 'Find', 'Measure', 'Show'

Write-Output "Commands that only READ $topic"
$commands | Where-Object { $readVerbs -contains $_.Verb } | Select-Object Name, CommandType

Write-Output ''
Write-Output "Commands that CHANGE $topic (be careful with these)"
$commands | Where-Object { $readVerbs -notcontains $_.Verb } | Select-Object Name, CommandType
