// servers - a Server struct that owns its disks and reports its worst one.

#[derive(Debug)]
struct Disk {
    drive: char,
    size_gb: f64,
    free_gb: f64,
}

impl Disk {
    fn percent_free(&self) -> f64 {
        if self.size_gb <= 0.0 {
            return 0.0;
        }
        self.free_gb / self.size_gb * 100.0
    }
}

#[derive(Debug)]
struct Server {
    name: String,
    role: String,
    disks: Vec<Disk>,
}

impl Server {
    fn new(name: &str, role: &str) -> Self {
        Server { name: name.to_uppercase(), role: role.to_string(), disks: Vec::new() }
    }

    fn add_disk(&mut self, drive: char, size_gb: f64, free_gb: f64) {
        self.disks.push(Disk { drive, size_gb, free_gb });
    }

    /// The disk with the lowest percent free, or None if the server has no disks.
    fn worst_disk(&self) -> Option<&Disk> {
        let mut worst: Option<&Disk> = None;
        for d in &self.disks {
            match worst {
                Some(w) if w.percent_free() <= d.percent_free() => {}
                _ => worst = Some(d),
            }
        }
        worst
    }
}

fn main() {
    let mut sql = Server::new("lab-sql01", "sql");
    sql.add_disk('C', 120.0, 60.0);
    sql.add_disk('D', 500.0, 140.0);
    sql.add_disk('L', 200.0, 15.0);

    let web = Server::new("lab-web01", "web");

    for server in [&sql, &web] {
        match server.worst_disk() {
            Some(d) => println!("{} ({}): worst disk {}: at {:.1}% free", server.name, server.role, d.drive, d.percent_free()),
            None => println!("{} ({}): no disks recorded", server.name, server.role),
        }
    }
    println!("{sql:#?}");
}
