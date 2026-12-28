// logcount - count status codes per server, and find servers missing from a scan.
use std::collections::{BTreeMap, HashMap, HashSet};

fn main() {
    // server, status code: as if read from a log
    let entries = [
        ("LAB-WEB01", 200), ("LAB-WEB01", 200), ("LAB-WEB01", 500),
        ("LAB-WEB02", 200), ("LAB-WEB02", 404), ("LAB-WEB02", 500), ("LAB-WEB02", 500),
        ("LAB-SQL01", 200),
    ];

    // status code -> count, kept in code order by BTreeMap
    let mut per_code: BTreeMap<u16, u32> = BTreeMap::new();
    // server -> its error count
    let mut errors: HashMap<&str, u32> = HashMap::new();
    for (server, code) in entries {
        *per_code.entry(code).or_insert(0) += 1;
        if code >= 500 {
            *errors.entry(server).or_insert(0) += 1;
        }
    }

    println!("Entries per status code:");
    for (code, n) in &per_code {
        println!("  {code}: {n}");
    }

    let mut worst: Vec<(&str, u32)> = errors.into_iter().collect();
    worst.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(b.0)));     // most errors first, then by name
    println!("Server errors:");
    for (server, n) in &worst {
        println!("  {server}: {n}");
    }

    let expected: HashSet<&str> = ["LAB-WEB01", "LAB-WEB02", "LAB-SQL01", "LAB-FS01"].into_iter().collect();
    let scanned: HashSet<&str> = entries.iter().map(|(server, _)| *server).collect();
    let mut missing: Vec<&&str> = expected.difference(&scanned).collect();
    missing.sort();
    if missing.is_empty() {
        println!("Every expected server is in the log.");
    } else {
        println!("Missing from the log: {missing:?}");
    }
}
