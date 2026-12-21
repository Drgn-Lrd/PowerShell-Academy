<#
    Day 12 example: set the logon banner one of two ways, then read it back both ways.

    -Method Registry writes the two registry values directly.
    -Method Secedit exports the security policy, changes the two lines and applies it.
    Either way, the script reads the banner back from the registry and from a fresh
    secedit export, so you can see both doors agree.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [string]$Caption = 'Notice',
    [string]$Text = 'Authorized use only. Activity on this server is monitored.',
    [ValidateSet('Registry', 'Secedit')]
    [string]$Method = 'Registry'
)

$key = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System'
$inf = 'C:\Lab\secpol.inf'

$before = Get-ItemProperty -Path $key -Name LegalNoticeCaption, LegalNoticeText
"Before: caption '$($before.LegalNoticeCaption)', text '$($before.LegalNoticeText)'"

if ($PSCmdlet.ShouldProcess($env:COMPUTERNAME, "Set the logon banner with $Method")) {
    if ($Method -eq 'Registry') {
        Set-ItemProperty -Path $key -Name LegalNoticeCaption -Value $Caption
        Set-ItemProperty -Path $key -Name LegalNoticeText -Value $Text
    }
    else {
        secedit /export /cfg $inf | Out-Null
        # In the template, a comma starts a new line of the banner, so swap commas for semicolons.
        $safeText = $Text -replace ',', ';'
        (Get-Content -Path $inf) `
            -replace 'LegalNoticeCaption=1,.*', "LegalNoticeCaption=1,""$Caption""" `
            -replace 'LegalNoticeText=7,.*', "LegalNoticeText=7,$safeText" |
            Set-Content -Path $inf
        secedit /configure /db C:\Lab\secpol.sdb /cfg $inf /areas SECURITYPOLICY | Out-Null
    }
}

# Read it back both ways.
$after = Get-ItemProperty -Path $key -Name LegalNoticeCaption, LegalNoticeText
"Registry now: caption '$($after.LegalNoticeCaption)', text '$($after.LegalNoticeText)'"

secedit /export /cfg $inf | Out-Null
'secedit now:'
Select-String -Path $inf -Pattern 'LegalNotice' | ForEach-Object { '  ' + $_.Line.Split('\')[-1] }
