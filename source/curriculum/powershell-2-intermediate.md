# PowerShell, Month 2: Intermediate

**By the end:** you write scripts other people can run safely: they take parameters, handle errors, log what they changed, and support `-WhatIf`. You also learn that most jobs can be written several ways in PowerShell, and when each one is the right tool.

## Day 1: Scripts that take input
- **Covers:** `param()` blocks, types, defaults, mandatory parameters, validation attributes.
- **Lab:** add parameters and validation to your Month 1 capstone.

## Day 2: Functions
- **Covers:** from script to function, return values vs output, scope.
- **Lab:** split the capstone into small functions.

## Day 3: Advanced functions
- **Covers:** `[CmdletBinding()]`, `Write-Verbose`, `SupportsShouldProcess` so your own functions get `-WhatIf` and `-Confirm`.
- **Lab:** make a function that changes a file support `-WhatIf`.

## Day 4: Pipeline input to your functions
- **Covers:** `ValueFromPipeline`, `ValueFromPipelineByPropertyName`, `begin`, `process` and `end`.
- **Lab:** pipe a server list straight into your function.

## Day 5: Errors, part 1
- **Covers:** terminating vs non-terminating errors, `-ErrorAction`, `$Error`, `$?`.
- **Lab:** make a command fail on purpose and read every part of the error.

## Day 6: Errors, part 2
- **Covers:** `try`, `catch`, `finally`, `throw`, writing error messages that say which server and what to do next.
- **Lab:** wrap the remote inventory in error handling so one dead server doesn't stop the run.

## Day 7: Logging what you changed
- **Covers:** `Start-Transcript`, writing your own log lines, what a good log line holds (who, when, which server, before and after).
- **Lab:** add a log to a script that changes a file, then use the log to prove exactly what changed.

## Day 8: Files and text
- **Covers:** `Get-Content`, `Set-Content`, `Add-Content`, `Select-String`, encoding traps (UTF-8 with and without a BOM in 5.1).
- **Lab:** search a folder of config files for a string and report file and line number.

## Day 9: Regular expressions for admins
- **Covers:** string methods and `-like` first (`.Contains()`, `.StartsWith()`, `.Split()`, `.Replace()`), then the same jobs with `-match`, `-replace`, `$Matches` and capture groups; when regex is worth it and how to read one you didn't write.
- **Lab:** pull every IP address and error code out of a set of sample log files.

## Day 10: XML, JSON and CSV
- **Covers:** reading and changing `web.config` style XML and `appsettings.json` style JSON safely, keeping the file valid, comparing before and after.
- **Lab:** change one value in an XML and a JSON file, then prove nothing else changed.

## Day 11: Certificates with PowerShell
- **Covers:** finding certificates by subject, expiry and template; thumbprint formats (spaces, case, hidden characters); private key checks.
- **Lab:** write a function that reports certificates by expiry date and flags any without a private key.

## Day 12: One setting, many ways
- **Covers:** the same setting changed from PowerShell three ways: through a dedicated cmdlet where one exists, through a built-in tool like `secedit` or `auditpol`, and directly in the registry with `Set-ItemProperty`; reading it back each way; which one wins when Group Policy also sets it.
- **Lab:** set the logon banner text on a lab server through `secedit`, then the registry, and read it back each time. Compare the scripts for each way.

## Day 13: Scripts that change things safely
- **Covers:** back up first, change, read back to verify, stop and roll back on any error, then restart only what needs it; why this beats hand-editing several files.
- **Lab:** write a script with `-WhatIf` that replaces one value across several sample config files, verifies each file, rolls back if any check fails, and logs every step.

## Day 14: Credentials done right
- **Covers:** `Get-Credential`, `PSCredential`, the SecretManagement module, why passwords never go in scripts, logs or transcripts.
- **Lab:** replace a hard-coded password in a sample script with a stored secret.

## Day 15: Remoting at scale
- **Covers:** `Invoke-Command` against a list, throttling, collecting results per server, reporting failures by exact name.
- **Lab:** run the certificate check against the whole lab list and produce a pass/fail per server name.

## Day 16: Running scripts unattended
- **Covers:** scheduled tasks, service accounts and gMSAs, where output and logs go, alerting on failure.
- **Lab:** schedule the certificate check to run daily on the lab server.

## Day 17: Modules
- **Covers:** what a module is, `Import-Module`, building a `.psm1` and a manifest.
- **Lab:** package your certificate functions as a module.

## Day 18: REST APIs
- **Covers:** `Invoke-RestMethod` vs `Invoke-WebRequest`; reading and sending JSON; API keys kept in SecretManagement, never in the script.
- **Lab:** read data from a lab web API, filter it, and send a small JSON update back.

## Day 19: Comments, help and readable code
- **Covers:** comment-based help inside functions, including `.PARAMETER` for each parameter and several `.EXAMPLE` blocks; where help can go (top of a script, inside or above a function); `#region` to organize long scripts; naming, splatting and consistent formatting; comments that explain why rather than what.
- **Lab:** add full help to every function in your certificate module, then refactor a messy sample script and have a classmate read it cold.

## Day 20: Capstone
- **Build:** a scheduled certificate expiry report against a list of exact server names that writes a log and an HTML report, and flags anything expiring within 60 days.
