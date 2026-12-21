<#
.SYNOPSIS
    A small window for restarting LabApp: pick servers from a list, preview,
    confirm, and see the result for each server.

.DESCRIPTION
    Run this on your lab VM: the practice console can't open windows.
    The window only collects choices and shows results; the work is done by
    Invoke-SiteRestart, which also runs fine without the window.

.EXAMPLE
    .\day-15-Show-RestartWindow.ps1
#>
[CmdletBinding()]
param(
    [string[]]$Servers = @('LAB-WEB01', 'LAB-WEB02')
)

function Invoke-SiteRestart {
    [CmdletBinding(SupportsShouldProcess)]
    param([Parameter(Mandatory)][string[]]$ComputerName)
    foreach ($name in $ComputerName) {
        if ($PSCmdlet.ShouldProcess($name, 'Restart LabAppPool')) {
            try {
                Invoke-Command -ComputerName $name -ScriptBlock { Restart-WebAppPool -Name LabAppPool } -ErrorAction Stop
                "$name : restarted"
            } catch {
                "$name : FAILED - $($_.Exception.Message)"
            }
        } else {
            "$name : preview only, nothing changed"
        }
    }
}

Add-Type -AssemblyName System.Windows.Forms

$form = New-Object System.Windows.Forms.Form
$form.Text = 'Restart LabApp'
$form.Size = New-Object System.Drawing.Size(380, 400)
$form.StartPosition = 'CenterScreen'

$label = New-Object System.Windows.Forms.Label
$label.Text = 'Pick one or more servers (Ctrl+click for several):'
$label.Location = New-Object System.Drawing.Point(10, 10)
$label.AutoSize = $true
$form.Controls.Add($label)

$list = New-Object System.Windows.Forms.ListBox
$list.Location = New-Object System.Drawing.Point(10, 32)
$list.Size = New-Object System.Drawing.Size(340, 90)
$list.SelectionMode = 'MultiExtended'
$list.Items.AddRange($Servers)
$form.Controls.Add($list)

$preview = New-Object System.Windows.Forms.CheckBox
$preview.Text = 'Preview only (nothing changes)'
$preview.Checked = $true
$preview.Location = New-Object System.Drawing.Point(10, 130)
$preview.AutoSize = $true
$form.Controls.Add($preview)

$results = New-Object System.Windows.Forms.TextBox
$results.Multiline = $true
$results.ReadOnly = $true
$results.ScrollBars = 'Vertical'
$results.Location = New-Object System.Drawing.Point(10, 200)
$results.Size = New-Object System.Drawing.Size(340, 140)
$form.Controls.Add($results)

$run = New-Object System.Windows.Forms.Button
$run.Text = 'Run'
$run.Location = New-Object System.Drawing.Point(10, 160)
$run.Add_Click({
    $picked = @($list.SelectedItems)
    if (-not $picked) { $results.Text = 'Pick at least one server.'; return }
    if (-not $preview.Checked) {
        $answer = [System.Windows.Forms.MessageBox]::Show("Restart LabAppPool on:`r`n$($picked -join "`r`n")", 'Confirm', 'YesNo', 'Warning')
        if ($answer -ne 'Yes') { $results.Text = 'Cancelled. Nothing changed.'; return }
    }
    $run.Enabled = $false
    $form.Cursor = 'WaitCursor'
    $lines = Invoke-SiteRestart -ComputerName $picked -WhatIf:$preview.Checked
    $results.Text = ($lines -join "`r`n")
    $form.Cursor = 'Default'
    $run.Enabled = $true
})
$form.Controls.Add($run)

[void]$form.ShowDialog()
$form.Dispose()
