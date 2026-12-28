# Day 19: Processes and the network

**Goal:** run other programs with `std::process::Command`, check TCP ports with `TcpStream::connect_timeout`, handle names that don't resolve and networks that don't answer, and check many servers at once with threads.

**Time:** about 25 minutes reading, 30 minutes lab.

## Read

### Running a program

```rust
use std::process::Command;

let output = Command::new("ping").args(["-n", "1", "-w", "1000", "LAB-WEB01"]).output()?;
println!("exit code: {:?}", output.status.code());
println!("{}", String::from_utf8_lossy(&output.stdout));
```

- `Command::new` names the program; `.arg()` and `.args()` add arguments, each passed exactly as written with no shell in between, so a strange server name can't run a second command.
- `.output()` runs it, waits, and collects everything it printed. `.status()` runs it with its output going straight to your window.
- `output.status.success()` is true for exit code 0. `code()` returns an `Option`, because a program killed by the system has no code.
- Output comes back as bytes. `String::from_utf8_lossy` turns them into text, replacing anything that isn't valid UTF-8; Windows tools often print in the console's code page, so accented letters may come out wrong.

An `Err` from `.output()` means the program couldn't be started at all, usually because it isn't on the `PATH`.

### Timeouts for programs

`.output()` waits as long as the program runs. To stop one that hangs, `.spawn()` it, then check `child.try_wait()` in a loop and call `child.kill()` when time runs out. For `ping`, its own `-w` (Windows) or `-W` (Linux) timeout is simpler.

### Checking a TCP port

A server can answer ping and still have its web or database service down, and a firewall can block ping while the service is fine. Connecting to the port tests what users actually need:

```rust
use std::net::{SocketAddr, TcpStream};
use std::time::Duration;

let addr: SocketAddr = "10.10.20.21:443".parse()?;
match TcpStream::connect_timeout(&addr, Duration::from_secs(2)) {
    Ok(_) => println!("open"),
    Err(e) => println!("closed or filtered: {e}"),
}
```

- **Connection refused** comes back at once: the machine is up and nothing is listening on that port.
- **Timed out** means no answer at all: the machine is down, the address is wrong, or a firewall drops the traffic.
- Dropping the `TcpStream` closes the connection, so nothing is sent.

### Names, not just addresses

`connect_timeout` needs an address. To check a name, look it up first with `to_socket_addrs`, which can return several addresses:

```rust
use std::net::ToSocketAddrs;

let addrs: Vec<SocketAddr> = ("lab-web01.lab.local", 443).to_socket_addrs()?.collect();
```

The lookup itself has no timeout setting and uses Windows' own resolver, so a broken DNS server can make it slow. A failed lookup is its own result (the name doesn't exist, or DNS is down), worth reporting separately from a closed port.

### Checking many servers at once

Checked one after another, twenty servers that each time out after 2 seconds take 40 seconds. **Threads** let them run side by side. `std::thread::scope` starts threads that may borrow from the function around them, and waits for all of them before it returns:

```rust
let results: Vec<String> = std::thread::scope(|s| {
    let handles: Vec<_> = targets.iter().map(|t| s.spawn(move || check(t))).collect();
    handles.into_iter().map(|h| h.join().unwrap()).collect()
});
```

Each `spawn` runs the closure on a new thread; `join` waits for it and returns its result. Rust's borrowing rules (Day 7) are what make this safe: threads can share read-only data, and the compiler refuses code where two could change the same thing.

!!! tip "Coming from PowerShell"
    `Command::new("ping").args(...).output()` is `& ping ...` with `$LASTEXITCODE`, and a TCP check is `Test-NetConnection -ComputerName LAB-WEB01 -Port 443`, which also does a ping first and takes several seconds when it fails. Threads with `scope` are like `ForEach-Object -Parallel` in PowerShell 7, with the compiler checking that the parallel parts can't interfere.

!!! note "More than one way"
    To check whether a service is reachable you can run `ping` (only shows the machine answers ICMP), connect to its port (shows something is listening: the best quick check), or talk to the service itself, such as fetching a page over HTTPS (shows it actually works, at the cost of more code and a crate like `ureq`). For a quick sweep of many servers, port checks on threads are fast and need no crates.

!!! warning "Security"
    Check only servers you're responsible for, and only the ports you need. Rapid connections to many ports on many machines look exactly like an attacker's port scan, will set off intrusion detection, and may break your organization's rules. Tell your security team before you schedule a sweep, and keep the list to known servers and ports.

## Try it

```rust
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::time::{Duration, Instant};

fn main() {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();   // port 0: pick any free port
    let open = listener.local_addr().unwrap();
    let closed: SocketAddr = "127.0.0.1:9".parse().unwrap();
    let silent: SocketAddr = "192.0.2.1:443".parse().unwrap();   // a test address that never answers

    for addr in [open, closed, silent] {
        let start = Instant::now();
        let result = TcpStream::connect_timeout(&addr, Duration::from_secs(2));
        println!("{addr:<16} {:<40} {:?}", format!("{:?}", result.map(|_| "open")), start.elapsed());
    }
}
```

Notice how quickly the refused connection comes back compared with the silent one.

## Example

