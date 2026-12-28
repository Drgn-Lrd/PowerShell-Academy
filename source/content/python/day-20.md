# Day 20: Capstone: certificate expiry report

**Goal:** put the course together in one tool: read a server list, connect to each HTTPS port with the `ssl` module, read each certificate's expiry date, and write a CSV report with a status column.

**Time:** about 20 minutes reading, 45 minutes lab.

## Read

### What you're building

`certreport.py` checks the certificate that each server is **really serving**, by connecting to it the way a browser would. That catches what a look in the certificate store can miss: a site still bound to an old certificate, a load balancer serving its own, or a chain the clients don't trust. It uses most of the course:

| Part | Lesson |
| --- | --- |
| Reading `servers.txt` beside the script | Days 8 and 11 |
| Arguments, checks and exit codes | Day 12 |
| Checking names before using them | Day 13 |
| Dates, days left and UTC | Day 18 |
| Writing the CSV safely | Day 11 |
| Handling every failure | Day 10 |
| Functions with hints that can be tested | Days 7 and 19 |

### Connecting with ssl

```python
import socket, ssl

context = ssl.create_default_context()           # checks the chain and the name, like a browser
with socket.create_connection(("lab-web01.lab.local", 443), timeout=5) as sock:
    with context.wrap_socket(sock, server_hostname="lab-web01.lab.local") as tls:
        cert = tls.getpeercert()
print(cert["notAfter"])                           # 'Jun 30 12:00:00 2027 GMT'
```

- `create_default_context()` checks that the certificate chains to a CA Python trusts (on Windows, the Windows certificate store) and that it's for the name you asked for.
- `server_hostname` sends the name the server should present a certificate for, which matters when one IIS server hosts several sites.
- `getpeercert()` returns a dictionary with `subject`, `issuer`, `notBefore`, `notAfter` and `subjectAltName`.
- `ssl.cert_time_to_seconds(cert["notAfter"])` turns the date text into a timestamp.

### When the check fails

If the chain isn't trusted or the name doesn't match, `wrap_socket` raises `ssl.SSLCertVerificationError` with a reason such as `certificate has expired`, `self-signed certificate` or `Hostname mismatch`. That's a finding, not a crash: the report records it as **Untrusted** with the reason.

If your servers use an internal CA that the machine running the report doesn't trust, give the script that CA's certificate with `--cafile` (a `.pem` or `.crt` in Base-64 format) rather than turning checks off.

### Status levels

| Status | Meaning |
| --- | --- |
| Expired | `notAfter` is in the past |
| Critical | expires within `--critical-days` (default 14) |
| Warning | expires within `--warn-days` (default 30) |
| OK | more time than that |
| Untrusted | the chain or name check failed (the reason is in the report) |
| No answer | couldn't connect: down, firewalled, wrong port or a name that doesn't resolve |

!!! tip "Coming from PowerShell"
    Month 2's certificate lessons read certificates from each server's store (`Get-ChildItem Cert:\LocalMachine\My`) over remoting. This tool asks the network instead, from one machine, with no remoting. Run both: the store tells you what's installed, the network tells you what clients really get.

!!! note "More than one way"
    For a quick look at one site, `Test-NetConnection` and a browser's padlock are enough. For a scheduled report you can use this script (no packages), PowerShell with `System.Net.Security.SslStream`, or `openssl s_client -connect host:443` on RHEL. Scanners like ACAS also report expiring certificates; a script of your own is for checking on your schedule and your list.

!!! warning "Security"
    The report should never connect with checking turned off just to read a date: a certificate that fails the check is exactly what you want to see in the report. Keep the server list and the report somewhere ordinary users can't change, because a changed list could quietly drop a server from the check.

## Try it

Check a public site you trust from your lab machine (if it can reach the internet):

```pycon
>>> import socket, ssl
>>> ctx = ssl.create_default_context()
>>> with socket.create_connection(("www.python.org", 443), timeout=5) as s:
...     with ctx.wrap_socket(s, server_hostname="www.python.org") as t:
...         c = t.getpeercert()
...
>>> c["notAfter"], dict(x[0] for x in c["issuer"])["organizationName"]
```

Your date and issuer will be whatever the site serves today.

## Example

