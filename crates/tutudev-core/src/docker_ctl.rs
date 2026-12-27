use serde::Deserialize;
use std::process::Command;
use tutudev_domain::DockerContainerInfo;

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

pub fn detect_container_runtime() -> Option<&'static str> {
    for bin in ["docker", "podman"] {
        if Command::new(bin)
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

pub fn list_containers() -> Result<Vec<DockerContainerInfo>, String> {
    let bin = detect_container_runtime()
        .ok_or_else(|| "Docker / Podman CLI tidak ditemukan di sistem.".to_string())?;

    let out = Command::new(bin)
        .args(["ps", "-a", "--format", "{{json .}}"])
        .output()
        .map_err(|e| format!("Gagal menjalankan `{bin} ps`: {e}"))?;

    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }

    let mut containers = Vec::new();
    for line in String::from_utf8_lossy(&out.stdout).lines() {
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

    Ok(containers)
}

pub fn container_action(container_id: &str, action: &str) -> Result<String, String> {
    if !matches!(action, "start" | "stop" | "restart") {
        return Err(format!("Aksi tidak valid: {action}"));
    }
    let bin = detect_container_runtime()
        .ok_or_else(|| "Docker / Podman CLI tidak ditemukan.".to_string())?;

    let out = Command::new(bin)
        .args([action, container_id])
        .output()
        .map_err(|e| format!("Gagal {action} container: {e}"))?;

    if out.status.success() {
        Ok(format!("Container {container_id} -> {action} berhasil."))
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}
