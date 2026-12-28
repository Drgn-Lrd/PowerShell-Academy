// logchain - Day 11's log counting as iterator chains.
use std::collections::{BTreeMap, HashSet};

fn main() {
    let log = "\
LAB-WEB01 200
LAB-WEB01 200
LAB-WEB01 500
LAB-WEB02 200
LAB-WEB02 404
LAB-WEB02 500
LAB-WEB02 500
LAB-SQL01 200
this line is broken
LAB-SQL01 abc";

    // parse each line into (server, code), dropping lines that don't fit
    let entries: Vec<(&str, u16)> = log
        .lines()
        .filter_map(|line| {
            let (server, code) = line.split_once(' ')?;     // ? on an Option: give up on this line
            Some((server, code.parse().ok()?))
        })
        .collect();
    let skipped = log.lines().count() - entries.len();

    let per_code: BTreeMap<u16, usize> = entries.iter().fold(BTreeMap::new(), |mut map, (_, code)| {
        *map.entry(*code).or_insert(0) += 1;
        map
    });

    let error_count = entries.iter().filter(|(_, code)| *code >= 500).count();
    let servers_with_errors: HashSet<&str> =
        entries.iter().filter(|(_, code)| *code >= 500).map(|(server, _)| *server).collect();
    let all_ok = entries.iter().all(|(_, code)| *code < 500);
    let first_404 = entries.iter().find(|(_, code)| *code == 404);

    println!("{} entries, {skipped} line(s) skipped", entries.len());
    println!("Per status code: {per_code:?}");
    println!("{error_count} server errors, on {} server(s)", servers_with_errors.len());
    println!("All OK: {all_ok}");
    if let Some((server, _)) = first_404 {
        println!("First 404 came from {server}");
    }
}