Check a list of `server:port` targets in parallel, with a separate result for names that don't resolve, and an exit code for "something didn't answer":

```rust
// portcheck - check TCP ports on a list of servers, all at once, with a timeout.
//   portcheck.exe                              (checks the built-in lab list)
//   portcheck.exe lab-web01:443 lab-sql01:1433
use std::net::{SocketAddr, TcpStream, ToSocketAddrs};
use std::process;
use std::thread;
use std::time::{Duration, Instant};

const TIMEOUT: Duration = Duration::from_secs(2);

enum Outcome {
    Open(Duration),
    Refused,
    TimedOut,
    Error(String),
    NoSuchName(String),
}

fn parse_target(text: &str) -> Result<(String, u16), String> {
    let (host, port) = text.rsplit_once(':').ok_or(format!("{text:?} should be server:port"))?;
    let port: u16 = port.parse().map_err(|_| format!("{text:?} has a bad port"))?;
    if host.is_empty() || !host.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-') {
        return Err(format!("{text:?} has a bad server name"));
    }
    Ok((host.to_string(), port))
}

fn check(host: &str, port: u16) -> Outcome {
    let addrs: Vec<SocketAddr> = match (host, port).to_socket_addrs() {
        Ok(a) => a.collect(),
        Err(e) => return Outcome::NoSuchName(e.to_string()),
    };
    let mut last = Outcome::NoSuchName(String::from("no addresses found"));
    for addr in addrs {
        let start = Instant::now();
        last = match TcpStream::connect_timeout(&addr, TIMEOUT) {
            Ok(_) => return Outcome::Open(start.elapsed()),
            Err(e) if e.kind() == std::io::ErrorKind::ConnectionRefused => Outcome::Refused,
            Err(e) if e.kind() == std::io::ErrorKind::TimedOut => Outcome::TimedOut,
            Err(e) => Outcome::Error(e.to_string()),
        };
    }
    last
}

fn main() {
    let mut args: Vec<String> = std::env::args().skip(1).collect();
    if args.is_empty() {
        args = ["lab-web01:443", "lab-web02:443", "lab-sql01:1433", "lab-fake99:443"]
            .map(String::from)
            .to_vec();
    }

    let mut targets = Vec::new();
    for a in &args {
        match parse_target(a) {
            Ok(t) => targets.push(t),
            Err(e) => {
                eprintln!("portcheck: {e}");
                process::exit(2);
            }
        }
    }

    let results: Vec<Outcome> = thread::scope(|s| {
        let handles: Vec<_> = targets.iter().map(|(h, p)| s.spawn(move || check(h, *p))).collect();
        handles.into_iter().map(|h| h.join().expect("a check thread panicked")).collect()
    });

    let mut failed = 0;
    for ((host, port), outcome) in targets.iter().zip(&results) {
        let text = match outcome {
            Outcome::Open(t) => format!("open ({} ms)", t.as_millis()),
            Outcome::Refused => String::from("REFUSED: nothing listening"),
            Outcome::TimedOut => format!("NO ANSWER within {} s", TIMEOUT.as_secs()),
            Outcome::Error(e) => format!("ERROR: {e}"),
            Outcome::NoSuchName(e) => format!("NAME NOT FOUND: {e}"),
        };
        if !matches!(outcome, Outcome::Open(_)) {
            failed += 1;
        }
        println!("{:<28} {text}", format!("{host}:{port}"));
    }
    println!("{} of {} answered", targets.len() - failed, targets.len());
    process::exit(if failed > 0 { 1 } else { 0 });
}
```

- `rsplit_once(':')` splits at the **last** colon, the usual way to separate a port.
- `e.kind()` sorts an error into types like `ConnectionRefused` and `TimedOut`, which reads better than matching message text.
- All the checks run at once, so the whole run takes about as long as the slowest one.

## Lab

1. Run the example with no arguments on your lab network, then with `127.0.0.1:9 192.0.2.1:443 localhost:135`. How long did the run take compared with checking one silent address?
2. Pass `"lab-web01:443 & calc"` as one argument. What does the script do, and why would `Command` without a shell have been safe even if it reached one?
3. Add a `--timeout` option using clap (Day 14), between 1 and 30 seconds.
4. Use `Command::new("ping")` to add a ping result beside each port result, with `-n 1 -w 1000` on Windows. When do the two disagree?
5. Read targets from a `targets.txt` file instead of the command line when no arguments are given (Day 13), skipping blank lines and `#` comments.

## Check yourself

1. Why is checking a port often better than ping?

    ??? question "Answer"
        It tests the service users need; ping only shows the machine answers ICMP, which firewalls often block anyway.

2. What's the difference between "connection refused" and "timed out"?

    ??? question "Answer"
        Refused comes back at once: the machine is there but nothing listens on the port. Timed out means no answer at all: down, wrong address, or a firewall dropping the traffic.

3. Why use `to_socket_addrs` before `connect_timeout`?

    ??? question "Answer"
        `connect_timeout` needs an address, so a name has to be looked up first, and the lookup can return several addresses or fail on its own.

4. What does `thread::scope` guarantee?

    ??? question "Answer"
        Every thread started in it finishes before `scope` returns, which is why the threads may borrow data from the function around them.
