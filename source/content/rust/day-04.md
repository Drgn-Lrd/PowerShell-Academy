# Day 4: Control flow

**Goal:** make decisions with `if` and `match`, repeat work with `loop`, `while` and `for`, and use the fact that in Rust most of these produce a value.

**Time:** about 20 minutes reading, 25 minutes lab.

## Read

### if, else if, else

```rust
let percent = 8.5;
if percent < 10.0 {
    println!("Critical");
} else if percent < 20.0 {
    println!("Warning");
} else {
    println!("OK");
}
```

Conditions need no brackets, but the braces `{ }` around each block are required, even for one line. The condition must be a real `bool`: `if count { }` with a number is a compile error. Write `if count > 0 { }`.

Comparisons and logic look like most languages: `==`, `!=`, `<`, `<=`, `>`, `>=`, `&&` (and), `||` (or), `!` (not).

### if is an expression

In Rust, `if` produces a value, so you can assign its result:

```rust
let status = if percent < 10.0 {
    "Critical"
} else if percent < 20.0 {
    "Warning"
} else {
    "OK"
};
```

Every branch must give the same type, and notice there's no `;` after `"Critical"`, `"Warning"` and `"OK"`: the last expression in a block, without a semicolon, is the block's value. Day 5 comes back to this.

### loop, and break with a value

`loop` repeats forever until you `break`:

```rust
let mut attempt = 0;
let answered = loop {
    attempt += 1;
    let ok = attempt == 2;          // pretend the second try works
    if ok {
        break true;                 // leave the loop, and the loop's value is true
    }
    if attempt == 3 {
        break false;
    }
};
println!("Answered: {answered} after {attempt} attempts");
```

### while

```rust
let mut retries_left = 3;
while retries_left > 0 {
    println!("{retries_left} retries left");
    retries_left -= 1;
}
```

### for

`for` loops over anything that can be iterated: ranges, arrays, vectors (lists, Day 11), lines of text.

```rust
for n in 1..=3 {                     // 1, 2, 3 (..= includes the end; .. doesn't)
    println!("Pass {n}");
}

let servers = ["LAB-WEB01", "LAB-WEB02", "LAB-SQL01"];
for server in servers {
    println!("Checking {server}");
}

for (i, server) in servers.iter().enumerate() {
    println!("{}. {server}", i + 1);
}
```

`for` is the loop you'll use most. It can't run past the end of a collection, so there's no counting mistake to make.

`continue` skips to the next pass and `break` leaves the loop, as in other languages.

### A first look at match

`match` compares a value against patterns and runs the first one that fits:

```rust
let code = 503;
let meaning = match code {
    200 => "OK",
    301 | 302 => "Redirect",
    404 => "Not found",
    500..=599 => "Server error",
    _ => "Something else",
};
```

`|` means "or", `500..=599` is a range, and `_` matches anything left. The compiler insists that every possible value is covered, which is why there's a `_` arm here. Day 9 shows where this really shines.

!!! tip "Coming from PowerShell"
    `match` is like `switch`, but it checks that you've handled every case, and it returns a value. `foreach ($s in $servers)` becomes `for s in servers`, and `1..3` becomes `1..=3`, because Rust's plain `1..3` stops before 3.

!!! note "More than one way"
    Sorting a percentage into a status works with an `if` chain or with `match` on ranges of a whole number. For floating-point numbers, use `if`: `match` on `f64` ranges is allowed but awkward, and an `if` chain says exactly where each boundary sits.

!!! warning "Security"
    A `loop` with no reachable `break` runs forever and can pin a CPU core on a server. When you loop waiting for something (a service, a port), always count attempts or check a time limit.

## Try it

In a new project, put this in `main` and `cargo run`:

```rust
fn main() {
    let codes = [200, 302, 404, 500, 503, 418];
    for code in codes {
        let meaning = match code {
            200 => "OK",
            301 | 302 => "Redirect",
            404 => "Not found",
            500..=599 => "Server error",
            _ => "Something else",
        };
        println!("{code}: {meaning}");
    }
}
```

## Example

Disks sorted into OK, Warning and Critical, with a retry loop that gives up after three attempts. The disks are **tuples**: fixed groups of values in round brackets.

```rust
// diskstatus - classify disks, and retry a pretend check up to three times.
fn main() {
    let disks = [
        ("LAB-WEB01", 'C', 120.0, 41.0),
        ("LAB-WEB02", 'C', 120.0, 19.5),
        ("LAB-SQL01", 'D', 500.0, 140.0),
        ("LAB-SQL01", 'L', 200.0, 15.0),
    ];

    for (server, drive, size_gb, free_gb) in disks {
        let percent: f64 = free_gb / size_gb * 100.0;
        let status = if percent < 10.0 {
            "Critical"
        } else if percent < 20.0 {
            "Warning"
        } else {
            "OK"
        };
        println!("{server:<10} {drive}: {percent:5.1}% free  {status}");
    }

    // Pretend a remote check only answers on the second try.
    let mut attempt = 0;
    let answered = loop {
        attempt += 1;
        if attempt == 2 {
            break true;
        }
        if attempt == 3 {
            break false;
        }
    };
    println!("Remote check answered: {answered} (attempts: {attempt})");
}
```

## Lab

1. Run the example and check each percentage by hand for one disk.
2. Add a `"Full"` status for 0 GB free. Where does it have to go in the `if` chain?
3. Change the retry loop so it never answers. What prints, and how many attempts did it make?
4. Use `continue` to skip disks on `LAB-WEB02`.
5. Write a `match` that turns a drive letter into a purpose: `'C'` is "System", `'D'` is "Data", `'L'` is "Logs", anything else "Other".

## Check yourself

1. Why doesn't `if count { }` compile when `count` is a number?

    ??? question "Answer"
        Rust needs a real `bool` in a condition and never treats numbers as true or false. Write `if count > 0 { }`.

2. What's the difference between `1..3` and `1..=3`?

    ??? question "Answer"
        `1..3` is 1 and 2 (the end is excluded); `1..=3` is 1, 2 and 3.

3. Why must a `match` on a number usually end with a `_` arm?

    ??? question "Answer"
        `match` must cover every possible value, and a number has too many to list. `_` handles everything else.

4. How can a `loop` give back a value?

    ??? question "Answer"
        With `break value;`. The loop expression then has that value, as in `let answered = loop { ... break true; };`.
