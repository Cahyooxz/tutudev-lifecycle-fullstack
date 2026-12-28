use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IdeFileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size_bytes: u64,
}

const IGNORED_DIRS: &[&str] = &[
    ".git",
    "node_modules",
    "vendor",
    "target",
    "dist",
    ".next",
    ".nuxt",
];

pub fn list_dir_entries(dir_path: &str) -> Result<Vec<IdeFileEntry>, String> {
    let path = Path::new(dir_path);
    if !path.is_dir() {
        return Err(format!("Folder tidak ditemukan: {dir_path}"));
    }
    let mut entries = Vec::new();
    let rd = fs::read_dir(path).map_err(|e| format!("Gagal membaca folder: {e}"))?;
    for entry in rd.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        if IGNORED_DIRS.contains(&name.as_str()) {
            continue;
        }
        let meta = entry.metadata().ok();
        let is_dir = meta.as_ref().map(|m| m.is_dir()).unwrap_or(false);
        let size_bytes = meta.map(|m| m.len()).unwrap_or(0);
        entries.push(IdeFileEntry {
            name,
            path: entry.path().to_string_lossy().into_owned(),
            is_dir,
            size_bytes,
        });
    }
    entries.sort_by(|a, b| b.is_dir.cmp(&a.is_dir).then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase())));
    Ok(entries)
}

pub fn read_text_file(file_path: &str) -> Result<String, String> {
    let path = Path::new(file_path);
    let meta = fs::metadata(path).map_err(|e| format!("File tidak ditemukan: {e}"))?;
    if meta.len() > 2 * 1024 * 1024 {
        return Err("File terlalu besar (> 2 MB) untuk editor ringan.".into());
    }
    fs::read_to_string(path).map_err(|e| format!("Gagal membaca file: {e}"))
}

pub fn write_text_file(file_path: &str, content: &str) -> Result<(), String> {
    fs::write(file_path, content).map_err(|e| format!("Gagal menyimpan file: {e}"))
}

pub fn search_project_files(root_dir: &str, query: &str, limit: usize) -> Vec<IdeFileEntry> {
    let mut results = Vec::new();
    let q = query.trim().to_lowercase();
    let max = limit.clamp(1, 200);
    collect_files(Path::new(root_dir), &q, max, 0, &mut results);
    results
}

fn collect_files(
    dir: &Path,
    query: &str,
    limit: usize,
    depth: usize,
    out: &mut Vec<IdeFileEntry>,
) {
    if depth > 6 || out.len() >= limit {
        return;
    }
    let Ok(rd) = fs::read_dir(dir) else {
        return;
    };
    for entry in rd.flatten() {
        if out.len() >= limit {
            break;
        }
        let name = entry.file_name().to_string_lossy().into_owned();
        if IGNORED_DIRS.contains(&name.as_str()) {
            continue;
        }
        let path = entry.path();
        let is_dir = path.is_dir();
        if is_dir {
            collect_files(&path, query, limit, depth + 1, out);
        } else {
            let path_str = path.to_string_lossy().into_owned();
            if query.is_empty() || path_str.to_lowercase().contains(query) {
                out.push(IdeFileEntry {
                    name,
                    path: path_str,
                    is_dir: false,
                    size_bytes: entry.metadata().map(|m| m.len()).unwrap_or(0),
                });
            }
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IdeSearchMatch {
    pub path: String,
    pub name: String,
    pub line_number: usize,
    pub line_text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IdeCommandOutput {
    pub stdout: String,
    pub stderr: String,
    pub exit_code: i32,
}

pub fn grep_project_files(root_dir: &str, query: &str, limit: usize) -> Vec<IdeSearchMatch> {
    let q = query.trim().to_lowercase();
    if q.is_empty() {
        return Vec::new();
    }
    let mut files = Vec::new();
    collect_files(Path::new(root_dir), "", 400, 0, &mut files);
    let mut matches = Vec::new();
    let max = limit.clamp(1, 150);

    for f in files {
        if matches.len() >= max {
            break;
        }
        if f.size_bytes > 512 * 1024 {
            continue;
        }
        let Ok(content) = fs::read_to_string(&f.path) else {
            continue;
        };
        for (idx, line) in content.lines().enumerate() {
            if line.to_lowercase().contains(&q) {
                matches.push(IdeSearchMatch {
                    path: f.path.clone(),
                    name: f.name.clone(),
                    line_number: idx + 1,
                    line_text: line.trim().chars().take(140).collect(),
                });
                if matches.len() >= max {
                    break;
                }
            }
        }
    }
    matches
}

pub fn run_ide_terminal_command(cwd: &str, command: &str) -> Result<IdeCommandOutput, String> {
    let mut cmd = if cfg!(windows) {
        let mut c = std::process::Command::new("pwsh");
        c.args(["-NoProfile", "-Command", command]);
        c
    } else {
        let mut c = std::process::Command::new("sh");
        c.args(["-c", command]);
        c
    };
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    if !cwd.trim().is_empty() && Path::new(cwd).is_dir() {
        cmd.current_dir(cwd);
    }
    let out = cmd
        .output()
        .map_err(|e| format!("Gagal menjalankan perintah terminal: {e}"))?;

    Ok(IdeCommandOutput {
        stdout: String::from_utf8_lossy(&out.stdout).into_owned(),
        stderr: String::from_utf8_lossy(&out.stderr).into_owned(),
        exit_code: out.status.code().unwrap_or(-1),
    })
}

pub fn run_cli_agent(provider: &str, cwd: &str, prompt: &str) -> Result<String, String> {
    let bin = match provider {
        "gemini-cli" => "gemini",
        "claude-cli" => "claude",
        _ => return Err(format!("CLI provider tidak dikenal: {provider}")),
    };

    let mut cmd = if cfg!(windows) {
        let mut c = std::process::Command::new("cmd");
        c.args(["/C", bin, "-p", prompt]);
        c
    } else {
        let mut c = std::process::Command::new(bin);
        c.args(["-p", prompt]);
        c
    };
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    if !cwd.trim().is_empty() && Path::new(cwd).is_dir() {
        cmd.current_dir(cwd);
    }

    let out = cmd
        .output()
        .map_err(|e| format!("Gagal menjalankan `{bin}` CLI (pastikan sudah login OAuth di terminal): {e}"))?;

    let stdout = String::from_utf8_lossy(&out.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
    if out.status.success() && !stdout.is_empty() {
        Ok(stdout)
    } else if !stdout.is_empty() {
        Ok(stdout)
    } else {
        Err(if stderr.is_empty() {
            format!("`{bin}` tidak mengembalikan output.")
        } else {
            stderr
        })
    }
}
