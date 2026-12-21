<#
    Sysadmin Day 17 example: post a note (and a file) to a Redmine issue.

    Reads the API key from the vault just before the call, adds the note,
    and attaches a file if you give one. Other scripts can call this at
    the end of their work so the ticket gets the results automatically.
#>
param(
    [Parameter(Mandatory)]
    [int]$IssueId,

    [Parameter(Mandatory)]
    [string]$Note,

    # Optional: a file to attach, like a CSV or log.
    [string]$AttachPath,

    [string]$RedmineUrl = 'http://lab-redmine'
)

# The key never appears in this file: it comes from the vault.
$headers = @{ 'X-Redmine-API-Key' = (Get-Secret -Name LabRedmineKey -AsPlainText) }

$issue = @{ notes = $Note }

if ($AttachPath) {
    $fileName = Split-Path -Path $AttachPath -Leaf
    $upload = Invoke-RestMethod -Uri "$RedmineUrl/uploads.json?filename=$fileName" -Method Post -Headers $headers `
        -InFile $AttachPath -ContentType 'application/octet-stream'
    $issue.uploads = @(@{ token = $upload.upload.token; filename = $fileName; content_type = 'application/octet-stream' })
}

$body = @{ issue = $issue } | ConvertTo-Json -Depth 4
Invoke-RestMethod -Uri "$RedmineUrl/issues/$IssueId.json" -Method Put -Headers $headers -Body $body -ContentType 'application/json'

# Read it back, so the script reports what the ticket really holds.
$check = (Invoke-RestMethod -Uri "$RedmineUrl/issues/$IssueId.json?include=journals,attachments" -Headers $headers).issue
[pscustomobject]@{
    Issue       = $IssueId
    Notes       = $check.journals.Count
    Attachments = ($check.attachments.filename -join ', ')
    LastNote    = ($check.journals | Select-Object -Last 1).notes
}
