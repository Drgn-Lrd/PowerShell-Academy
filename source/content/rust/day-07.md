# Day 7: Borrowing

**Goal:** lend values to functions with references instead of moving or cloning them, know the two borrowing rules and why they exist, and use string slices.

**Time:** about 25 minutes reading, 25 minutes lab.

## Read

### References: lending, not giving

A **reference** lets code use a value without owning it. You make one with `&`:

```rust
fn shout(text: &str) {                  // takes a borrowed string
    println!("{}", text.to_uppercase());
}

fn main() {
    let server = String::from("lab-sql01");
    shout(&server);                     // lend it
    shout(&server);                     // and again: server still owns it
    println!("{server}");
}
```

Borrowing is like handing someone a document to read: they give it back when they're done, and it's still yours. The function can't drop it, because it never owned it.

### Mutable references

A plain `&` reference is read-only. To let a function change a value, lend it with `&mut`, and the variable itself must be `mut`:

```rust
fn add_domain(name: &mut String) {
    name.push_str(".lab.local");
}

fn main() {
    let mut name = String::from("lab-web01");
    add_domain(&mut name);
    println!("{name}");        // lab-web01.lab.local
}
```

### The two rules

At any moment, a value can have **either**:

- **any number of `&` references** (many readers), **or**
- **exactly one `&mut` reference** (one writer),

but not both. And a reference can never outlive the value it points to.

```rust
let mut names = vec![String::from("LAB-WEB01")];
let first = &names[0];         // a read-only borrow of the list
names.push(String::from("LAB-WEB02"));   // error: can't change the list while it's borrowed
println!("{first}");
```

```text
error[E0502]: cannot borrow `names` as mutable because it is also borrowed as immutable
```

This isn't fussiness. Pushing to a list can move its contents to a bigger block of memory, which would leave `first` pointing at memory that's been freed. In other languages that's a crash or a security hole; in Rust it doesn't compile.

The borrow lasts only until its **last use**, so moving the `println!` above the `push` fixes it.

### &str: string slices

`&str` is a borrowed view of some text: all of a `String`, part of it, or text in quotes in your program.

```rust
let fqdn = String::from("lab-web01.lab.local");
let host: &str = &fqdn[..9];              // "lab-web01": the first 9 bytes
let short = fqdn.split('.').next().unwrap();   // also "lab-web01", found by splitting
```

Because a `&String` turns into a `&str` automatically, a function that takes `&str` accepts both, which is why Day 3 said to take text as `&str`.

Slicing with `[..9]` counts **bytes**, and a character like `é` is two bytes; slicing in the middle of one stops the program. Prefer `split`, `find` and friends to hand-counted positions.

### Slices of lists

The same idea works for lists: `&[u64]` is a borrowed view of some numbers, and a function that takes one accepts a whole `Vec` or part of it.

```rust
fn total(sizes: &[u64]) -> u64 {
    sizes.iter().sum()
}
let sizes = vec![120, 120, 500];
total(&sizes);          // the whole list
total(&sizes[..2]);     // just the first two
```

!!! tip "Coming from PowerShell"
    PowerShell passes most objects by reference all the time, and any function can change them. Rust makes you say which you mean: `&` to read, `&mut` to change, and only one writer at a time. It's more to type, and it's why two parts of a Rust program can't quietly change the same data under each other.

!!! note "More than one way"
    A function that needs a server name can take `String` (it takes ownership: fine if it keeps it), `&str` (it only reads it: the usual choice), or `&mut String` (it changes it in place). Pick the least it needs: `&str`, unless it has a reason for more.

!!! warning "Security"
    The borrowing rules are what stop "data races", where two threads change the same data at once and corrupt it. Rust checks them at compile time, so a whole class of hard-to-find bugs can't reach your servers.

## Try it

In a new project, run this, then try the line marked `// error`:

```rust
fn length(text: &str) -> usize {
    text.len()
}

fn main() {
    let mut name = String::from("lab-web01");
    println!("{} has {} bytes", name, length(&name));
    let r1 = &name;
    let r2 = &name;                  // many readers: fine
    println!("{r1} {r2}");
    let w = &mut name;               // one writer, after the readers are done: fine
    w.push_str(".lab.local");
    // println!("{r1}");             // error: r1 is still in use while w exists
    println!("{name}");
}
```

## Example

Day 6's server list, rewritten to borrow instead of clone:

```rust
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
```

`short_name` returns a `&str` that points **into** its argument, so Rust makes sure the result isn't used after the original `String` is gone.

## Lab

1. Run the example. Then change `report(&names)` to `report(names)` and read the error.
2. Add the push-while-borrowed example from Read to `main`, read the E0502 error, and fix it by moving the `println!`.
3. Write `fn count_web(names: &[String]) -> usize` that counts names containing `"web"`, and call it.
4. In `short_name`, try returning `String::from(...)`'s `&str` from inside the function (`let s = String::from(fqdn); &s`). Read the error: why can't a reference outlive its value?
5. Rewrite your Day 6 lab's `make_names` caller so nothing is cloned.

## Check yourself

1. What's the difference between `&` and `&mut`?

    ??? question "Answer"
        `&` lends a value to read; `&mut` lends it to change. A `&mut` borrow needs the variable to be `mut`.

2. What are the two borrowing rules?

    ??? question "Answer"
        Either any number of `&` references or exactly one `&mut` at a time, not both; and a reference can't outlive the value it points to.

3. Why does a function usually take `&str` rather than `&String`?

    ??? question "Answer"
        `&str` accepts both borrowed Strings and quoted text, so it's more flexible, and it only needs to read.

4. Why is pushing to a list you've borrowed from an error?

    ??? question "Answer"
        Pushing can move the list's contents to new memory, leaving the borrowed reference pointing at freed memory.
