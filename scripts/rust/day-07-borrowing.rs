// borrowing - the server list lent out instead of moved or cloned.

fn report(names: &[String]) -> usize {
    for name in names {
        println!("  {name}");
    }
    names.len()
}

fn add_domain(names: &mut Vec<String>, domain: &str) {
    for name in names.iter_mut() {
        name.push('.');
        name.push_str(domain);
    }
}

fn short_name(fqdn: &str) -> &str {
    fqdn.split('.').next().unwrap_or(fqdn)
}

fn main() {
    let mut names = vec![
        String::from("lab-web01"),
        String::from("lab-web02"),
        String::from("lab-sql01"),
    ];

    let count = report(&names);           // lend it to read
    println!("{count} servers");

    add_domain(&mut names, "lab.local");  // lend it to change
    report(&names);

    let first = short_name(&names[0]);    // a slice of the first name
    println!("The first server's short name is {first}");
    println!("names still has {} entries: nothing was moved", names.len());
}
