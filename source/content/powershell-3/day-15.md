# Day 15: GUIs for coworkers

**Goal:** put a simple Windows Forms window in front of a script so coworkers pick from a list instead of typing values, and know when a window helps and when it just hides what's happening.

**Time:** about 20 minutes reading, 40 minutes lab on your lab VM.

## Read

### When a window helps

A window in front of a script is worth it when:

- the people running it aren't comfortable at a prompt, and would otherwise call you;
- the main risk is a **typo** in a value: a server name, a site name, a date;
- the choices come from a fixed list, so picking is safer than typing.

It's not worth it, and can be harmful, when:

- the script is run by people who'd be faster with parameters and `-WhatIf`;
- the window **hides** what the script does: a single "Fix it" button with no preview and no log;
- the script needs to run unattended, on a schedule or across many servers.

A good rule: **the window should only collect choices and show results.** The real work stays in a function with parameters, `-WhatIf` and logging, which you can test and run without the window.

### Out-GridView: a window with no code

Before writing a form, check whether `Out-GridView -PassThru` is enough. It shows any objects in a sortable, filterable grid, and returns the rows someone selects:

```{.powershell .no-try}
$picked = Get-Content -Path C:\Lab\servers.txt | Out-GridView -Title 'Pick the servers' -PassThru
Restart-LabSite -ComputerName $picked -WhatIf
```

It needs the PowerShell ISE feature or a desktop session, and it's in Windows PowerShell 5.1 out of the box.

### Windows Forms basics

**Windows Forms** is the .NET library behind classic Windows dialog boxes. A form is built from **controls**: labels, list boxes, check boxes, buttons, text boxes. Each has a position and size in pixels, and **events** like `Add_Click` that run a script block.

```{.powershell .no-try}
Add-Type -AssemblyName System.Windows.Forms

$form = New-Object System.Windows.Forms.Form
$form.Text = 'Restart LabApp'
$form.Size = New-Object System.Drawing.Size(360, 300)
$form.StartPosition = 'CenterScreen'

$list = New-Object System.Windows.Forms.ListBox
$list.Location = New-Object System.Drawing.Point(10, 10)
$list.Size = New-Object System.Drawing.Size(320, 120)
$list.SelectionMode = 'MultiExtended'
$list.Items.AddRange(@('LAB-WEB01', 'LAB-WEB02'))
$form.Controls.Add($list)

$ok = New-Object System.Windows.Forms.Button
$ok.Text = 'OK'
$ok.Location = New-Object System.Drawing.Point(10, 140)
$ok.DialogResult = [System.Windows.Forms.DialogResult]::OK
$form.AcceptButton = $ok
$form.Controls.Add($ok)

if ($form.ShowDialog() -eq 'OK') { $list.SelectedItems }
```

`ShowDialog()` shows the window and waits until it closes. Setting `DialogResult` on a button makes clicking it close the form and return that result.

### STA mode

Windows Forms needs the PowerShell window to run in **STA** (single-threaded apartment) mode. Windows PowerShell 5.1 starts in STA by default, and so does the ISE, so this usually just works. If you start a form from a scheduled task or another program, start PowerShell with `-STA`. Check with:

```{.powershell .no-try}
[System.Threading.Thread]::CurrentThread.ApartmentState
```

### Keeping the window responsive

While a button's script block runs, the window can't redraw or respond, so a long task makes it look frozen and people click again or close it. For short tasks, disable the button while it runs and set the mouse cursor to wait. For long ones, run the work as a background job (Day 14) and check on it with a timer, or show progress in a text box after each server.

### Safety in a window

Everything from Month 3 still applies, and a window makes some of it easier:

- **A Preview check box, ticked by default**, that runs with `-WhatIf` and shows the plan.
- **A confirmation dialog** that names the servers before anything changes.
- **A results box** that shows each server and its result, not just "Done".
- **The same log** as when the function runs without the window.

