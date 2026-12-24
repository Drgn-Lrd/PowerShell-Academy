// hostinfo - print a few facts about the machine it runs on.
use std::env;

fn main() {
    // env::var returns a Result: Ok(value) or Err(why). unwrap_or gives a
    // fallback instead of stopping the program when the variable isn't set.
    let computer = env::var("COMPUTERNAME").unwrap_or(String::from("unknown"));
    let user = env::var("USERNAME").unwrap_or(String::from("unknown"));
    let os = env::consts::OS;        // "windows", "linux"...
    let arch = env::consts::ARCH;    // "x86_64", "aarch64"...

    println!("Computer: {computer}");
    println!("User:     {user}");
    println!("System:   {os} on {arch}");
    println!("Program:  {}", env::current_exe().map(|p| p.display().to_string()).unwrap_or_default());
}
