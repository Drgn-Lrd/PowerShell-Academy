# Session 7: Automation beyond scripts

**Goal:** describe how a server should look instead of the steps to get there, check servers against that description, and know where scheduled scripts are heading: DSC v3 and running automation from pipelines and agents.

**Time:** about 45 minutes, including the exercise.

## Read

### Steps versus state

Most admin scripts are **steps**: stop this service, set that value, restart. They work, but they only say what to do once. Run the script again on a server that's already right and it may restart things for nothing; run it on a server that's half done and you can't be sure what you get.

**Configuration as code** describes the **state** instead: "on every web server, W3SVC is running and automatic, the print spooler is stopped and disabled, HTTP logging is installed". A tool then does three things with that description:

| Verb | What it does | Changes anything? |
| --- | --- | --- |
| **Get** | Reads how the server is now | No |
| **Test** | Compares now with the description: in state or not | No |
| **Set** | Changes only what's out of state | Yes, only the differences |

Running **Set** twice does nothing the second time, because everything is already in state. That's called being **idempotent**, and it's what makes configuration safe to run every night.

You've already done this by hand: the IIS course kept settings in a data file and the Expert course compared servers to a baseline. Configuration as code makes that the normal way of working, with the description kept in one reviewed file.

### Desired State Configuration, then and now

Windows PowerShell 5.1 includes **DSC** (often called DSC v1): you write a `Configuration` block, compile it to a MOF file, and the **Local Configuration Manager** on each server applies it and can keep checking. It works, but it's tied to Windows PowerShell and the LCM, and Microsoft isn't developing it further.

**DSC v3** is the new version, from Microsoft:

- **A command-line tool, `dsc`,** that you call when you want. There's no always-running agent on the server; your own scheduler, pipeline or management tool decides when to run it.
- **Configuration documents in YAML or JSON,** easy to read and review as text.
- **Resources in any language,** with adapters so existing PowerShell DSC resources still work.
- **Cross-platform,** and it doesn't need PowerShell to run, though PowerShell is the easiest way to drive it.

A configuration document has this shape. This one uses the classic Windows PowerShell Service resource through an adapter:

```yaml
resources:
- name: Classic Windows PowerShell resources
  type: Microsoft.Windows/WindowsPowerShell
  properties:
    resources:
    - name: Print spooler off
      type: PSDesiredStateConfiguration/Service
      properties:
        Name: Spooler
        State: Stopped
        StartupType: Disabled
```

and you run it with the same three verbs:

```{.powershell .no-try}
dsc config test --file .\web-baseline.dsc.yaml
dsc config set  --file .\web-baseline.dsc.yaml
```

The DSC documentation gives the exact schema line to put at the top of a document, and the resource names for the version you install. Check it there rather than trusting a course for details that are still changing.

### From scheduled tasks to pipelines and agents

Today most automation runs as a **scheduled task** on one server, as one account, logging to a file somewhere. That's fine for a few jobs, and hard to manage for many: who changed the script, which version ran, where's the output, did it fail last Tuesday?

The direction the industry is going:

- **The script and its configuration live in version control** (see the optional extras on Git), so every change is reviewed and recorded.
- **A pipeline or orchestration tool runs it,** through an **agent** on your network that has only the rights it needs. Every run has a log, a result and a history in one place.
- **Configuration is tested before it's set,** and the test results are the evidence.

You don't have to adopt all of that at once. The step that pays off first is writing your checks as **Test** (read-only, reports drift) separately from **Set** (fixes it, with `-WhatIf` first). That works the same in a scheduled task today and a pipeline later.

!!! example "Three ways"
    Keeping the print spooler off on every web server:

    - **Steps:** a script that runs `Stop-Service` and `Set-Service` on each server, every time, whatever state it's in.
    - **Test and set in PowerShell:** a data file says what you want, a test reports which servers drift, and a set fixes only those (Try it below).
    - **DSC v3:** a reviewed configuration document and `dsc config test` and `dsc config set`, run from your scheduler or pipeline.

!!! info "Automate it"
    Run the **test** half every night and send the drift report to the team. A server that drifts is a question to answer (who changed it, and why?) before anyone runs **set**. The report is also the evidence for audits: every server, by name, in state or not, on that date.

