// health - each check result is one enum value, and match turns it into a report line.

enum Health {
    Up { ms: u32 },
    Slow { ms: u32, limit_ms: u32 },
    Down(String),
    NotChecked,
}

impl Health {
    fn is_problem(&self) -> bool {
        matches!(self, Health::Slow { .. } | Health::Down(_))
    }

    fn line(&self, server: &str) -> String {
        match self {
            Health::Up { ms } => format!("{server:<10} UP    {ms} ms"),
            Health::Slow { ms, limit_ms } => format!("{server:<10} SLOW  {ms} ms (limit {limit_ms} ms)"),
            Health::Down(reason) => format!("{server:<10} DOWN  {reason}"),
            Health::NotChecked => format!("{server:<10} ----  not checked"),
        }
    }
}

fn find_server<'a>(results: &'a [(&'a str, Health)], name: &str) -> Option<&'a Health> {
    results.iter().find(|(s, _)| *s == name).map(|(_, h)| h)
}

fn main() {
    let results = [
        ("LAB-WEB01", Health::Up { ms: 42 }),
        ("LAB-WEB02", Health::Slow { ms: 2400, limit_ms: 1000 }),
        ("LAB-SQL01", Health::Down(String::from("port 1433 refused the connection"))),
        ("LAB-FS01", Health::NotChecked),
    ];

    for (server, health) in &results {
        println!("{}", health.line(server));
    }

    let problems = results.iter().filter(|(_, h)| h.is_problem()).count();
    println!("{problems} problem(s)");

    if let Some(Health::Down(reason)) = find_server(&results, "LAB-SQL01") {
        println!("LAB-SQL01 needs a ticket: {reason}");
    }
}
