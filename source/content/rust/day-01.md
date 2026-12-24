# Day 1: Why Rust, and setting it up on Windows

**Goal:** understand what Rust is good for and what it asks of you, install it on a lab machine with everything it needs, and compile and run a first program.

**Time:** about 20 minutes reading, 25 minutes lab (most of it waiting for installers).

## Read

### What Rust is

**Rust** is a compiled programming language. You write source code, the **compiler** checks it and turns it into a program, an `.exe` on Windows, and that program runs on its own: no Rust, Python or .NET needed on the machine that runs it.

What makes Rust different from the scripting languages on this site:

- **Fast:** Rust programs run about as fast as C and C++, much faster than PowerShell or Python for heavy work like reading big log files.
- **Safe:** the compiler refuses to build code with whole families of bugs, like using memory after it's been freed or two threads changing the same data at once. Microsoft, Google and others write new Windows and Android components in Rust for this reason.
- **One file to ship:** a release build is usually a single `.exe` you can copy to a server.

And the honest cost: Rust asks more of you up front. The compiler is strict, some ideas (ownership and borrowing, Days 6 and 7) are new even to experienced programmers, and a quick one-off job is still faster to write in PowerShell. Rust shines for tools you'll run often, on many machines, or on lots of data.

!!! tip "Coming from PowerShell"
    A PowerShell script is read and run line by line every time. A Rust program is checked and compiled once, then the `.exe` runs. Most mistakes that would only show up halfway through a script run are caught before a Rust program runs at all.

### What gets installed

- **rustup:** installs and updates Rust itself, and switches between versions.
- **rustc:** the compiler. You'll rarely call it directly.
- **cargo:** Rust's build tool and package manager. You'll use it for almost everything: creating projects, building, running, testing and adding libraries (called **crates**).
- **A linker:** on Windows, Rust's usual setup uses Microsoft's linker and Windows libraries from the **Visual Studio Build Tools** (the "Desktop development with C++" workload).

### Installing on a lab machine

1. Get the installer from **rustup.rs** (the official site) or your organization's approved software source, never a mirror you found by search.
2. Run `rustup-init.exe`. If the Visual Studio Build Tools aren't installed, it offers to install them for you; accept, or install them yourself first.
3. Accept the default installation. It puts the tools in `%USERPROFILE%\.cargo\bin` and adds that folder to your PATH.
4. Open a **new** terminal (so the PATH change takes effect) and check:

```bat
rustc --version
cargo --version
rustup --version
rustup show
```

`rustup show` lists the installed toolchain, such as `stable-x86_64-pc-windows-msvc`: stable Rust, 64-bit Windows, using Microsoft's tools.

!!! warning "Security"
    Install on a lab machine first, and ask before installing compilers on servers: many organizations don't allow build tools on production machines. You don't need them there anyway: build on your workstation or a build server and copy only the finished `.exe`. The Visual Studio Build Tools also have their own license terms; check what your organization allows.

!!! note "More than one way"
    Rust can also use the GNU toolchain on Windows (`x86_64-pc-windows-gnu`) instead of Microsoft's, which avoids the Visual Studio Build Tools. The MSVC toolchain is the default and the one most Windows guides assume, so this course uses it.

### Keeping Rust up to date

A new stable Rust comes out every six weeks. `rustup update` brings you up to date; old code keeps compiling, because Rust takes backward compatibility seriously.

### An editor

**Visual Studio Code** with the **rust-analyzer** extension gives completion, inline type hints and the compiler's errors as you type. Install both from approved sources.

## Try it

After installing, in a new terminal:

```bat
rustc --version
cargo --version
rustup show
rustup doc --book
```

The last one opens **The Rust Programming Language** (often just "the book"), the official guide, from your own disk. It works offline, and it's the best companion to this course.

## Example

The smallest real program: print a greeting and the computer's name. Save it as `C:\Lab\Rust\hello.rs`.

```rust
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
```

Compile and run it directly with the compiler:

```bat
cd C:\Lab\Rust
rustc hello.rs
hello.exe
```

`rustc` makes `hello.exe` (and a `hello.pdb` debugging file) in the same folder. Copy `hello.exe` to another 64-bit Windows machine and it runs there too, with no Rust installed. From Day 2 on you'll use `cargo` instead of calling `rustc` yourself.

## Lab

Use a lab machine, never production.

1. Install Rust with rustup, including the Visual Studio Build Tools if it asks.
2. Open a new terminal and check the versions of `rustc`, `cargo` and `rustup`. Which toolchain does `rustup show` report?
3. Save `hello.rs`, compile it with `rustc`, and run it. How big is the `.exe`?
4. Break the program on purpose: delete the `;` after the first `println!` line and compile again. Read the error: where does it point, and does it suggest a fix?
5. Open the book with `rustup doc --book` and find the chapter on installation, to compare with what you just did.

## Check yourself

1. What does the machine that runs a compiled Rust `.exe` need installed?

    ??? question "Answer"
        Nothing Rust-specific. The `.exe` runs on its own on a compatible version of Windows.

2. What's the difference between `rustup`, `rustc` and `cargo`?

    ??? question "Answer"
        `rustup` installs and updates Rust; `rustc` is the compiler; `cargo` builds, runs, tests and manages projects and their crates.

3. Why does Rust on Windows need the Visual Studio Build Tools?

    ??? question "Answer"
        The default MSVC toolchain uses Microsoft's linker and Windows libraries to produce the final `.exe`.

4. Name one good reason to write a tool in Rust instead of PowerShell, and one reason not to.

    ??? question "Answer"
        For: speed on large amounts of data, a single `.exe` to ship, or many bugs caught by the compiler. Against: a quick one-off job, or anything that leans on Windows management commands, is faster to write in PowerShell.
