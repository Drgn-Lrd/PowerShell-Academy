# Day 8: Structs and methods

**Goal:** group related data into a `struct`, give it methods with `impl`, build values with a `new` function, and print them for debugging with `#[derive(Debug)]`.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### Defining a struct

A **struct** is a named group of fields, each with its own type:

```rust
struct Disk {
    drive: char,
    size_gb: f64,
    free_gb: f64,
}

let d = Disk { drive: 'D', size_gb: 500.0, free_gb: 42.0 };
println!("{}: {} GB free", d.drive, d.free_gb);
```

Field names use `snake_case`; struct names use `CamelCase`. Every field must be given a value when you make one.

To change a field, the whole variable must be `mut`:

```rust
let mut d = Disk { drive: 'D', size_gb: 500.0, free_gb: 42.0 };
d.free_gb = 60.0;
```

### Structs that hold other things

```rust
struct Server {
    name: String,
    role: String,
    disks: Vec<Disk>,
}
```

A `Server` owns its `name`, its `role` and its list of disks. When the `Server` is dropped, all of it is.

### Methods with impl

Functions that belong to a type go in an `impl` block. A **method** takes `self` (the value it's called on) as its first parameter:

```rust
impl Disk {
    fn percent_free(&self) -> f64 {
        self.free_gb / self.size_gb * 100.0
    }

    fn add_space(&mut self, gb: f64) {
        self.size_gb += gb;
        self.free_gb += gb;
    }
}

let mut d = Disk { drive: 'L', size_gb: 200.0, free_gb: 15.0 };
println!("{:.1}%", d.percent_free());
d.add_space(100.0);
```

`&self` borrows the value to read it, `&mut self` borrows it to change it (Day 7), and plain `self` takes ownership. Most methods use `&self`.

### Associated functions: new

A function in the `impl` block that doesn't take `self` is an **associated function**, called with `::`. The usual one is `new`, which builds a value:

```rust
impl Server {
    fn new(name: &str, role: &str) -> Server {
        Server { name: name.to_uppercase(), role: role.to_string(), disks: Vec::new() }
    }
}

let web = Server::new("lab-web01", "web");
```

`Self` (capital S) means "this type" inside an `impl`, so `fn new(...) -> Self` works too.

### Debug printing

`println!("{}", d)` doesn't work for your own struct until you say how to show it. For a quick look, let Rust write the debug version for you:

```rust
#[derive(Debug)]
struct Disk { drive: char, size_gb: f64, free_gb: f64 }

println!("{d:?}");     // Disk { drive: 'D', size_gb: 500.0, free_gb: 42.0 }
println!("{d:#?}");    // the same, one field per line
```

`#[derive(Debug)]` is an **attribute** that asks the compiler to generate code. You'll see `#[derive(Debug, Clone, PartialEq)]` and others on Day 17.

### Field shorthand and update syntax

```rust
let drive = 'C';
let d = Disk { drive, size_gb: 120.0, free_gb: 41.0 };      // drive: drive, shortened
let d2 = Disk { free_gb: 30.0, ..d };                        // the rest copied from d
```

!!! tip "Coming from PowerShell"
    A struct is like a `[pscustomobject]` with a fixed shape, or a PowerShell `class`. The difference: a Rust struct's fields and their types are checked when you compile, so a typo in a field name is an error, not a silent `$null`.

!!! note "More than one way"
    To keep data together you can use a tuple (`("LAB-WEB01", 'C', 120.0)`: fine for two or three values used nearby), a struct (named fields: better as soon as the data travels or grows), or a `HashMap` (Day 11: when the names aren't known in advance). Once you're writing `disk.2` and trying to remember what 2 was, it's time for a struct.

!!! warning "Security"
    Keep a struct's fields private (the default outside its module, Day 16) and change them only through methods that check the values. A `Disk` whose `free_gb` can be set bigger than its `size_gb` will produce nonsense reports that someone might act on.

## Try it

In a new project:

```rust
#[derive(Debug)]
struct Disk {
    drive: char,
    size_gb: f64,
    free_gb: f64,
}

impl Disk {
    fn percent_free(&self) -> f64 {
        self.free_gb / self.size_gb * 100.0
    }
}

fn main() {
    let d = Disk { drive: 'D', size_gb: 500.0, free_gb: 42.0 };
    println!("{d:?}");
    println!("{}: {:.1}% free", d.drive, d.percent_free());
}
```

## Example

A server with its disks, and a method that finds its worst disk:

```rust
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
```

`Option<&Disk>` means "maybe a borrowed disk": `Some(d)` or `None`. Day 9 covers `Option` and `match` properly; here it lets `worst_disk` say "no disks" without crashing.

## Lab

1. Run the example. Which disk is LAB-SQL01's worst, and what does LAB-WEB01 report?
2. Add a method `fn total_free(&self) -> f64` to `Server` that adds up every disk's free space.
3. Add a `fn status(&self) -> &'static str` method to `Disk`, using Day 5's Critical/Warning/OK levels, and print it for each disk.
4. Try changing `sql.add_disk` after making `sql` without `mut`. Read the error.
5. Remove `#[derive(Debug)]` from `Disk` and read the error on `{sql:#?}`. Why does `Server` need its disks to be `Debug` too?

## Check yourself

1. What's the difference between a method and an associated function?

    ??? question "Answer"
        A method takes `self` (as `&self`, `&mut self` or `self`) and is called on a value with `.`; an associated function doesn't, and is called on the type with `::`, like `Server::new`.

2. What does `&mut self` allow that `&self` doesn't?

    ??? question "Answer"
        Changing the value's fields inside the method.

3. What does `#[derive(Debug)]` do?

    ??? question "Answer"
        Asks the compiler to generate code so the struct can be printed with `{:?}` and `{:#?}`.

4. When is a struct better than a tuple?

    ??? question "Answer"
        When the data has more than a couple of values, travels between functions, or grows: named fields are clearer than positions.
