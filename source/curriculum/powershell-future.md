# PowerShell 7 and what's next

**Covers:** where PowerShell is going and what it means for scripts written in Windows PowerShell 5.1: PowerShell 7 (the cross-platform version once called PowerShell Core), the tools around it, and how to move at your own pace.

**By the end:** you can install PowerShell 7 next to 5.1, know what changes for your scripts, use the new features that save time, and decide which scripts move and which stay.

Self-paced. Best taken after the Intermediate course.

## Session 1: Windows PowerShell and PowerShell 7
- **Covers:** why there are two (Windows PowerShell 5.1 is part of Windows and finished; PowerShell 7 is the one that gets new features), the name changes (PowerShell Core, then PowerShell 7), support lifecycles, and running both side by side.
- **Exercise:** install PowerShell 7 on a lab machine and compare `$PSVersionTable` in both.

## Session 2: What changes for your scripts
- **Covers:** modules that work, modules that need the Windows compatibility layer, commands that were removed or changed, default encodings (UTF-8 without a BOM), and testing a 5.1 script in 7.
- **Exercise:** run three of your course scripts in PowerShell 7 and fix what breaks.

## Session 3: New language features
- **Covers:** the ternary operator, pipeline chain operators (`&&` and `||`), null-coalescing (`??` and `??=`), and `ForEach-Object -Parallel` for running work on many servers at once.
- **Exercise:** rewrite a loop over servers with `-Parallel` and compare the time.

## Session 4: Windows Terminal and VS Code
- **Covers:** Windows Terminal profiles, VS Code with the PowerShell extension as the successor to the ISE (which won't support PowerShell 7), debugging and formatting in VS Code.
- **Exercise:** set up VS Code, open a course script, set a breakpoint and step through it.

## Session 5: Remoting over SSH and cross-platform
- **Covers:** PowerShell remoting over SSH as well as WinRM, managing Linux machines, and what cross-platform means for paths and line endings.
- **Exercise:** connect to a lab machine over SSH remoting and run a command.

## Session 6: Secrets, modules and the gallery
- **Covers:** SecretManagement in 7, PSResourceGet (the newer way to install modules), internal repositories, and signing modules.
- **Exercise:** install a module from an internal repository with PSResourceGet.

## Session 7: Automation beyond scripts
- **Covers:** where scheduled scripts are heading: Desired State Configuration v3, configuration as code, and running automation from pipelines and agents.
- **Exercise:** describe one of your scheduled tasks as configuration instead of steps.

## Session 8: AI and the shell
- **Covers:** AI assistants that suggest and explain commands, predictive IntelliSense in PSReadLine, and checking AI-written code before you run it (with the AI course's rules on what never goes into a prompt).
- **Exercise:** have an assistant explain a script you didn't write, and check its explanation line by line.

## Session 9: Planning the move
- **Covers:** deciding which scripts move to 7 and which stay on 5.1, testing, and keeping both working during the change.
- **Exercise:** sort your team's scripts into move now, move later and stay, with a reason for each.

## Session 10: Keeping up
- **Covers:** where to follow what's coming (release notes, the PowerShell team blog, RFCs), preview releases, and a habit for trying new versions in the lab first.
- **Exercise:** read the latest release notes and list the changes that matter to your scripts.
