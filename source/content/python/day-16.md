# Day 16: Talking to web services

**Goal:** call a REST API from Python with `urllib.request` and with the `requests` package, read the JSON it returns, keep API keys out of the script, keep certificate checking on, and set timeouts.

**Time:** about 25 minutes reading, 30 minutes lab.

## Read

### REST APIs

Many tools you'll meet (monitoring, ticketing, scanners, cloud services, even GitHub) can be driven through a **REST API**: you send an HTTP request to an address, and it answers with JSON. A `GET` reads something; `POST`, `PUT` and `DELETE` create, change and remove things.

An answer has three parts you'll care about:

- a **status code**: 200 OK, 201 Created, 401 not signed in, 403 not allowed, 404 not found, 429 too many requests, 500 and up for errors on the server's side;
- **headers**, such as `Content-Type: application/json`;
- the **body**, usually JSON.

### urllib.request: in the standard library

```python
import json
import urllib.request

req = urllib.request.Request("https://api.lab.local/servers", headers={"Accept": "application/json"})
with urllib.request.urlopen(req, timeout=10) as resp:
    data = json.load(resp)
print(len(data), "servers")
```

`urlopen` raises `urllib.error.HTTPError` for a 4xx or 5xx answer (with `.code` for the status), and `urllib.error.URLError` when it can't connect at all. It needs no installing, which matters on servers where you can't add packages.

### requests: the popular package

```python
import requests

resp = requests.get("https://api.lab.local/servers", headers={"Accept": "application/json"}, timeout=10)
resp.raise_for_status()          # raise an error for a 4xx or 5xx answer
data = resp.json()
```

`requests` (Day 15 showed how to install it) is shorter to write, especially for sending JSON (`requests.post(url, json=body)`) and reusing a connection with `requests.Session()`. Both libraries do the same job; use `requests` where you're allowed to install it.

### Timeouts

Without a timeout, a script can wait forever for a server that accepted the connection and then went quiet. `requests` has **no** default timeout, and `urllib` waits as long as the system lets it. Always pass `timeout=`.

### API keys stay out of the script

An API key is a password. Anything written in a script ends up in source control, in copies on other machines, in screenshots and in tickets. Read it from an **environment variable** instead:

```python
import os
key = os.environ.get("LAB_API_KEY")
if not key:
    raise SystemExit("Set LAB_API_KEY first")
headers = {"Authorization": f"Bearer {key}"}
```

Set it for the current PowerShell window with `$env:LAB_API_KEY = Read-Host -MaskInput` (PowerShell 7) so it isn't saved in your command history. For a scheduled task, store it with something meant for secrets, such as Windows Credential Manager (the `keyring` package reads it) or your organization's secret store.

### Certificates

Over `https://`, Python checks that the server's certificate is valid and matches the name you asked for. That check is what stops someone in the middle from reading or changing the traffic. When it fails on an internal server, the usual reason is that Python doesn't trust your organization's certificate authority:

- `urllib` and the `ssl` module use the Windows certificate store, so a CA your machines already trust usually just works.
- `requests` uses its own list from the `certifi` package. Point it at your CA's file with `verify=r"C:\Lab\certs\lab-root-ca.pem"`, or install the `truststore` package so it uses the Windows store too.

!!! tip "Coming from PowerShell"
    `urllib.request.urlopen` and `requests.get` are `Invoke-RestMethod` (which turns JSON into objects for you, as `resp.json()` does) and `Invoke-WebRequest` (the raw answer with status and headers). `-TimeoutSec` is `timeout=`, and `-Headers @{...}` is `headers={...}`.

!!! note "More than one way"
    For a quick, one-off check you can call the API from PowerShell or `curl.exe`. For a script that will run on servers where you can't install packages, use `urllib.request`. For anything bigger, or with many calls, use `requests` (or `httpx`, which can also make many calls at once). Many products also offer an official Python package for their API, which is worth checking first.

!!! warning "Security"
    Never turn certificate checking off (`verify=False`, `ssl._create_unverified_context()`, or `CERT_NONE`) to make an error go away, even "just for testing": the line stays in, gets copied, and quietly removes the protection. Fix the trust instead by giving Python your CA's certificate. And never send an API key over plain `http://`, except to `127.0.0.1` in a lab.

## Try it

Python can serve a folder as a tiny web server, which makes a safe lab API. In a new folder, save this as `status.json`:

```text
{
  "generated": "2026-12-28T09:00:00Z",
  "servers": [
    {"name": "LAB-WEB01", "status": "up", "app_version": "4.2.1"},
    {"name": "LAB-WEB02", "status": "up", "app_version": "4.2.0"},
    {"name": "LAB-SQL01", "status": "degraded", "app_version": "4.2.1"}
  ]
}
```

Then in that folder run `py -m http.server 8080 --bind 127.0.0.1`, leave it running, and in a second window:

```pycon
>>> import json, urllib.request
>>> with urllib.request.urlopen("http://127.0.0.1:8080/status.json", timeout=5) as r:
...     data = json.load(r)
...
>>> [s["name"] for s in data["servers"] if s["status"] != "up"]
['LAB-SQL01']
```

## Example

Call the lab API, check the answer, report each server, and send a key only when one is set and the connection is safe for it:

```python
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
```

- `.get("status")` instead of `["status"]` means a missing field gives `None` instead of a crash: APIs change.
- `raise ... from e` keeps the original error attached, for when you need the details.
- Exit codes: 0 all up, 1 something needs a look, 2 couldn't check.

## Lab

1. With the lab server from the Try it running, run the example. Then stop the server and run it again. Read both messages and check the exit codes.
2. Ask for `http://127.0.0.1:8080/missing.json`. What does the script say?
3. Set `$env:LAB_API_KEY = "lab-only-key"` and run it against the lab server, then against `--url http://192.0.2.10/status.json`. Why does the second one refuse?
4. Rewrite `fetch_json` with `requests` in a virtual environment (Day 15). Which version is easier to read? Which would you put on a server with no internet access?
5. Add a `--json` switch that prints the problems as JSON instead of lines, so PowerShell could read them with `ConvertFrom-Json`.

## Check yourself

1. Why always pass a timeout?

    ??? question "Answer"
        Without one, a request to a server that stops answering can wait forever, and the script never finishes.

2. Where should an API key come from?

    ??? question "Answer"
        An environment variable or a secret store, never the script itself.

3. A request to an internal server fails with a certificate error. What's the right fix?

    ??? question "Answer"
        Make Python trust the organization's CA (the Windows store for `urllib`, `verify=` or `truststore` for `requests`). Never turn checking off.

4. What's the difference between `HTTPError` and `URLError` in `urllib`?

    ??? question "Answer"
        `HTTPError` means the server answered with an error status (4xx or 5xx); `URLError` means it couldn't connect at all.
