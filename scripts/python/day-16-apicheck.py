# apicheck.py - read server status from a REST API and report anything that isn't up.
#   py apicheck.py                                   (uses the lab server from the Try it)
#   py apicheck.py --url https://api.lab.local/status
import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from urllib.parse import urlparse


def fetch_json(url, key=None, timeout=10):
    """GET url and return its JSON body. Raises RuntimeError with a readable message on failure."""
    headers = {"Accept": "application/json", "User-Agent": "apicheck/1.0"}
    if key:
        parts = urlparse(url)
        if parts.scheme != "https" and parts.hostname not in ("127.0.0.1", "localhost"):
            raise RuntimeError("refusing to send the API key over plain http")
        headers["Authorization"] = f"Bearer {key}"
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.load(resp)
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{url} answered {e.code} {e.reason}") from e
    except urllib.error.URLError as e:
        raise RuntimeError(f"can't reach {url}: {e.reason}") from e
    except TimeoutError as e:
        raise RuntimeError(f"{url} didn't answer within {timeout} seconds") from e
    except json.JSONDecodeError as e:
        raise RuntimeError(f"{url} didn't return JSON: {e}") from e


def main():
    parser = argparse.ArgumentParser(description="Report servers whose status isn't 'up'.")
    parser.add_argument("--url", default="http://127.0.0.1:8080/status.json", help="the status endpoint")
    parser.add_argument("--timeout", type=float, default=10, help="seconds to wait (default: 10)")
    args = parser.parse_args()

    try:
        data = fetch_json(args.url, key=os.environ.get("LAB_API_KEY"), timeout=args.timeout)
    except RuntimeError as e:
        print(f"apicheck: {e}", file=sys.stderr)
        return 2

    servers = data.get("servers", [])
    versions = {s.get("app_version") for s in servers}
    problems = [s for s in servers if s.get("status") != "up"]
    print(f"Status from {args.url}, generated {data.get('generated', 'unknown')}")
    for s in servers:
        flag = "" if s.get("status") == "up" else "   <-- check this"
        print(f"  {s.get('name', '?'):<10} {s.get('status', '?'):<9} {s.get('app_version', '?')}{flag}")
    if len(versions) > 1:
        print(f"Versions differ: {', '.join(sorted(v for v in versions if v))}")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
