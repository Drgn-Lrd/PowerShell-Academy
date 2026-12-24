// diskcalc - percent free for one disk, with the types made explicit.
fn main() {
    let server: &str = "LAB-SQL01";      // fixed text in the program: &str
    let drive: char = 'D';
    let size_gb: u64 = 500;              // sizes can't be negative: unsigned
    let free_gb: u64 = 42;

    let used_gb = size_gb - free_gb;     // u64 - u64 is a u64
    // Division of two whole numbers drops the fraction, so convert to f64 first.
    let percent_free = free_gb as f64 / size_gb as f64 * 100.0;

    let report: String = format!(
        "{:<10} {}: {:>6} GB used, {:>4} GB free, {:>5.1}% free",
        server, drive, used_gb, free_gb, percent_free
    );
    println!("{report}");
}
