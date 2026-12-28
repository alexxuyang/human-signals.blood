use nix::sys::signal::Signal;
use std::{hint::black_box, time::Instant};

fn main() {
    let nums = black_box([15, 2, 9, 1, 11, 13, 6, 3]);
    let names = black_box([
        "SIGTERM", "SIGINT", "SIGKILL", "SIGHUP", "SIGSEGV", "SIGPIPE", "SIGABRT", "SIGQUIT",
    ]);
    let messy = black_box([
        " term ", "int", "KILL", " hup", "sIgSeGv", "Pipe", " abrt", "quit ",
    ]);
    let bad = black_box([
        "SIGBAD", "SIGXYZ", "SIGUNKN", "SIGZZ", "SIGOTHER", "SIGTEST", "SIGNOPE", "SIGNA",
    ]);
    let invalid = black_box([0, 65, 90, 127, 128, 137, 255, 999]);
    let n = 262144;
    for id in 0..5 {
        for j in 0..17 {
            let mut sum = 0usize;
            let t = Instant::now();
            for i in 0..n {
                let k = i % 8;
                sum += match id {
                    0 => names[k].parse::<Signal>().unwrap() as usize,
                    1 => Signal::try_from(nums[k]).unwrap().as_str().len(),
                    2 => {
                        let mut key = messy[k].trim().to_ascii_uppercase();
                        if !key.starts_with("SIG") {
                            key.insert_str(0, "SIG");
                        }
                        key.parse::<Signal>().unwrap() as usize
                    }
                    3 => usize::from(bad[k].parse::<Signal>().is_err()),
                    _ => usize::from(Signal::try_from(invalid[k]).is_err()),
                };
            }
            let ns = t.elapsed().as_nanos();
            if j >= 6 {
                eprintln!("{id} {n} {ns} {sum}");
            }
        }
    }
}
