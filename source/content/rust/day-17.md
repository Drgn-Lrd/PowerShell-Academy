# Day 17: Traits and generics

**Goal:** understand traits as shared behavior, implement `Display` for your own types, derive the common traits, write generic functions with trait bounds, and use `impl Trait` and `dyn Trait`.

**Time:** about 25 minutes reading, 30 minutes lab.

## Read

### What a trait is

A **trait** names something a type can do. `Display` means "can be shown to a person"; `Clone` means "can be copied"; `Iterator` means "hands out items one at a time". A type **implements** a trait by providing its methods, and from then on any code that asks for "something that can do this" accepts it.

You've been using traits all along: `{}` in `println!` works for types that implement `Display`, `{:?}` for `Debug`, and `.lines()` came from the `BufRead` trait (which is why you had to `use` it).

### Implementing Display

```rust
use std::fmt;

struct Disk {
    drive: char,
    size_gb: f64,
    free_gb: f64,
}

impl fmt::Display for Disk {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{}: {:.1} of {:.0} GB free", self.drive, self.free_gb, self.size_gb)
    }
}

let d = Disk { drive: 'D', size_gb: 500.0, free_gb: 42.0 };
println!("{d}");                    // D: 42.0 of 500 GB free
let text = d.to_string();          // Display also gives you to_string()
```

`write!` is `println!` for a formatter. Implement `Display` for what a person should read, and derive `Debug` for what a developer needs.

### Deriving traits

Many traits can be written for you with `#[derive(...)]`:

```rust
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
enum Status {
    Ok,
    Warning,
    Critical,
}
```

| Trait | Gives you |
| --- | --- |
| `Debug` | `{:?}` printing |
| `Clone` | `.clone()` |
| `Copy` | copies instead of moves, for small types (Day 6) |
| `PartialEq`, `Eq` | `==` and `!=` |
| `PartialOrd`, `Ord` | `<`, `>`, `sort()`, `max()`: an enum's variants compare in the order they're written, so `Critical` is the greatest here |
| `Hash` | use as a `HashMap` key or in a `HashSet` |
| `Default` | `Status::default()`, with `#[default]` on one variant |

### Generic functions

A **generic** function works for many types. A **trait bound** says what those types must be able to do:

```rust
fn print_all<T: fmt::Display>(title: &str, items: &[T]) {
    println!("{title}:");
    for item in items {
        println!("  {item}");
    }
}

print_all("Disks", &disks);       // works for Vec<Disk>
print_all("Ports", &[80, 443]);   // and for numbers, which implement Display too
```

`T` is a placeholder for a type, and `T: fmt::Display` is the bound. Without the bound, `{item}` wouldn't compile, because Rust can't know every possible `T` can be shown. Several bounds join with `+` (`T: Display + Clone`), and long ones can move into a `where` clause after the parameters.

The compiler makes a separate copy of a generic function for each type it's used with, so generics cost nothing at run time.

### impl Trait

`impl Trait` is a shorter way to write a bound in a parameter, and the only practical way to return an iterator:

```rust
fn show(item: impl fmt::Display) { println!("{item}"); }

impl Server {
    fn low_disks(&self, below: f64) -> impl Iterator<Item = &Disk> {
        self.disks.iter().filter(move |d| d.free_gb / d.size_gb * 100.0 < below)
    }
}
```

`low_disks` returns "some iterator of `&Disk`", without spelling out the long real type of a `filter` chain. `move` lets the closure keep its own copy of `below`.

### Your own traits, and dyn

```rust
trait Check {
    fn name(&self) -> String;
    fn status(&self) -> Status;
}
```

Any type can implement `Check`. To keep **different** types in one list, use a **trait object**, `Box<dyn Check>`: a pointer to something that implements `Check`, decided while the program runs:

```rust
let checks: Vec<Box<dyn Check>> = vec![Box::new(disk), Box::new(service)];
for c in &checks {
    println!("{} {:?}", c.name(), c.status());
}
```

Generics (`T: Check`) are decided when compiling and are slightly faster; `dyn Check` lets one list hold different types.

!!! tip "Coming from PowerShell"
    A trait is like an interface in .NET (`IComparable`, `IDisposable`). Implementing `Display` is like overriding `ToString()` in a PowerShell class, and deriving `PartialOrd` is like implementing `IComparable` so `Sort-Object` works. PowerShell finds methods while running; Rust checks at compile time that a type has every method a trait needs.

!!! note "More than one way"
    To let a function accept several types you can write a generic with a bound (`fn f<T: Check>(x: &T)`: fast, one type per call), use `impl Check` in the parameter (the same thing, shorter), or take `&dyn Check` (one compiled function, any type at run time). For a list that mixes types, use `Box<dyn Check>`, or an enum with one variant per type when the set of types is fixed (Day 9).

!!! warning "Security"
    `Debug` output can include every field of a struct, including a password or key held in one. For a type that holds a secret, write `Debug` yourself and print `"***"` for that field, so it never lands in a log through a `{:?}` someone adds later.

## Try it

```rust
use std::fmt;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Status { Ok, Warning, Critical }

impl fmt::Display for Status {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        let text = match self { Status::Ok => "OK", Status::Warning => "Warning", Status::Critical => "Critical" };
        write!(f, "{text}")
    }
}

fn main() {
    let mut all = vec![Status::Warning, Status::Ok, Status::Critical, Status::Ok];
    all.sort();
    println!("{all:?}");
    println!("Worst: {}", all.iter().max().unwrap());
    println!("{}", Status::Warning > Status::Ok);
}
```

## Example

The Day 8 servers, now with `Display`, derived traits, a generic printer, an iterator-returning method and a trait for checks of different kinds:

```rust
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
```

- `print_all` takes `&[&sql, &web]` too, because `&Server` implements `Display` whenever `Server` does.
- `{:<9}` pads to 9 characters, but only for types that respect padding, so the status is turned into a `String` first; `f.write_str` in `Status`'s own `Display` doesn't pad.
- `std::cmp::Reverse` flips an ordering, so `sort_by_key` puts the greatest (Critical) first.

## Lab

1. Run the example. What's the overall status, and which check causes it?
2. Use `{:>9}` on `c.status()` without `.to_string()`. What happens to the alignment? Change `Status`'s `fmt` to `f.pad(...)` instead of `f.write_str(...)` and try again.
3. Add a third kind of check, `Certificate { server, days_left: i64 }`, with Critical under 14 days and Warning under 30, and add one to the list.
4. Write a generic `fn worst<T: Check>(items: &[T]) -> Option<Status>` and call it with `&sql.disks`. Can you call it with `&checks`? Why not? (Hint: `checks` holds `Box<dyn Check>`, not a type that implements `Check`.)
5. Derive `Default` on `Status` with `#[default]` on `Ok`, and use `Status::default()` instead of `Status::Ok` in `unwrap_or`.

## Check yourself

1. What does implementing `Display` for a type give you?

    ??? question "Answer"
        `{}` formatting in `println!` and `format!`, and `.to_string()`.

2. What does `T: fmt::Display` mean in `fn print_all<T: fmt::Display>`?

    ??? question "Answer"
        `T` can be any type, as long as it implements `Display`; it's a trait bound.

3. When would you return `impl Iterator<Item = &Disk>`?

    ??? question "Answer"
        To return an iterator chain without building a list and without writing out its long real type.

4. When do you need `Box<dyn Check>` instead of a generic?

    ??? question "Answer"
        When one collection must hold different types that all implement the trait.
