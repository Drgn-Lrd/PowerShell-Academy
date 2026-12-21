# Session 4: Pester: tests for your servers

**Goal:** use Pester to check that servers are the way they should be, by name, and get a pass or fail report you can run after every change and every night.

**Time:** about 40 minutes, including the exercise.

## Read

### Tests aren't only for code

Session 3 tested a function. The same tools can test a **server**: is W3SVC running, does the site answer on 443, is there enough disk, is the certificate good for another 30 days, is SMBv1 off? These are called **infrastructure tests** or **operational validation**, and they answer the question every change ends with: "is everything actually right now?"

You've written checks like these all through the courses. Pester gives them a standard shape, readable names, and a pass or fail result for each one.

### One test file, many servers

```{.powershell .no-try}
BeforeDiscovery {
    $servers = Get-Content -Path C:\Lab\servers.txt
}

Describe 'Web server <_>' -ForEach $servers {
    It 'answers on port 443' {
        (Test-NetConnection -ComputerName $_ -Port 443).TcpTestSucceeded | Should -BeTrue
    }
    It 'has W3SVC running' {
        $status = Invoke-Command -ComputerName $_ -ScriptBlock { (Get-Service -Name W3SVC).Status.ToString() }
        $status | Should -Be 'Running'
    }
    It 'has at least 10 percent free on C:' {
        $c = Get-CimInstance -ClassName Win32_LogicalDisk -Filter "DeviceID='C:'" -ComputerName $_
        $c.FreeSpace / $c.Size | Should -BeGreaterOrEqual 0.10
    }
}
```

- **`BeforeDiscovery`** runs first, when Pester works out which tests exist. Reading the server list here means each server gets its own block of tests.
- **`-ForEach $servers`** repeats the `Describe` once per server, and **`<_>`** puts the server's name in the title, so the report says exactly which server failed what.
- Inside, **`$_`** is the current server.

### Running and keeping the results

```{.powershell .no-try}
$config = New-PesterConfiguration
$config.Run.Path = '.\WebServers.Tests.ps1'
$config.Output.Verbosity = 'Detailed'
$config.TestResult.Enabled = $true
$config.TestResult.OutputPath = 'C:\Lab\Reports\web-tests.xml'
$result = Invoke-Pester -Configuration $config
"$($result.PassedCount) passed, $($result.FailedCount) failed"
```

The XML file is a standard test-results format that pipelines and dashboards can read, and it's evidence: every server, every check, pass or fail, on that date.

### When to run them

- **After every change,** on the servers the change touched. "Done" means the tests pass.
- **Every night** from a scheduled task or pipeline, so drift shows up the next morning, not when users notice.
- **Before a change,** to know the starting point. A test that was already failing isn't your change's fault, and now you can prove it.

### Read-only, always

Infrastructure tests **look**, they never **fix**. A test that restarts a stopped service hides the problem and changes servers without a change record. Fixing is a separate, deliberate step (and configuration as code, Session 6, is the tidy way to do it).

!!! info "Automate it"
    Put the server checks you do by hand after a change into a test file, once. From then on, "verify on every server" is one command and a report, not ten minutes of logging on and looking.

!!! success "Name it"
    Each test result names its server. A server that didn't answer fails its tests rather than disappearing from the report, so "all passed" really means every server on the list was checked and passed.

!!! warning "Security"
    Infrastructure tests run against real servers with real credentials. Keep them read-only, run them with an account that has only the rights to look, and protect the results: a list of every failed security check on every server is valuable to an attacker.

## Try it

The lab console doesn't have Pester, so here's the same idea in plain PowerShell: three checks on each server, with a pass or fail for each, and a server that doesn't exist to show what happens then:

```powershell
function Test-That {
    param([string]$Server, [string]$Name, [scriptblock]$Test)
    try   { $ok = & $Test; $result = if ($ok) { 'Passed' } else { 'FAILED' } }
    catch { $result = 'FAILED: could not check' }
    [pscustomobject]@{ Server = $Server; Test = $Name; Result = $result }
}

$results = foreach ($server in 'LAB-WEB01', 'LAB-WEB02', 'LAB-FAKE99') {
    Test-That $server 'answers on port 443' {
        (Test-NetConnection -ComputerName $server -Port 443 -WarningAction SilentlyContinue).TcpTestSucceeded
    }
    Test-That $server 'W3SVC is running' {
        (Invoke-Command -ComputerName $server -ScriptBlock { (Get-Service -Name W3SVC).Status.ToString() } -ErrorAction Stop) -eq 'Running'
    }
    Test-That $server 'C: has at least 10 percent free' {
        $c = Get-CimInstance -ClassName Win32_LogicalDisk -Filter "DeviceID='C:'" -ComputerName $server -ErrorAction Stop
        ($c.FreeSpace / $c.Size) -ge 0.10
    }
}
$results | Format-Table -AutoSize
```

LAB-WEB02's C: drive is under 10 percent free, and LAB-FAKE99 fails everything because it can't be reached. It doesn't vanish from the report, and "could not check" is a failure, not a pass. In Pester, those would be red lines with the server's name in them.

## Exercise

On your lab VM, with Pester 5:

1. Write `WebServers.Tests.ps1` with the three tests in the reading, reading the server list in `BeforeDiscovery`.
2. Add a fourth test: the site's certificate on 443 is good for at least 30 more days.
3. Run it with `-Output Detailed`. Then stop W3SVC on one lab server and run it again. Is the failure clear about which server?
4. Start W3SVC again. Run it with a configuration that saves the XML results, and open the file.
5. Add a server name that doesn't exist to the list. Does it fail, or quietly drop out? Make sure it fails.
6. Schedule the tests to run nightly on your lab VM and write the summary line to a log.

## Check yourself

1. What question do infrastructure tests answer?

    ??? question "Answer"
        Whether each server is actually the way it should be right now: services, ports, disk, certificates, settings.

2. What do `-ForEach $servers` and `<_>` do on a `Describe`?

    ??? question "Answer"
        Repeat the tests once per server and put each server's name in the title, so the report says which server failed what.

3. Why read the server list in `BeforeDiscovery`?

    ??? question "Answer"
        Pester works out which tests exist before running them, so the list has to be known at discovery for each server to get its own tests.

4. Why shouldn't a test restart a stopped service?

    ??? question "Answer"
        Tests look and report. Fixing hides the problem and changes a server without a change record.

5. A server doesn't answer. What should its tests show?

    ??? question "Answer"
        Failed, by name. A server that drops out of the report makes "all passed" untrue.
