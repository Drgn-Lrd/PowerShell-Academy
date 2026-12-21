# IIS administration

**Stack:** IIS 10 on Windows Server 2022, managed with IIS Manager, appcmd and PowerShell (IISAdministration and WebAdministration).

**By the end:** you can build, secure, tune and troubleshoot IIS sites and app pools across several servers, keep load-balanced servers identical, and prove every change per server. More advanced and more focused than the IIS days in the Sysadmin course.

Best taken after the Sysadmin course (Days 12 to 14).

## Day 1: How IIS handles a request
- **Covers:** HTTP.sys, WAS, worker processes, modules and handlers, and where each step can fail; what the status code and substatus tell you about which step failed.
- **Lab:** follow one request through the pieces, and match three error codes to the step that produced them.

## Day 2: applicationHost.config and web.config, in depth
- **Covers:** configuration sections, inheritance and locking, location tags, configuration history and backups, and editing safely with appcmd and PowerShell.
- **Lab:** find where a setting is really coming from for one folder, and restore a config from history.

## Day 3: App pools: identity, recycling and health
- **Covers:** app pool identities and service accounts, recycling schedules and memory limits, rapid-fail protection, idle time-out and start mode, and when each setting matters.
- **Lab:** tune an app pool for an always-on app, and make one fail on purpose to watch rapid-fail protection.

## Day 4: Bindings, host names and SNI at scale
- **Covers:** many sites on one server, host headers, SNI and the central certificate store, and finding binding clashes across servers.
- **Lab:** add three sites with host names to two servers, and check both match.

## Day 5: HTTPS done properly
- **Covers:** TLS versions and cipher suites on Windows Server 2022, HSTS, redirecting http to https, and checking a server's TLS settings with PowerShell and the registry.
- **Lab:** check and fix the TLS settings on a lab server against a baseline.

## Day 6: Authentication and authorization
- **Covers:** anonymous, Windows and basic authentication, Kerberos and service principal names for app pool accounts, and URL authorization rules.
- **Lab:** set Windows authentication on a site and fix a planted Kerberos problem.

## Day 7: Hardening IIS
- **Covers:** the DISA IIS STIGs, request filtering, removing unused modules and handlers, headers that give away too much, directory browsing, and logging settings assessors check.
- **Lab:** check a lab server against five IIS STIG items and fix the failures.

## Day 8: URL Rewrite and ARR
- **Covers:** rewrite and redirect rules, reverse proxy with Application Request Routing, and how to read and test a rule before it goes live.
- **Lab:** add a redirect and a rewrite rule and test both with Invoke-WebRequest.

## Day 9: Deploying sites to many servers
- **Covers:** deployment packages, copying and verifying content by hash, configuration that differs per server, and keeping load-balanced servers identical.
- **Lab:** deploy a site to two servers with a script and prove both match, file and config.

## Day 10: Logging and log analysis
- **Covers:** W3C log fields, custom fields, logging to UTC, log rollover and cleanup, and answering questions from logs at scale with PowerShell.
- **Lab:** find the slowest pages and the busiest clients across two servers' logs.

## Day 11: Failed Request Tracing and deeper troubleshooting
- **Covers:** FREB rules and reading the trace, worker process dumps and when to ask for one, and the Windows events IIS writes.
- **Lab:** capture a trace for a planted error and find the module that failed.

## Day 12: Performance
- **Covers:** performance counters for IIS and ASP.NET, output caching and compression, request queues, and telling a slow app from a busy server.
- **Lab:** collect counters during a test load and say what limits the site.

## Day 13: Backup, restore and rebuild
- **Covers:** backing up IIS configuration and certificates, rebuilding a server's IIS from scripts, and testing that the rebuild matches.
- **Lab:** back up a lab server's IIS, rebuild it on a clean server, and compare.

## Day 14: IIS configuration as code
- **Covers:** describing sites, pools and bindings in a data file and applying it with a script, idempotent changes, and drift reports.
- **Lab:** apply one config file to two servers and report any drift.

## Day 15: Capstone
- **Run:** a new app goes live on two load-balanced servers: build the pools and sites from a config file, bind and harden HTTPS, deploy and verify by hash, test, then troubleshoot a planted failure, with every step in the ticket per server.
