# Day 15: Crates and dependencies

**Goal:** find and add crates, understand versions in `Cargo.toml` and `Cargo.lock`, update on purpose, check a crate before you trust it, and vendor everything so a machine without internet access can build your tool.

**Time:** about 25 minutes reading, 30 minutes lab.

## Read

### Crates and crates.io

A **crate** is a package of Rust code. Your project is one; `clap` from yesterday is another. Public crates live on [crates.io](https://crates.io), with their documentation on [docs.rs](https://docs.rs).

```text
cargo add chrono              add the latest version to Cargo.toml
cargo add serde --features derive
cargo add walkdir@2.5         a particular version
cargo remove chrono
```

`cargo add` edits the `[dependencies]` section of `Cargo.toml`:

```toml
[package]
name = "logscan"
version = "0.2.0"
edition = "2024"

[dependencies]
clap = { version = "4.6", features = ["derive"] }
walkdir = "2.5"
```

The next `cargo build` downloads the crates (and the crates they depend on), compiles them once, and keeps them for later builds.

### Versions

Crates use **semantic versioning**: `MAJOR.MINOR.PATCH`. A patch fixes bugs, a minor version adds things without breaking anything, and a major version may break code that uses it.

`walkdir = "2.5"` means "2.5.0 or any later 2.x": Cargo takes newer compatible versions, never 3.0. (For crates still at `0.x`, the second number counts as the major one.) Pin an exact version with `"=2.5.0"` only when you have a reason.

### Cargo.lock

The first build writes `Cargo.lock`: the **exact** version of every crate used, dependencies of dependencies included, with a checksum of each. Later builds use exactly those, so the tool builds the same next month and on another machine.

- Keep `Cargo.lock` in source control for programs.
- `cargo update` moves every crate to the newest version `Cargo.toml` allows, and rewrites the lock file. `cargo update -p clap` updates one.
- `cargo tree` shows every crate and what pulled it in. `cargo tree -d` shows crates included at two versions.
- `cargo build --locked` fails instead of changing `Cargo.lock`, which is what you want for a release build.

### Checking a crate before you trust it

A crate's code runs inside your program with your program's permissions, and a crate with a build script runs code on **your machine** while it compiles. Before adding one:

- **Name:** look-alike names (`clapp`, `walk-dir`) are a known trick.
- **The crates.io page:** downloads, how long it's been around, how recently it was updated, its repository and its owners.
- **What it pulls in:** `cargo tree -p <crate>` after adding it. One small crate can bring dozens.
- **Known problems:** `cargo audit` (install it with `cargo install cargo-audit`) checks `Cargo.lock` against the RustSec database of reported vulnerabilities.
- **Your organization's rules:** an approved list or an internal mirror comes first.

The standard library already covers a lot: files, paths, processes, networking, collections and threads. Use it when it does the job.

### Vendoring: building with no internet

Servers on a closed network can't reach crates.io. `cargo vendor` copies the source of every crate in `Cargo.lock` into a `vendor` folder in the project:

```text
cargo vendor
```

It prints the setting to add to `.cargo/config.toml` in the project, so Cargo uses the folder instead of the internet:

```toml
[source.crates-io]
replace-with = "vendored-sources"

[source.vendored-sources]
directory = "vendor"
```

Copy the whole project, `vendor` included, to the closed network and build with:

```text
cargo build --release --offline --locked
```

`--offline` refuses to touch the network, and `--locked` refuses to change `Cargo.lock`. The closed machine still needs the Rust toolchain itself, installed from the offline installer.

Often simpler still: build the `.exe` on a connected machine and copy only that. A Rust release build needs no runtime and no crates on the machine that runs it.

!!! tip "Coming from PowerShell"
    crates.io is the PowerShell Gallery, `cargo add` is `Install-Module` for one project (not the whole machine), and `Cargo.lock` is like pinning every module and every module it needs with `RequiredVersion`. Vendoring is like `Save-Module` into a folder you carry to a server without internet access.

!!! note "More than one way"
    To get a tool onto a closed network you can copy the built `.exe` (simplest: nothing else is needed to run it), vendor the crates and build there (when the code must be built on that network), or point Cargo at an internal registry mirror your organization runs. Choose by what your security team approves.

!!! warning "Security"
    `cargo install` and `cargo build` run build scripts from every crate, so add crates only after checking them, and update them on purpose (with `cargo audit` afterwards), not by accident. Commit `Cargo.lock`, build releases with `--locked`, and review what `cargo update` changed before you ship it.

## Try it

In your Day 14 project:

```text
cargo tree
cargo tree -d
cargo add walkdir
cargo tree -p walkdir
cargo remove walkdir
```

How many crates does `clap` bring in? Does anything appear twice?

## Example

The finished `Cargo.toml` for the log tool, with a release profile that makes a small, fast `.exe`, and the vendoring setting beside it:

```toml
# Cargo.toml - the log tool's manifest.
[package]
name = "logscan"
version = "0.2.0"
edition = "2024"
description = "Copy matching lines from .log files into one report"

[dependencies]
clap = { version = "4.6", features = ["derive"] }

[profile.release]
opt-level = 3          # optimize for speed (the default for release)
lto = true             # optimize across crates: slower to build, smaller and faster to run
codegen-units = 1      # one unit, for the best optimization
strip = true           # leave debug symbols out of the .exe
panic = "abort"        # stop at once on a panic, instead of unwinding: smaller .exe
```

And `.cargo/config.toml`, added after running `cargo vendor`:

```toml
# .cargo/config.toml - build from the vendor folder, never from the internet.
[source.crates-io]
replace-with = "vendored-sources"

[source.vendored-sources]
directory = "vendor"
```

The steps, from connected machine to closed network:

```text
cargo build --release              # on the connected machine: fills Cargo.lock
cargo vendor                       # copies every crate's source into .\vendor
(add .cargo\config.toml as above)
cargo build --release --offline --locked     # proves it builds with no network
(copy the whole folder to the closed network, and run the same build there)
```

## Lab

1. Add the release profile to your Day 14 project, build with `cargo build --release`, and compare the size of `target\release\logscan.exe` with and without it.
2. Look up `clap` on crates.io: how many downloads, who owns it, when was the last release, and where is its repository?
3. Run `cargo vendor`, add `.cargo\config.toml`, then disconnect the network (or set `$env:CARGO_NET_OFFLINE = "true"`) and build with `--offline --locked`. Did it build?
4. Change `clap = "4.6"` to `"=4.5.0"` and build with `--locked`. What does Cargo say, and why?
5. If your machine can install it, run `cargo install cargo-audit`, then `cargo audit` in the project. Remove the vendor folder and config when you're done, or keep them if this tool is going to a closed network.

## Check yourself

1. What does `walkdir = "2.5"` allow Cargo to use?

    ??? question "Answer"
        2.5.0 or any later 2.x version, but not 3.0.

2. What does `Cargo.lock` record, and should a program's be committed?

    ??? question "Answer"
        The exact version and checksum of every crate used; yes, so builds are repeatable.

3. What do `--offline` and `--locked` do?

    ??? question "Answer"
        `--offline` refuses to use the network; `--locked` refuses to change `Cargo.lock`.

4. What's the simplest way to get a Rust tool onto a machine without internet access?

    ??? question "Answer"
        Build the release `.exe` on a connected machine and copy just that file; it needs no runtime or crates to run.
