use std::path::Path;
use std::process::Command;
use tutudev_domain::GitRepoStatus;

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

    let out = Command::new("git")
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
