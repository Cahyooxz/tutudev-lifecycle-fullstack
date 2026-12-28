use serde::{Deserialize, Serialize};
use std::io::{BufRead, BufReader};
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use tutudev_domain::DockerContainerInfo;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DockerEngineStatus {
    pub running: bool,
    pub backend: String,
    pub version: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComposeProjectInfo {
    pub name: String,
    pub path: String,
    pub compose_file: String,
}

#[derive(Debug, Deserialize)]
struct RawDockerPs {
    #[serde(rename = "ID")]
    id: String,
    #[serde(rename = "Names")]
    names: String,
    #[serde(rename = "Image")]
    image: String,
    #[serde(rename = "Status")]
    status: String,
    #[serde(rename = "State")]
    state: String,
    #[serde(rename = "Ports")]
    ports: String,
}

fn new_cmd(bin: &str) -> Command {
    let mut cmd = Command::new(bin);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    cmd
}

pub fn detect_container_runtime() -> Option<&'static str> {
    for bin in ["docker", "podman"] {
        if new_cmd(bin)
            .arg("--version")
            .output()
            .map(|o| o.status.success())
            .unwrap_or(false)
        {
            return Some(bin);
        }
    }
    None
}

fn wsl_docker_cmd(args: &[&str]) -> Result<std::process::Output, String> {
    let mut full_args = vec!["-d", "Ubuntu-20.04", "-u", "root", "--", "docker"];
    full_args.extend_from_slice(args);
    new_cmd("wsl")
        .args(&full_args)
        .output()
        .map_err(|e| format!("Gagal menjalankan WSL2 docker: {e}"))
}

fn parse_docker_ps(stdout: &[u8]) -> Vec<DockerContainerInfo> {
    let mut containers = Vec::new();
    for line in String::from_utf8_lossy(stdout).lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        if let Ok(raw) = serde_json::from_str::<RawDockerPs>(trimmed) {
            containers.push(DockerContainerInfo {
                id: raw.id,
                name: raw.names,
                image: raw.image,
                status: raw.status,
                state: raw.state,
                ports: raw.ports,
            });
        }
    }
    containers
}

pub fn list_containers() -> Result<Vec<DockerContainerInfo>, String> {
    // 1. Try native Windows docker/podman CLI if daemon is active
    if let Some(bin) = detect_container_runtime() {
        if let Ok(out) = new_cmd(bin).args(["ps", "-a", "--format", "{{json .}}"]).output() {
            if out.status.success() {
                return Ok(parse_docker_ps(&out.stdout));
            }
        }
    }

    // 2. Fallback to native Docker Engine inside WSL2 Ubuntu-20.04
    if let Ok(out) = wsl_docker_cmd(&["ps", "-a", "--format", "{{json .}}"]) {
        if out.status.success() {
            return Ok(parse_docker_ps(&out.stdout));
        }
    }

    Err("Docker daemon belum aktif. Klik 'Start Docker Engine' untuk menyalakan engine WSL2 tanpa Docker Desktop.".to_string())
}

