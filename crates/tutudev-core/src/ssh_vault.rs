use std::fs;
use std::path::Path;
use std::process::Command;
use std::time::Instant;
use tutudev_domain::{SshCommandOutput, SshHost};

pub fn parse_ssh_config(path: &Path) -> Vec<SshHost> {
    let Ok(raw) = fs::read_to_string(path) else {
        return Vec::new();
    };

    let mut hosts = Vec::new();
    let mut current: Option<SshHost> = None;

    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        let mut parts = trimmed.split_whitespace();
        let Some(key) = parts.next() else {
            continue;
        };
        let value = parts.collect::<Vec<_>>().join(" ");
        if value.is_empty() {
            continue;
        }

        match key.to_ascii_lowercase().as_str() {
            "host" => {
                if let Some(prev) = current.take() {
                    if prev.host != "*" {
                        hosts.push(prev);
                    }
                }
                let alias = value.split_whitespace().next().unwrap_or("server");
                if alias != "*" {
                    current = Some(SshHost {
                        id: alias.to_ascii_lowercase(),
                        label: alias.to_string(),
                        group: "SSH Config".into(),
                        host: alias.to_string(),
                        port: 22,
                        username: "root".into(),
                        key_path: None,
                        tags: vec!["imported".into()],
                        notes: "Imported from ~/.ssh/config".into(),
                    });
                }
            }
            "hostname" => {
                if let Some(h) = current.as_mut() {
                    h.host = value;
                }
            }
            "user" => {
                if let Some(h) = current.as_mut() {
                    h.username = value;
                }
            }
            "port" => {
                if let Some(h) = current.as_mut() {
                    if let Ok(p) = value.parse::<u16>() {
                        h.port = p;
                    }
                }
            }
            "identityfile" => {
                if let Some(h) = current.as_mut() {
                    h.key_path = Some(value);
                }
            }
            _ => {}
        }
    }

    if let Some(last) = current {
        hosts.push(last);
    }

    hosts
}

pub fn run_ssh_command(host: &SshHost, remote_cmd: &str) -> Result<SshCommandOutput, String> {
    let started = Instant::now();
    let mut cmd = Command::new("ssh");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    cmd.arg("-o")
        .arg("BatchMode=yes")
        .arg("-o")
        .arg("ConnectTimeout=8")
        .arg("-p")
        .arg(host.port.to_string());

    if let Some(key) = &host.key_path {
        if !key.trim().is_empty() {
            cmd.arg("-i").arg(key);
        }
    }

    let target = format!("{}@{}", host.username, host.host);
    cmd.arg(target).arg(remote_cmd);

    let out = cmd
        .output()
        .map_err(|e| format!("Gagal menjalankan `ssh`: {e}"))?;

    Ok(SshCommandOutput {
        host_id: host.id.clone(),
        command: remote_cmd.to_string(),
        stdout: String::from_utf8_lossy(&out.stdout).into_owned(),
        stderr: String::from_utf8_lossy(&out.stderr).into_owned(),
        exit_code: out.status.code().unwrap_or(-1),
        elapsed_ms: started.elapsed().as_millis(),
    })
}
