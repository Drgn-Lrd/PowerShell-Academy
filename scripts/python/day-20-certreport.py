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