pub fn container_action(container_id: &str, action: &str) -> Result<String, String> {
    if !matches!(action, "start" | "stop" | "restart") {
        return Err(format!("Aksi tidak valid: {action}"));
    }

    if let Some(bin) = detect_container_runtime() {
        if let Ok(out) = new_cmd(bin).args([action, container_id]).output() {
            if out.status.success() {
                return Ok(format!("Container {container_id} -> {action} berhasil."));
            }
        }
    }

    let out = wsl_docker_cmd(&[action, container_id])?;
    if out.status.success() {
        Ok(format!("Container {container_id} -> {action} berhasil (WSL2)."))
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

pub fn start_docker_engine_managed(child_slot: &Arc<Mutex<Option<Child>>>) -> Result<String, String> {
    if get_engine_status().running {
        return Ok("WSL2 Docker Engine sudah aktif.".to_string());
    }

    if let Ok(mut guard) = child_slot.lock() {
        if let Some(mut old) = guard.take() {
            let _ = old.kill();
            let _ = old.wait();
        }
        let child = new_cmd("wsl")
            .args([
                "-d",
                "Ubuntu-20.04",
                "-u",
                "root",
                "--",
                "sh",
                "-c",
                "dockerd >/var/log/dockerd.log 2>&1",
            ])
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn();

        if let Ok(c) = child {
            *guard = Some(c);
        }
    }

    for _ in 0..24 {
        std::thread::sleep(std::time::Duration::from_millis(500));
        if let Ok(out) = wsl_docker_cmd(&["info", "--format", "{{.ServerVersion}}"]) {
            let ver = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if out.status.success() && !ver.is_empty() && ver.chars().next().is_some_and(|c| c.is_ascii_digit()) {
                return Ok(format!("WSL2 Docker Engine (v{ver}) aktif tanpa Docker Desktop GUI."));
            }
        }
    }

    let sc = new_cmd("sc").args(["start", "com.docker.service"]).output();
    if let Ok(out) = sc {
        if out.status.success() {
            return Ok("Windows service `com.docker.service` dimulai tanpa membuka Docker Desktop GUI.".to_string());
        }
    }

    Err("Gagal menyalakan Docker Engine di WSL2 (`docker.io`). Cek /var/log/dockerd.log.".to_string())
}

pub fn start_docker_engine() -> Result<String, String> {
    let slot = Arc::new(Mutex::new(None));
    start_docker_engine_managed(&slot)
}

pub fn get_engine_status() -> DockerEngineStatus {
    if let Some(bin) = detect_container_runtime() {
        if let Ok(out) = new_cmd(bin).args(["info", "--format", "{{.ServerVersion}}"]).output() {
            let ver = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if out.status.success() && !ver.is_empty() && ver.chars().next().is_some_and(|c| c.is_ascii_digit()) {
                return DockerEngineStatus {
                    running: true,
                    backend: "Docker Desktop".into(),
                    version: ver,
                };
            }
        }
    }

    if let Ok(out) = wsl_docker_cmd(&["info", "--format", "{{.ServerVersion}}"]) {
        let ver = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if out.status.success() && !ver.is_empty() && ver.chars().next().is_some_and(|c| c.is_ascii_digit()) {
            return DockerEngineStatus {
                running: true,
                backend: "WSL2 Ubuntu-20.04".into(),
                version: ver,
            };
        }
    }

    DockerEngineStatus {
        running: false,
        backend: "Offline".into(),
        version: String::new(),
    }
}

pub fn stop_docker_engine_managed(child_slot: &Arc<Mutex<Option<Child>>>) -> Result<String, String> {
    let _ = new_cmd("wsl")
        .args(["-d", "Ubuntu-20.04", "-u", "root", "--", "sh", "-c", "pkill -f dockerd || true"])
        .output();
    if let Ok(mut guard) = child_slot.lock() {
        if let Some(mut child) = guard.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
    Ok("WSL2 Docker Engine dihentikan.".to_string())
}

pub fn stop_docker_engine() -> Result<String, String> {
    let _ = new_cmd("wsl")
        .args(["-d", "Ubuntu-20.04", "-u", "root", "--", "sh", "-c", "pkill -f dockerd || true"])
        .output();
    Ok("WSL2 Docker Engine dihentikan.".to_string())
}

fn to_wsl_path(win_path: &str) -> String {
    let normalized = win_path.replace('\\', "/");
    if normalized.len() >= 2 && normalized.as_bytes()[1] == b':' {
        let drive = (normalized.as_bytes()[0] as char).to_ascii_lowercase();
        let rest = &normalized[2..];
        format!("/mnt/{drive}{rest}")
    } else {
        normalized
    }
}

pub fn list_compose_projects(root_dir: &str) -> Vec<ComposeProjectInfo> {
    let mut list = Vec::new();
    let Ok(entries) = std::fs::read_dir(Path::new(root_dir)) else {
        return list;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if !p.is_dir() {
            continue;
        }
        for fname in ["docker-compose.yml", "docker-compose.yaml", "compose.yml", "compose.yaml"] {
            let cf = p.join(fname);
            if cf.is_file() {
                list.push(ComposeProjectInfo {
                    name: entry.file_name().to_string_lossy().into_owned(),
                    path: p.to_string_lossy().into_owned(),
                    compose_file: fname.to_string(),
                });
                break;
            }
        }
    }
    list.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    list
}

pub fn compose_action_streaming<F>(
    project_dir: &str,
    action: &str,
    on_line: F,
) -> Result<String, String>
where
    F: Fn(String) + Send + Sync + 'static,
{
    let args: &[&str] = match action {
        "up" => &["compose", "up", "-d"],
        "down" => &["compose", "down"],
        "restart" => &["compose", "restart"],
        _ => return Err(format!("Aksi compose tidak valid: {action}")),
    };

    let wsl_dir = to_wsl_path(project_dir);
    let sub_args = args[1..].join(" ");
    let quoted_cmd = format!("cd '{}' && docker compose {sub_args} 2>&1", wsl_dir);

    let desktop_active = detect_container_runtime()
        .and_then(|b| new_cmd(b).arg("info").output().ok())
        .map(|o| o.status.success())
        .unwrap_or(false);

    if !desktop_active && !get_engine_status().running {
        let _ = start_docker_engine();
    }

    let mut cmd = if desktop_active {
        let bin = detect_container_runtime().unwrap_or("docker");
        let mut c = new_cmd(bin);
        c.args(args).current_dir(project_dir);
        c
    } else {
        let mut c = new_cmd("wsl");
        c.args(["-d", "Ubuntu-20.04", "-u", "root", "--", "sh", "-c", &quoted_cmd]);
        c
    };

    let mut child = cmd
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Gagal menjalankan compose: {e}"))?;

    let cb = std::sync::Arc::new(on_line);
    let cb_out = cb.clone();
    let t_out = child.stdout.take().map(|stdout| {
        std::thread::spawn(move || {
            for line in BufReader::new(stdout).lines().map_while(Result::ok) {
                cb_out(line);
            }
        })
    });

    let cb_err = cb.clone();
    let t_err = child.stderr.take().map(|stderr| {
        std::thread::spawn(move || {
            for line in BufReader::new(stderr).lines().map_while(Result::ok) {
                cb_err(line);
            }
        })
    });

    let status = child
        .wait()
        .map_err(|e| format!("Compose process error: {e}"))?;
    if let Some(t) = t_out {
        let _ = t.join();
    }
    if let Some(t) = t_err {
        let _ = t.join();
    }

    if status.success() {
        Ok(format!("`docker compose {sub_args}` selesai."))
    } else {
        Err(format!("`docker compose {sub_args}` gagal (exit {:?}).", status.code()))
    }
}

pub fn compose_action(project_dir: &str, action: &str) -> Result<String, String> {
    compose_action_streaming(project_dir, action, |_| {})
}

pub fn container_logs(container_id: &str, tail: usize) -> Result<String, String> {
    let tail_str = tail.clamp(10, 500).to_string();
    let args = ["logs", "--tail", &tail_str, "--timestamps", container_id];

    if let Some(bin) = detect_container_runtime() {
        if let Ok(out) = new_cmd(bin).args(args).output() {
            if out.status.success() {
                let mut text = String::from_utf8_lossy(&out.stdout).into_owned();
                let err = String::from_utf8_lossy(&out.stderr);
                if !err.trim().is_empty() {
                    text.push_str(&err);
                }
                return Ok(text);
            }
        }
    }

    let out = wsl_docker_cmd(&args)?;
    if out.status.success() {
        let mut text = String::from_utf8_lossy(&out.stdout).into_owned();
        let err = String::from_utf8_lossy(&out.stderr);
        if !err.trim().is_empty() {
            text.push_str(&err);
        }
        Ok(if text.trim().is_empty() {
            "(Belum ada output log dari container ini)".to_string()
        } else {
            text
        })
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

pub fn compose_logs(project_dir: &str, tail: usize) -> Result<String, String> {
    let tail_str = tail.clamp(10, 500).to_string();
    let wsl_dir = to_wsl_path(project_dir);
    let quoted_cmd = format!(
        "cd '{}' && docker compose logs --tail {tail_str} --no-color 2>&1",
        wsl_dir
    );
    let out = new_cmd("wsl")
        .args(["-d", "Ubuntu-20.04", "-u", "root", "--", "sh", "-c", &quoted_cmd])
        .output()
        .map_err(|e| format!("Gagal membaca compose logs: {e}"))?;

    let text = String::from_utf8_lossy(&out.stdout).into_owned();
    if out.status.success() {
        Ok(if text.trim().is_empty() {
            "(Belum ada log untuk project compose ini)".to_string()
        } else {
            text
        })
    } else {
        Err(if text.trim().is_empty() {
            String::from_utf8_lossy(&out.stderr).trim().to_string()
        } else {
            text
        })
    }
}
