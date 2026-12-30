use std::process::Command;
use sysinfo::{ProcessesToUpdate, System};
use tutudev_domain::{ProcessMemoryInfo, ReclaimResult, SystemSnapshot};

fn categorize_process(name: &str) -> &'static str {
    let lower = name.to_ascii_lowercase();
    if lower.contains("vmmem")
        || lower.contains("docker")
        || lower.contains("wsl")
        || lower.contains("podman")
    {
        "Container / WSL"
    } else if lower.contains("code")
        || lower.contains("cursor")
        || lower.contains("zed")
        || lower.contains("tsserver")
        || lower.contains("intelephense")
        || lower.contains("gopls")
    {
        "Editor / LSP"
    } else if lower.contains("mysql")
        || lower.contains("maria")
        || lower.contains("postgres")
        || lower.contains("redis")
        || lower.contains("navicat")
        || lower.contains("dbeaver")
    {
        "Database"
    } else if lower.contains("node")
        || lower.contains("php")
        || lower.contains("npm")
        || lower.contains("vite")
        || lower.contains("nginx")
    {
        "Runtime / Web"
    } else if lower.contains("winword")
        || lower.contains("excel")
        || lower.contains("soffice")
    {
        "Office"
    } else if lower.contains("chrome")
        || lower.contains("msedge")
        || lower.contains("firefox")
    {
        "Browser"
    } else {
        "System"
    }
}

pub fn is_wsl_available() -> bool {
    let mut cmd = Command::new("wsl");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    cmd.arg("--status")
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

pub fn capture_snapshot(top_n: usize) -> SystemSnapshot {
    let mut sys = System::new_all();
    sys.refresh_memory();
    sys.refresh_cpu_usage();
    sys.refresh_processes(ProcessesToUpdate::All, true);

    let total_ram_mb = sys.total_memory() as f64 / (1024.0 * 1024.0);
    let used_ram_mb = sys.used_memory() as f64 / (1024.0 * 1024.0);
    let available_ram_mb = sys.available_memory() as f64 / (1024.0 * 1024.0);
    let ram_usage_percent = if total_ram_mb > 0.0 {
        ((used_ram_mb / total_ram_mb) * 100.0) as f32
    } else {
        0.0
    };

    let total_swap_mb = sys.total_swap() as f64 / (1024.0 * 1024.0);
    let used_swap_mb = sys.used_swap() as f64 / (1024.0 * 1024.0);
    let cpu_usage_percent = sys.global_cpu_usage();

    let mut procs: Vec<ProcessMemoryInfo> = sys
        .processes()
        .iter()
        .map(|(pid, p)| {
            let name = p.name().to_string_lossy().into_owned();
            let category = categorize_process(&name).to_string();
            ProcessMemoryInfo {
                pid: pid.as_u32(),
                name,
                memory_mb: (p.memory() as f64 / (1024.0 * 1024.0) * 10.0).round() / 10.0,
                cpu_percent: (p.cpu_usage() * 10.0).round() / 10.0,
                category,
            }
        })
        .collect();

    let heavy_dev_ram_mb: f64 = procs
        .iter()
        .filter(|p| {
            matches!(
                p.category.as_str(),
                "Container / WSL" | "Editor / LSP" | "Database" | "Runtime / Web" | "Office"
            )
        })
        .map(|p| p.memory_mb)
        .sum();

    procs.sort_by(|a, b| {
        b.memory_mb
            .partial_cmp(&a.memory_mb)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    procs.truncate(top_n.max(1));

    SystemSnapshot {
        os_name: System::long_os_version().unwrap_or_else(|| std::env::consts::OS.to_string()),
        host_name: System::host_name().unwrap_or_else(|| "localhost".to_string()),
        total_ram_mb: (total_ram_mb * 10.0).round() / 10.0,
        used_ram_mb: (used_ram_mb * 10.0).round() / 10.0,
        available_ram_mb: (available_ram_mb * 10.0).round() / 10.0,
        ram_usage_percent: (ram_usage_percent * 10.0).round() / 10.0,
        total_swap_mb: (total_swap_mb * 10.0).round() / 10.0,
        used_swap_mb: (used_swap_mb * 10.0).round() / 10.0,
        cpu_usage_percent: (cpu_usage_percent * 10.0).round() / 10.0,
        wsl_available: is_wsl_available(),
        top_processes: procs,
        heavy_dev_ram_mb: (heavy_dev_ram_mb * 10.0).round() / 10.0,
    }
}

pub fn shutdown_wsl_memory() -> ReclaimResult {
    if !cfg!(target_os = "windows") {
        return ReclaimResult {
            success: false,
            action: "wsl_shutdown".into(),
            message: "Fitur `wsl --shutdown` khusus untuk Windows dengan WSL2.".into(),
            freed_hint: "Di Linux, gunakan tombol Tepuk Tutu untuk stop service idle.".into(),
        };
    }

    let mut cmd = Command::new("wsl");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    match cmd.arg("--shutdown").output() {
        Ok(out) if out.status.success() => ReclaimResult {
            success: true,
            action: "wsl_shutdown".into(),
            message: "WSL2 dimatikan. RAM vmmemWSL berhasil dilepas!".into(),
            freed_hint: "Biasanya membebaskan 1.5 GB – 5 GB RAM.".into(),
        },
        Ok(out) => ReclaimResult {
            success: false,
            action: "wsl_shutdown".into(),
            message: format!(
                "WSL gagal dimatikan: {}",
                String::from_utf8_lossy(&out.stderr).trim()
            ),
            freed_hint: "Pastikan WSL2 tidak sedang terkunci.".into(),
        },
        Err(e) => ReclaimResult {
            success: false,
            action: "wsl_shutdown".into(),
            message: format!("Perintah wsl tidak ditemukan: {e}"),
            freed_hint: "WSL2 belum terpasang di perangkat ini.".into(),
        },
    }
}

pub fn process_memory_mb(pid: u32) -> f64 {
    let mut sys = System::new();
    let sys_pid = sysinfo::Pid::from_u32(pid);
    sys.refresh_processes(ProcessesToUpdate::Some(&[sys_pid]), true);
    sys.process(sys_pid)
        .map(|p| (p.memory() as f64 / (1024.0 * 1024.0) * 10.0).round() / 10.0)
        .unwrap_or(0.0)
}

pub fn kill_process_by_pid(pid: u32) -> Result<String, String> {
    let mut sys = System::new();
    let sys_pid = sysinfo::Pid::from_u32(pid);
    sys.refresh_processes(ProcessesToUpdate::Some(&[sys_pid]), true);
    let proc_entry = sys
        .process(sys_pid)
        .ok_or_else(|| format!("PID {pid} tidak ditemukan."))?;
    let name = proc_entry.name().to_string_lossy().into_owned();
    if proc_entry.kill() {
        Ok(format!("Proses {name} (PID {pid}) berhasil dihentikan."))
    } else {
        Err(format!("Gagal menghentikan {name} (PID {pid})."))
    }
}
