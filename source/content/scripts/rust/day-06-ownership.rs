// ownership - who owns each server name, step by step.

fn make_name(role: &str, n: u32) -> String {
    format!("LAB-{}{:02}", role.to_uppercase(), n) // a new String, moved out to the caller
}

fn report(names: Vec<String>) -> usize {
    // report now owns the whole list
    for name in &names {
        println!("  {name}");
    }
    names.len()
} // names, and every String in it, is dropped here

fn main() {
    let mut names = Vec::new();             // a growable list (Day 11)
    for n in 1..=2 {
        names.push(make_name("web", n));    // each String moves into the list
    }
    names.push(make_name("sql", 1));

    let backup = names.clone();             // an independent copy of the list and its Strings
    let count = report(names);              // names moves into report
    // println!("{}", names.len());         // error: names was moved

    println!("Reported {count} servers; the backup still has {}", backup.len());
} // backup is dropped here
