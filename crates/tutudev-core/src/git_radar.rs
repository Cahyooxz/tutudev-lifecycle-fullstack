use serde::{Deserialize, Serialize};
use std::path::Path;
use std::process::Command;
use tutudev_domain::GitRepoStatus;

fn git_cmd(project_dir: &Path) -> Command {
    let mut cmd = Command::new("git");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    cmd.current_dir(project_dir);
    cmd
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitChangeItem {
    pub path: String,
    pub status: String,
    pub staged: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitCommitItem {
    pub hash: String,
    pub author: String,
    pub time_ago: String,
    pub refs: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitBlameInfo {
    pub author: String,
    pub time_ago: String,
    pub summary: String,
    pub hash: String,
}

pub fn inspect_git_status(project_dir: &Path) -> GitRepoStatus {
    if !project_dir.join(".git").exists() {
        return GitRepoStatus {
            has_git: false,
            branch: "-".into(),
            dirty_count: 0,
            ahead: 0,
            behind: 0,
            summary: "Bukan repo Git".into(),
        };
    }

    let mut cmd = Command::new("git");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    let out = cmd
        .args(["status", "--porcelain=v1", "-b"])
        .current_dir(project_dir)
        .output();

    let Ok(output) = out else {
        return GitRepoStatus {
            has_git: true,
            branch: "unknown".into(),
            dirty_count: 0,
            ahead: 0,
            behind: 0,
            summary: "Git tidak tersedia".into(),
        };
    };

    let text = String::from_utf8_lossy(&output.stdout);
    let mut lines = text.lines();
    let header = lines.next().unwrap_or("## main");
    let branch_part = header.trim_start_matches("## ").split("...").next().unwrap_or("main");
    let branch = branch_part.split(' ').next().unwrap_or("main").to_string();

    let dirty_count = lines.filter(|l| !l.trim().is_empty()).count();
    let summary = if dirty_count == 0 {
        format!("{branch} · clean")
    } else {
        format!("{branch} · {dirty_count} uncommitted")
    };

    GitRepoStatus {
        has_git: true,
        branch,
        dirty_count,
        ahead: 0,
        behind: 0,
        summary,
    }
}

pub fn git_quick_action(project_dir: &Path, action: &str) -> Result<String, String> {
    let args: &[&str] = match action {
        "pull" => &["pull", "--ff-only"],
        "stash" => &["stash", "push", "-m", "tutudev-quick-stash"],
        "fetch" => &["fetch", "--all"],
        _ => return Err(format!("Aksi git tidak didukung: {action}")),
    };

    let out = Command::new("git")
        .args(args)
        .current_dir(project_dir)
        .output()
        .map_err(|e| format!("Gagal menjalankan git {action}: {e}"))?;

    if out.status.success() {
        let msg = String::from_utf8_lossy(&out.stdout).trim().to_string();
        Ok(if msg.is_empty() {
            format!("git {action} berhasil.")
        } else {
            msg
        })
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

pub fn list_git_changes(project_dir: &Path) -> Vec<GitChangeItem> {
    if !project_dir.join(".git").exists() {
        return Vec::new();
    }
    let Ok(out) = git_cmd(project_dir)
        .args(["status", "--porcelain=v1"])
        .output()
    else {
        return Vec::new();
    };
    let mut items = Vec::new();
    for line in String::from_utf8_lossy(&out.stdout).lines() {
        if line.len() < 4 {
            continue;
        }
        let xy = &line[0..2];
        let path = line[3..].trim().trim_matches('"').to_string();
        let bytes = xy.as_bytes();
        let x = bytes[0] as char;
        let y = bytes[1] as char;
        let staged = x != ' ' && x != '?';
        let status = if xy == "??" {
            "U".to_string()
        } else if y != ' ' {
            y.to_string()
        } else {
            x.to_string()
        };
        items.push(GitChangeItem {
            path,
            status,
            staged,
        });
    }
    items
}

pub fn get_git_diff(project_dir: &Path, rel_path: &str) -> Result<String, String> {
    let out = git_cmd(project_dir)
        .args(["diff", "--", rel_path])
        .output()
        .map_err(|e| format!("Gagal git diff: {e}"))?;
    let mut text = String::from_utf8_lossy(&out.stdout).into_owned();
    if text.trim().is_empty() {
        let staged = git_cmd(project_dir)
            .args(["diff", "--cached", "--", rel_path])
            .output()
            .map_err(|e| format!("Gagal git diff --cached: {e}"))?;
        text = String::from_utf8_lossy(&staged.stdout).into_owned();
    }
    if text.trim().is_empty() {
        let full = project_dir.join(rel_path);
        if let Ok(content) = std::fs::read_to_string(full) {
            return Ok(format!("--- /dev/null\n+++ b/{rel_path}\n{content}"));
        }
    }
    Ok(text)
}

pub fn git_stage_file(project_dir: &Path, rel_path: &str) -> Result<(), String> {
    let out = git_cmd(project_dir)
        .args(["add", "--", rel_path])
        .output()
        .map_err(|e| format!("Gagal git add: {e}"))?;
    if out.status.success() {
        Ok(())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

pub fn git_unstage_file(project_dir: &Path, rel_path: &str) -> Result<(), String> {
    let out = git_cmd(project_dir)
        .args(["reset", "HEAD", "--", rel_path])
        .output()
        .map_err(|e| format!("Gagal git reset: {e}"))?;
    if out.status.success() {
        Ok(())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

pub fn git_discard_file(project_dir: &Path, rel_path: &str) -> Result<(), String> {
    let out = git_cmd(project_dir)
        .args(["checkout", "--", rel_path])
        .output()
        .map_err(|e| format!("Gagal discard: {e}"))?;
    if out.status.success() {
        Ok(())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

pub fn git_commit(project_dir: &Path, message: &str) -> Result<String, String> {
    let msg = message.trim();
    if msg.is_empty() {
        return Err("Commit message tidak boleh kosong.".into());
    }
    let out = git_cmd(project_dir)
        .args(["commit", "-m", msg])
        .output()
        .map_err(|e| format!("Gagal git commit: {e}"))?;
    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

pub fn list_git_commits(project_dir: &Path, limit: usize) -> Vec<GitCommitItem> {
    if !project_dir.join(".git").exists() {
        return Vec::new();
    }
    let n = limit.clamp(1, 200).to_string();
    let Ok(out) = git_cmd(project_dir)
        .args(["log", "--all", "-n", &n, "--pretty=format:%h|%an|%cr|%D|%s"])
        .output()
    else {
        return Vec::new();
    };
    String::from_utf8_lossy(&out.stdout)
        .lines()
        .filter_map(|line| {
            let parts: Vec<&str> = line.splitn(5, '|').collect();
            if parts.len() == 5 {
                Some(GitCommitItem {
                    hash: parts[0].to_string(),
                    author: parts[1].to_string(),
                    time_ago: parts[2].to_string(),
                    refs: parts[3].to_string(),
                    message: parts[4].to_string(),
                })
            } else {
                None
            }
        })
        .collect()
}

pub fn get_git_commit_detail(project_dir: &Path, hash: &str) -> Result<String, String> {
    let out = git_cmd(project_dir)
        .args(["show", "--stat", "--patch", hash])
        .output()
        .map_err(|e| format!("Gagal git show: {e}"))?;
    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).into_owned())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

pub fn get_git_blame_line(project_dir: &Path, file_path: &str, line: usize) -> Option<GitBlameInfo> {
    if !project_dir.join(".git").exists() || line == 0 {
        return None;
    }
    let range = format!("{line},{line}");
    let out = git_cmd(project_dir)
        .args(["blame", "-L", &range, "--porcelain", file_path])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    let mut lines = text.lines();
    let hash = lines
        .next()
        .and_then(|l| l.split_whitespace().next())
        .unwrap_or("")
        .chars()
        .take(7)
        .collect::<String>();
    let mut author = String::new();
    let mut summary = String::new();
    let mut ts: i64 = 0;
    for l in lines {
        if let Some(v) = l.strip_prefix("author ") {
            author = v.to_string();
        } else if let Some(v) = l.strip_prefix("summary ") {
            summary = v.to_string();
        } else if let Some(v) = l.strip_prefix("author-time ") {
            ts = v.parse().unwrap_or(0);
        }
    }
    if author.is_empty() || hash == "0000000" {
        return Some(GitBlameInfo {
            author: "You".into(),
            time_ago: "Uncommitted".into(),
            summary: "Uncommitted changes".into(),
            hash: "0000000".into(),
        });
    }
    let now = chrono::Utc::now().timestamp();
    let diff = (now - ts).max(0);
    let time_ago = if diff < 3600 {
        format!("{}m ago", diff / 60)
    } else if diff < 86400 {
        format!("{}h ago", diff / 3600)
    } else {
        format!("{}d ago", diff / 86400)
    };
    Some(GitBlameInfo {
        author,
        time_ago,
        summary,
        hash,
    })
}
