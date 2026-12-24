// hello.rs - the first Rust program.
// Every Rust program starts at a function called main.
fn main() {
    // println! prints a line. The ! means it's a macro, which Day 2 explains.
    println!("Hello from Rust");

    // Read the COMPUTERNAME environment variable. On a machine without it,
    // fall back to a placeholder instead of crashing.
    let name = std::env::var("COMPUTERNAME").unwrap_or(String::from("unknown"));
    println!("This is {name}");
}
