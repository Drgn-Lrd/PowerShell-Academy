// checks - Display, derived traits, generics, impl Trait and dyn Trait on the server model.
use std::fmt;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
enum Status {
    Ok,
    Warning,
    Critical,
}

impl fmt::Display for Status {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        f.write_str(match self {
            Status::Ok => "OK",
            Status::Warning => "Warning",
            Status::Critical => "Critical",
        })
    }
}

/// Anything that can be checked and reported.
trait Check {
    fn name(&self) -> String;
    fn status(&self) -> Status;
}

#[derive(Debug, Clone)]
struct Disk {
    server: String,
    drive: char,
    size_gb: f64,
    free_gb: f64,
}

impl Disk {
    fn percent_free(&self) -> f64 {
        if self.size_gb <= 0.0 { 0.0 } else { self.free_gb / self.size_gb * 100.0 }
    }
}

impl fmt::Display for Disk {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{} {}: {:.1}% free ({:.0} of {:.0} GB)", self.server, self.drive, self.percent_free(), self.free_gb, self.size_gb)
    }
}

impl Check for Disk {
    fn name(&self) -> String {
        format!("{} disk {}:", self.server, self.drive)
    }
    fn status(&self) -> Status {
        match self.percent_free() {
            p if p < 10.0 => Status::Critical,
            p if p < 20.0 => Status::Warning,
            _ => Status::Ok,
        }
    }
}

struct Service {
    server: String,
    name: String,
    running: bool,
}

impl Check for Service {
    fn name(&self) -> String {
        format!("{} service {}", self.server, self.name)
    }
    fn status(&self) -> Status {
        if self.running { Status::Ok } else { Status::Critical }
    }
}

struct Server {
    name: String,
    disks: Vec<Disk>,
}

impl Server {
    fn new(name: &str) -> Self {
        Server { name: name.to_uppercase(), disks: Vec::new() }
    }
    fn add_disk(&mut self, drive: char, size_gb: f64, free_gb: f64) {
        self.disks.push(Disk { server: self.name.clone(), drive, size_gb, free_gb });
    }
    /// The disks below `percent` free, without building a new list.
    fn low_disks(&self, percent: f64) -> impl Iterator<Item = &Disk> {
        self.disks.iter().filter(move |d| d.percent_free() < percent)
    }
}

impl fmt::Display for Server {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{} ({} disk{})", self.name, self.disks.len(), if self.disks.len() == 1 { "" } else { "s" })
    }
}

/// Print any list of things that can be displayed.
fn print_all<T: fmt::Display>(title: &str, items: &[T]) {
    println!("{title}:");
    for item in items {
        println!("  {item}");
    }
}

fn main() {
    let mut sql = Server::new("lab-sql01");
    sql.add_disk('C', 120.0, 60.0);
    sql.add_disk('D', 500.0, 140.0);
    sql.add_disk('L', 200.0, 15.0);
    let mut web = Server::new("lab-web01");
    web.add_disk('C', 120.0, 19.5);

    print_all("Servers", &[&sql, &web]);
    print_all("Disks on LAB-SQL01", &sql.disks);
    for d in sql.low_disks(10.0) {
        println!("Low: {d}");
    }

    let mut checks: Vec<Box<dyn Check>> = Vec::new();
    for d in sql.disks.iter().chain(&web.disks) {
        checks.push(Box::new(d.clone()));
    }
    checks.push(Box::new(Service { server: "LAB-WEB01".into(), name: "W3SVC".into(), running: true }));
    checks.push(Box::new(Service { server: "LAB-SQL01".into(), name: "MSSQLSERVER".into(), running: false }));

    checks.sort_by_key(|c| std::cmp::Reverse(c.status()));      // worst first
    for c in &checks {
        println!("{:<9} {}", c.status().to_string(), c.name());
    }
    let worst = checks.iter().map(|c| c.status()).max().unwrap_or(Status::Ok);
    println!("Overall: {worst}");
}
