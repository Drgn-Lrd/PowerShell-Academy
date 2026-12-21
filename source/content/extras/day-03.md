# Session 3: Pester: tests for your functions

**Goal:** write automated tests for a PowerShell function with Pester, run them in one command, and use them to catch mistakes before anyone else does.

**Time:** about 45 minutes, including the exercise.

## Read

### Why test a script?

You already test scripts: you run them in the lab and look at the output. The trouble is that you do it once, by eye, and only for the cases you thought of that day. Change the script six months later and you'd have to remember and repeat all of it.

An **automated test** is a few lines of code that run your function with known inputs and check the answer. Write it once, and it runs in seconds every time anything changes. **Pester** is PowerShell's test framework: free, from the PowerShell community, and the standard way to test PowerShell code.

### Getting Pester 5

Windows Server 2022 includes a very old Pester (3.4) that the modern syntax doesn't work with. Install Pester 5 beside it, from your approved repository. Because the built-in copy is signed differently, the old installer needs an extra switch; PSResourceGet doesn't:

```{.powershell .no-try}
Install-PSResource -Name Pester                    # PSResourceGet
Install-Module -Name Pester -Force -SkipPublisherCheck   # or PowerShellGet
Import-Module -Name Pester -MinimumVersion 5.0
```

### The shape of a test file

Tests go in a file next to the script, named the same with `.Tests.ps1` on the end. For `Get-DiskFree.ps1`, that's `Get-DiskFree.Tests.ps1`:

```{.powershell .no-try}
BeforeAll {
    . $PSScriptRoot\Get-DiskFree.ps1     # load the function being tested
}

Describe 'Get-DiskFree' {
    It 'returns 25 for 50 GB free of 200 GB' {
        Get-DiskFree -SizeGB 200 -FreeGB 50 | Should -Be 25
    }
    It 'rounds to one decimal place' {
        Get-DiskFree -SizeGB 3 -FreeGB 1 | Should -Be 33.3
    }
    It 'throws when the size is 0' {
        { Get-DiskFree -SizeGB 0 -FreeGB 5 } | Should -Throw
    }
}
```

- **`Describe`** groups the tests for one thing.
- **`It`** is one test, named for what should be true. A good name reads like a sentence.
- **`Should`** checks the result: `-Be`, `-BeTrue`, `-BeNullOrEmpty`, `-Match`, `-Contain`, `-Throw`, `-BeGreaterThan` and more.
- **`BeforeAll`** runs once before the tests, to load what they need.

Run them:

```{.powershell .no-try}
Invoke-Pester -Path .\Get-DiskFree.Tests.ps1 -Output Detailed
```

Each `It` shows as passed (green) or failed (red, with the expected and actual values).

### Many cases, one test

When the same check runs with different numbers, list the cases instead of copying the test:

```{.powershell .no-try}
It 'returns <Expected> for <Free> GB free of <Size> GB' -ForEach @(
    @{ Size = 200; Free = 50;  Expected = 25 }
    @{ Size = 100; Free = 0;   Expected = 0 }
    @{ Size = 100; Free = 100; Expected = 100 }
) {
    Get-DiskFree -SizeGB $Size -FreeGB $Free | Should -Be $Expected
}
```

### Testing without touching servers: mocks

A function that calls `Get-CimInstance` or `Restart-Service` shouldn't hit a real server during a test. **`Mock`** replaces a command with a fake for the length of the test:

```{.powershell .no-try}
It 'warns about a drive under 10 percent' {
    Mock Get-CimInstance { [pscustomobject]@{ DeviceID = 'D:'; Size = 100GB; FreeSpace = 5GB } }
    (Get-LowDisk -ComputerName LAB-WEB01).DeviceID | Should -Be 'D:'
    Should -Invoke Get-CimInstance -Times 1
}
```

The test checks your logic with a pretend disk, runs anywhere, and can't break anything. `Should -Invoke` checks the mocked command was called, which is also how you test that a function **didn't** call `Remove-Item` when it shouldn't.

### What makes a good test

- **One behavior per `It`,** with a name that says what should happen.
- **The edges, not just the middle:** zero, empty, missing, the biggest value, the wrong type.
- **Every bug gets a test.** When you fix a bug, first write a test that fails because of it, then fix it and watch it pass. That bug can never come back unnoticed.

!!! info "Automate it"
    Run the tests on every change: before you commit, and automatically on every pull request (Session 2). A pull request with a red test doesn't get merged.

!!! warning "Security"
    Tests run your code, so a test file is code too: review it like a script. Use mocks for anything that changes a system, so running the tests can never restart a service or delete a file. Never put real credentials in a test.

## Try it

The lab console doesn't have Pester, but the idea is simple enough to show with plain PowerShell. This tiny `Test-That` does what `It` and `Should` do: runs a check and reports passed or failed. Five tests for `Get-DiskFree`:

```powershell
. C:\Lab\Extras\Get-DiskFree.ps1

function Test-That {
    param([string]$Name, [scriptblock]$Test)
    try   { $ok = & $Test; $result = if ($ok) { 'Passed' } else { 'FAILED' } }
    catch { $result = "FAILED: $($_.Exception.Message)" }
    [pscustomobject]@{ Test = $Name; Result = $result }
}

$results = @(
    Test-That '50 free of 200 is 25 percent' { (Get-DiskFree -SizeGB 200 -FreeGB 50) -eq 25 }
    Test-That 'rounds to one decimal place'  { (Get-DiskFree -SizeGB 3 -FreeGB 1) -eq 33.3 }
    Test-That 'a full drive is 0 percent'    { (Get-DiskFree -SizeGB 100 -FreeGB 0) -eq 0 }
    Test-That 'size 0 throws an error'       { try { Get-DiskFree -SizeGB 0 -FreeGB 5; $false } catch { $true } }
    Test-That 'free more than size is wrong' { (Get-DiskFree -SizeGB 100 -FreeGB 150) -le 100 }
)
$results
```

Four pass. The last one fails: `Get-DiskFree` happily reports 150 percent free when the free space is more than the size, which can only mean bad input. That's a bug you might never have spotted by eye, and the test found it in under a second. The fix is one more check in the function, and the test stays to make sure it never comes back.

## Exercise

On your lab VM:

1. Install Pester 5 from your approved source and check the version with `Get-Module -Name Pester -ListAvailable`.
2. Copy `C:\Lab\Extras\Get-DiskFree.ps1` from the practice console (or write it out) and create `Get-DiskFree.Tests.ps1` with the three tests in the reading. Run them.
3. Add a test that free space can't be more than the size. Watch it fail, then fix the function with a check that throws, and watch it pass.
4. Turn your value tests into one `It` with `-ForEach` and four cases.
5. Write a function of your own that calls `Get-CimInstance`, and test it with `Mock` so the test never touches a server.
6. Break the function on purpose. Do the tests catch it?

## Check yourself

1. What's a test file for `Restart-LabPool.ps1` called?

    ??? question "Answer"
        Restart-LabPool.Tests.ps1, next to the script.

2. What do `Describe`, `It` and `Should` do?

    ??? question "Answer"
        Describe groups tests, It is one test named for what should be true, and Should checks a result.

3. How do you test that a block of code throws an error?

    ??? question "Answer"
        Put the code in braces and pipe it to Should -Throw: { ... } | Should -Throw.

4. Why use `Mock` in a test?

    ??? question "Answer"
        To replace a command like Get-CimInstance or Restart-Service with a fake, so the test checks your logic without touching real servers.

5. You've just fixed a bug. What should you write first?

    ??? question "Answer"
        A test that fails because of the bug, so it can never come back unnoticed.
