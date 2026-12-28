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