```python
# certreport.py - check the HTTPS certificate each server serves, and write a CSV report.
#   py certreport.py                       servers.txt beside the script, report to cert-report.csv
#   py certreport.py --cafile lab-root-ca.pem --warn-days 45
# servers.txt: one server per line, as name or name:port (443 if no port). # starts a comment.
import argparse
import csv
import re
import socket
import ssl
import sys
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).parent
SAFE_NAME = re.compile(r"^[A-Za-z0-9.-]+$")
COLUMNS = ["server", "port", "status", "days_left", "expires_utc", "subject", "issuer", "detail"]


def parse_target(line: str) -> tuple[str, int]:
    """Turn 'name' or 'name:port' into (name, port). Raises ValueError for anything else."""
    name, _, port = line.partition(":")
    if not SAFE_NAME.match(name):
        raise ValueError(f"not a valid server name: {name!r}")
    if port and not (port.isdigit() and 1 <= int(port) <= 65535):
        raise ValueError(f"not a valid port: {port!r}")
    return name, int(port or 443)


def status_for(days_left: int, warn_days: int, critical_days: int) -> str:
    if days_left < 0:
        return "Expired"
    if days_left < critical_days:
        return "Critical"
    if days_left < warn_days:
        return "Warning"
    return "OK"


def name_from(parts) -> str:
    """Pick the common name (or the organization) out of a certificate's subject or issuer."""
    fields = dict(item[0] for item in parts)
    return fields.get("commonName") or fields.get("organizationName", "")


def fetch_cert(name: str, port: int, context: ssl.SSLContext, timeout: float) -> dict:
    with (socket.create_connection((name, port), timeout=timeout) as sock,
          context.wrap_socket(sock, server_hostname=name) as tls):
        return tls.getpeercert()


def check(name: str, port: int, context: ssl.SSLContext, timeout: float, warn: int, critical: int) -> dict:
    row = dict.fromkeys(COLUMNS, "")
    row.update(server=name, port=port)
    try:
        cert = fetch_cert(name, port, context, timeout)
    except ssl.SSLCertVerificationError as e:
        row.update(status="Untrusted", detail=e.verify_message or str(e))
        return row
    except (OSError, ssl.SSLError) as e:        # refused, timed out, name not found, not TLS
        row.update(status="No answer", detail=str(e) or type(e).__name__)
        return row

    expires = datetime.fromtimestamp(ssl.cert_time_to_seconds(cert["notAfter"]), timezone.utc)
    days_left = (expires - datetime.now(timezone.utc)).days
    row.update(status=status_for(days_left, warn, critical), days_left=days_left,
               expires_utc=expires.strftime("%Y-%m-%d %H:%M"),
               subject=name_from(cert.get("subject", ())), issuer=name_from(cert.get("issuer", ())))
    return row


def safe(value) -> str:
    """Stop a value from running as a formula when the CSV is opened in Excel (Day 11)."""
    text = str(value)
    return "'" + text if text[:1] in ("=", "+", "-", "@") else text


def main(argv=None) -> int:
    p = argparse.ArgumentParser(description="Report the expiry of the HTTPS certificate each server serves.")
    p.add_argument("--servers", type=Path, default=HERE / "servers.txt", help="server list (default: servers.txt)")
    p.add_argument("--out", type=Path, default=HERE / "cert-report.csv", help="report file (default: cert-report.csv)")
    p.add_argument("--warn-days", type=int, default=30, help="Warning below this many days (default: 30)")
    p.add_argument("--critical-days", type=int, default=14, help="Critical below this many days (default: 14)")
    p.add_argument("--timeout", type=float, default=5, help="seconds to wait for each server (default: 5)")
    p.add_argument("--cafile", type=Path, help="also trust this CA certificate file (.pem or Base-64 .crt)")
    args = p.parse_args(argv)
    if not 0 < args.critical_days <= args.warn_days:
        p.error("--critical-days must be above 0 and not above --warn-days")
    if not args.servers.is_file():
        p.error(f"server list not found: {args.servers}")

    context = ssl.create_default_context()
    if args.cafile:
        context.load_verify_locations(cafile=args.cafile)

    rows = []
    for number, line in enumerate(args.servers.read_text(encoding="utf-8").splitlines(), start=1):
        line = line.split("#")[0].strip()
        if not line:
            continue
        try:
            name, port = parse_target(line)
        except ValueError as e:
            print(f"servers.txt line {number}: {e}", file=sys.stderr)
            continue
        row = check(name, port, context, args.timeout, args.warn_days, args.critical_days)
        rows.append(row)
        print(f"{name + ':' + str(port):<28} {row['status']:<10} {row['days_left']!s:>5}  {row['detail']}")

    with open(args.out, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=COLUMNS)
        writer.writeheader()
        writer.writerows({k: safe(v) for k, v in r.items()} for r in rows)

    bad = [r for r in rows if r["status"] != "OK"]
    print(f"{len(rows)} checked, {len(bad)} need attention. Report: {args.out}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
```

Example `servers.txt`:

```text
# HTTPS endpoints to check
lab-web01.lab.local
lab-web02.lab.local
lab-web01.lab.local:8443
lab-fake99.lab.local
```

## Lab

1. Make `servers.txt` with your lab web servers' full names (a certificate is for a name, so use the name it was issued for). Run the report and open `cert-report.csv` in Excel.
2. Add a server by its short name (`LAB-WEB01`) and by its address (`10.10.20.21`). What does the report say, and why?
3. If your lab uses an internal CA that this machine doesn't trust, run once without `--cafile` and once with it. What changed?
4. Run with `--warn-days 400`. Which certificates now show as Warning, and when would you start renewing them?
5. Compare with the PowerShell certificate check from Month 2: run both against the same servers. Do they agree? Explain any difference, such as a certificate that's in the store but not bound to the site.
6. Write two pytest tests (Day 19): one for `parse_target("LAB-WEB01:8443")` and one checking `parse_target("bad name")` raises `ValueError`.
7. Schedule it weekly (Day 18), and decide who should see the report.

## Check yourself

1. Why connect to the port instead of reading the certificate store?

    ??? question "Answer"
        The port shows the certificate clients really get, which catches old bindings, load balancers and untrusted chains that the store doesn't show.

2. What does `server_hostname` do?

    ??? question "Answer"
        Sends the name the server should present a certificate for (needed when one server hosts several sites) and is the name the certificate is checked against.

3. A server's report row says Untrusted, "Hostname mismatch". What's the likely cause?

    ??? question "Answer"
        It was checked by a name (often a short name or address) that isn't on the certificate.

4. Why give the script `--cafile` instead of turning checks off for internal servers?

    ??? question "Answer"
        It keeps the chain and name checks, so the report still catches untrusted or wrong certificates; turning checks off would hide exactly what the report is for.