!!! success "Name it"
    A baseline applies to servers by name. Keep the list of which servers each baseline covers in the same reviewed place as the baseline, and make the drift report list every server, including the ones in state. A server missing from the report isn't "fine": it wasn't checked.

!!! warning "Security"
    A tool that can set configuration everywhere is a powerful account. Run it with the least rights that work, protect the configuration files like code (a change to them changes every server), and require review before a baseline change is applied. Never put passwords in configuration documents: use the secret approaches from Session 6.

## Try it

The lab has a baseline for the web servers in a data file. Read it:

```powershell
Get-Content -Path C:\Lab\PS7\web-baseline.psd1
```

Now the **test** half: compare each server with the baseline, and report every setting on every server, in state or not. Nothing here changes anything:

```powershell
$baseline = Import-PowerShellDataFile -Path C:\Lab\PS7\web-baseline.psd1
$servers  = 'LAB-WEB01', 'LAB-WEB02'
$names    = $baseline.Services.Name
$report = foreach ($server in $servers) {
    $actual = Invoke-Command -ComputerName $server -ScriptBlock {
        Get-Service -Name $using:names | Select-Object -Property Name, Status, StartType
    }
    foreach ($want in $baseline.Services) {
        $have = $actual | Where-Object Name -eq $want.Name
        [pscustomobject]@{
            Server  = $server
            Setting = "Service $($want.Name)"
            Want    = "$($want.Status), $($want.StartType)"
            Have    = "$($have.Status), $($have.StartType)"
            InState = ("$($have.Status)" -eq $want.Status) -and ("$($have.StartType)" -eq $want.StartType)
        }
    }
    $features = Get-WindowsFeature -ComputerName $server -Name $baseline.Features.Name
    foreach ($want in $baseline.Features) {
        $have = $features | Where-Object Name -eq $want.Name
        [pscustomobject]@{
            Server  = $server
            Setting = "Feature $($want.Name)"
            Want    = $want.Installed
            Have    = $have.Installed
            InState = $have.Installed -eq $want.Installed
        }
    }
}
$report | Format-Table -AutoSize
$report | Where-Object { -not $_.InState } | Measure-Object | Select-Object -ExpandProperty Count
```

Four settings drift: the print spooler on both servers, Remote Registry on LAB-WEB01, and HTTP tracing missing on LAB-WEB02. The **set** half would fix only those four, with `-WhatIf` first, and only after someone has asked why they drifted.

## Exercise

On your lab VM:

1. Write a baseline data file for one kind of lab server: three services and two features.
2. Write the test as a function, `Test-ServerBaseline -ComputerName -Path`, that returns one object per server per setting, like Try it.
3. Write `Set-ServerBaseline` with `[CmdletBinding(SupportsShouldProcess)]`, which changes only settings that are out of state. Run it with `-WhatIf`, then for real on a lab server, then run the test again.
4. Run the set a second time and confirm it changes nothing.
5. If your lab allows it, install DSC v3 from the approved source, write a configuration document for the same service settings, and run `dsc config test`.
6. Pick one of your team's scheduled scripts and rewrite its description as state ("these servers should have...") instead of steps.

## Check yourself

1. What are the three verbs of configuration as code, and which one changes things?

    ??? question "Answer"
        Get, Test and Set. Only Set changes anything, and only what's out of state.

2. What does idempotent mean here?

    ??? question "Answer"
        Running Set again on a server that's already in state changes nothing, so it's safe to run repeatedly.

3. How is DSC v3 different from the DSC in Windows PowerShell 5.1?

    ??? question "Answer"
        It's a command-line tool you call when you want, with no always-running agent, uses YAML or JSON documents, takes resources in any language, and is cross-platform.

4. A server drifts from the baseline. What comes before running Set?

    ??? question "Answer"
        Finding out who changed it and why. The drift may be a needed fix, or a sign of something wrong.

5. Why should the drift report list servers that are in state too?

    ??? question "Answer"
        So every server is accounted for by name. A server missing from the report wasn't checked.