!!! warning "Security"
    A window doesn't give anyone rights they don't have: the script still runs as the person who opened it. Never embed credentials in a GUI script to "let the help desk do it". For that, put the window in front of a JEA endpoint (Day 8), so the window collects choices and JEA decides what's allowed.

!!! tip "Same command, different spelling"
    You'll see controls created as `New-Object System.Windows.Forms.Button`, as `[System.Windows.Forms.Button]::new()`, or with properties set in one go: `New-Object System.Windows.Forms.Button -Property @{ Text = 'OK'; Location = '10, 140' }`. They make the same control.

## Try it

The practice console runs in your browser, so it can't open Windows Forms windows. What you can do here is the important half: the function the window calls. Keeping it separate is what makes a GUI script safe to test.

```powershell
function Invoke-SiteRestart {
    [CmdletBinding(SupportsShouldProcess)]
    param(
        [Parameter(Mandatory)]
        [ValidateSet('LAB-WEB01', 'LAB-WEB02')]
        [string[]]$ComputerName
    )
    foreach ($name in $ComputerName) {
        if ($PSCmdlet.ShouldProcess($name, 'Restart LabAppPool')) {
            Invoke-Command -ComputerName $name -ScriptBlock { Restart-WebAppPool -Name LabAppPool }
            [pscustomobject]@{ Server = $name; Result = 'Restarted'; Time = Get-Date }
        } else {
            [pscustomobject]@{ Server = $name; Result = 'Preview only'; Time = Get-Date }
        }
    }
}
```

This is what the window's **Run** button will do, with Preview ticked and then unticked:

```powershell
Invoke-SiteRestart -ComputerName LAB-WEB01, LAB-WEB02 -WhatIf
Invoke-SiteRestart -ComputerName LAB-WEB01
```

And the typo the window is there to prevent:

```powershell
Invoke-SiteRestart -ComputerName LAB-WEB2
```

## Example script

```powershell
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
```

!!! note "More than one way"
    Two genuinely different ways to give coworkers something to click:

    - **A Windows Forms window**, as here: full control over the layout, the preview box and the confirmation, but you write and maintain every control.
    - **`Out-GridView -PassThru`** to pick from a list, followed by the normal function with `-WhatIf`: no form code at all, and often enough.

!!! info "Automate it"
    A window that stops one mistyped server name a month is worth its hundred lines. Keep the window script in the same module as the function, and give it the same review and signing (Day 5), because coworkers will trust it more than a prompt.

## Lab

Do this lab on your lab VM, in the ISE or a Windows PowerShell window.

1. In the practice console: run the **Try it** blocks. What does the `ValidateSet` do with the typo `LAB-WEB2`?
2. On your lab VM: save the example script and run it. Pick a server and press **Run** with Preview ticked. What does the results box say?
3. Untick Preview and run again. What does the confirmation dialog show? Press **No**: what changed?
4. Try `Out-GridView -PassThru` with the same server list. Which would your coworkers find easier?
5. Change the example so the server list comes from a text file (`Get-Content`), and add a third server name that doesn't exist. What does the results box show for it?
6. Pick one of your own scripts that coworkers ask you to run. Write down which values they'd pick from a list, what the preview should show, and whether a window or `Out-GridView` is the better fit.

## Check yourself

1. Why keep the work in a separate function instead of inside the button's click handler?

    ??? question "Answer"
        The function can be tested and run without the window, with parameters, `-WhatIf` and logging. The window only collects choices and shows results.

2. What does `ShowDialog()` do?

    ??? question "Answer"
        Shows the form and waits until it's closed, then returns the dialog result, such as `OK`.

3. Why does a long task make a form look frozen?

    ??? question "Answer"
        The window can't redraw or respond while the click handler is still running.

4. The help desk needs to restart IIS but isn't admin. Is a GUI with an admin password inside the answer?

    ??? question "Answer"
        No. Embedded credentials leak. Put the window in front of a JEA endpoint, which allows only the restart.
