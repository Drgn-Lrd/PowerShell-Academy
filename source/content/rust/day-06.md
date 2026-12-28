# Day 6: Ownership

**Goal:** understand how Rust manages memory without a garbage collector: every value has one owner, values move, and they're freed when their owner goes out of scope. Read and fix the "use of moved value" error.

**Time:** about 25 minutes reading, 25 minutes lab.

## Read

### Why ownership exists

Every program has to give memory back when it's done with it. PowerShell, Python and C# use a **garbage collector**, which pauses now and then to find memory nobody uses. C and C++ make you free it by hand, which is fast but leads to crashes and security holes when it's done wrong. Rust does neither: the **compiler** works out when each value is no longer needed, and frees it there. The rules it uses are called **ownership**, and they're why Rust programs are both fast and memory-safe.

### The three rules

1. Every value has one **owner**: the variable that holds it.
2. There's only one owner at a time.
3. When the owner goes **out of scope** (its `{ }` block ends), the value is **dropped**: its memory is freed.

```rust
fn main() {
    {
        let name = String::from("LAB-WEB01");   // name owns the String
        println!("{name}");
    }                                            // name goes out of scope: the String is dropped
    // println!("{name}");                       // error: name doesn't exist here
}
```

### Moves

Assigning a `String` to another variable, or passing it to a function, **moves** it: the new variable owns it, and the old one can't be used any more.

```rust
let a = String::from("LAB-WEB01");
let b = a;                 // the String moves from a to b
// println!("{a}");        // error[E0382]: borrow of moved value: `a`
println!("{b}");
```

Why not just copy it? A `String`'s text lives on the **heap** (memory that can grow), and the variable holds a pointer to it. If both `a` and `b` pointed at the same text, both would try to free it at the end of `main`. Moving means exactly one owner frees it, exactly once.

The compiler's message tells you where the move happened:

```text
error[E0382]: borrow of moved value: `a`
 --> src/main.rs:4:16
  |
2 |     let a = String::from("LAB-WEB01");
  |         - move occurs because `a` has type `String`, which does not implement the `Copy` trait
3 |     let b = a;
  |             - value moved here
4 |     println!("{a}");
  |                ^ value borrowed here after move
  |
help: consider cloning the value if the performance cost is acceptable
  |
3 |     let b = a.clone();
  |              ++++++++
```

The compiler even suggests a fix. It's often a good one, but read the next sections before taking it every time.

### Moves into functions

```rust
fn shout(text: String) {
    println!("{}", text.to_uppercase());
}                                         // text is dropped here

fn main() {
    let server = String::from("lab-sql01");
    shout(server);                        // server moves into the function
    // shout(server);                     // error: server was moved
}
```

A function that takes a `String` takes ownership of it. Tomorrow's lesson shows how to lend it instead.

### Copy types

Small values that live entirely on the **stack** (integers, floats, `bool`, `char`, and tuples of them) are **copied** instead of moved, because copying them is cheap and there's nothing to free:

```rust
let size: u64 = 500;
let other = size;          // a copy: both are usable
println!("{size} {other}");
```

### clone: an explicit copy

When you really want two independent copies of a `String`, ask for one with `.clone()`:

```rust
let a = String::from("LAB-WEB01");
let b = a.clone();         // a new String with the same text
println!("{a} {b}");       // both are fine
```

`clone` is a real copy of the data, so it costs time and memory. It's the right fix sometimes, but if you find yourself cloning everywhere to keep the compiler quiet, Day 7's borrowing is usually the better answer.

### Returning ownership

A function can hand a value back, which moves it to the caller:

```rust
fn make_name(n: u32) -> String {
    format!("LAB-WEB{n:02}")       // the new String moves out to whoever called
}
```

!!! tip "Coming from PowerShell"
    In PowerShell, `$b = $a` makes two names for the same object (for most types), and the garbage collector cleans up later. In Rust, `let b = a;` for a `String` hands the value over, and `a` is finished. There's nothing to clean up later, because the compiler already put the clean-up in the right place.

!!! note "More than one way"
    When the compiler says a value was moved, there are three common fixes: borrow it instead (`&a`, Day 7), clone it (`a.clone()`) when you really need two copies, or restructure so the value is only needed in one place. Try borrowing first.

!!! warning "Security"
    Ownership is the reason safe Rust has no "use after free" or "double free" bugs, two of the most common causes of security holes in C and C++. When the compiler refuses your code over ownership, it's preventing one of those, so fix the design rather than looking for a way around the check.

## Try it

In a new project (`cargo new own_lab`), put this in `main.rs` and run `cargo run`. Then uncomment each line marked `// error` one at a time and read the message with `cargo check`.

```rust
fn shout(text: String) {
    println!("{}", text.to_uppercase());
}

fn main() {
    let a = String::from("lab-web01");
    let b = a;
    // println!("{a}");   // error: a was moved into b
    shout(b);
    // shout(b);          // error: b was moved into shout
    let size: u64 = 500;
    let copy = size;      // u64 is Copy: both still work
    println!("{size} {copy}");
}
```

## Example

A server list built, moved, cloned and dropped, with comments saying who owns what at each step:

```rust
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
```

`Vec<String>` is a list of Strings; Day 11 covers it properly. The `&names` in the `for` loop borrows the list so the loop doesn't take it, which is tomorrow's topic.

## Lab

1. Run the example. Then uncomment the `names.len()` line and read the error. Which line does it say the move happened on?
2. Fix it three ways, one at a time: print the length before calling `report`; pass `names.clone()` to `report`; and change `report` to return the list back along with the count. Which fix is cheapest?
3. Make a `String` in an inner `{ }` block and try to use it after the block. Read the error.
4. Change `size` in the Try it to a `String` and run it. Why does the same code fail now?
5. Write `fn make_names(count: u32) -> Vec<String>` that returns LAB-WEB01 up to LAB-WEB0N, and print them in `main`.

## Check yourself

1. What happens to a value when its owner goes out of scope?

    ??? question "Answer"
        It's dropped: its memory is freed, right there, by code the compiler put in.

2. Why does `let b = a;` move a `String` but copy a `u64`?

    ??? question "Answer"
        A `String` owns text on the heap, and two owners would both try to free it. A `u64` is a small stack value that implements `Copy`, so copying it is cheap and safe.

3. What does `clone()` do, and what does it cost?

    ??? question "Answer"
        Makes a full, independent copy of the value's data. It costs time and memory, so prefer borrowing when you only need to read.

4. What does passing a `String` to `fn f(text: String)` do to the variable you passed?

    ??? question "Answer"
        Moves it into the function, so you can't use it afterwards unless the function gives it back.
