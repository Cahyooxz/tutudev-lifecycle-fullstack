use std::process::Command;
use tutudev_domain::{VsCodeExtension, VsCodeProfilePreset};

fn is_heavy_lsp(ext_id: &str) -> bool {
    let lower = ext_id.to_ascii_lowercase();
    lower.contains("intelephense")
        || lower.contains("php")
        || lower.contains("rust-analyzer")
        || lower.contains("golang.go")
        || lower.contains("eslint")
        || lower.contains("copilot")
        || lower.contains("java")
}

fn suggest_profiles(ext_id: &str) -> Vec<String> {
    let lower = ext_id.to_ascii_lowercase();
    let mut profiles = Vec::new();
    if lower.contains("php") || lower.contains("laravel") || lower.contains("blade") {
        profiles.push("Tutu-Laravel".into());
    }
    if lower.contains("eslint")
        || lower.contains("prettier")
        || lower.contains("tailwind")
        || lower.contains("react")
        || lower.contains("ts")
    {
        profiles.push("Tutu-Frontend".into());
        profiles.push("Tutu-Laravel".into());
        profiles.push("Tutu-GoReact".into());
    }
    if lower.contains("golang") || lower.contains(".go") {
        profiles.push("Tutu-GoReact".into());
    }
    if lower.contains("rust") || lower.contains("tauri") {
        profiles.push("Tutu-Rust".into());
    }
    if profiles.is_empty() {
        profiles.push("Global".into());
    }
    profiles
}

pub fn list_installed_extensions() -> Vec<VsCodeExtension> {
    let mut cmd = if cfg!(windows) {
        let mut c = Command::new("cmd");
        c.args(["/C", "code", "--list-extensions"]);
        c
    } else {
        let mut c = Command::new("code");
        c.arg("--list-extensions");
        c
    };
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    let output = cmd.output();
    let Ok(out) = output else {
        return Vec::new();
    };
    if !out.status.success() {
        return Vec::new();
    }
    String::from_utf8_lossy(&out.stdout)
        .lines()
        .map(str::trim)
        .filter(|l| !l.is_empty())
        .map(|id| VsCodeExtension {
            id: id.to_string(),
            recommended_profiles: suggest_profiles(id),
            heavy_lsp: is_heavy_lsp(id),
        })
        .collect()
}

pub fn default_profile_presets(installed: &[VsCodeExtension]) -> Vec<VsCodeProfilePreset> {
    let filter_for = |profile_name: &str| -> Vec<String> {
        installed
            .iter()
            .filter(|e| {
                e.recommended_profiles.iter().any(|p| p == profile_name || p == "Global")
            })
            .map(|e| e.id.clone())
            .collect()
    };

    vec![
        VsCodeProfilePreset {
            id: "Tutu-Laravel".into(),
            name: "Tutu-Laravel (PHP + Blade + Tailwind)".into(),
            description: "Mematikan gopls, rust-analyzer, & ekstensi berat non-PHP.".into(),
            extensions: filter_for("Tutu-Laravel"),
            estimated_ram_saved_mb: 650,
        },
        VsCodeProfilePreset {
            id: "Tutu-GoReact".into(),
            name: "Tutu-GoReact (Go + React TS)".into(),
            description: "Hanya menjalankan gopls + TypeScript + ESLint tanpa Intelephense.".into(),
            extensions: filter_for("Tutu-GoReact"),
            estimated_ram_saved_mb: 550,
        },
        VsCodeProfilePreset {
            id: "Tutu-Frontend".into(),
            name: "Tutu-Frontend (React / Vite Lite)".into(),
            description: "Super ringan khusus UI TypeScript tanpa LSP backend.".into(),
            extensions: filter_for("Tutu-Frontend"),
            estimated_ram_saved_mb: 800,
        },
        VsCodeProfilePreset {
            id: "Tutu-Rust".into(),
            name: "Tutu-Rust (Tauri + Cargo)".into(),
            description: "Fokus rust-analyzer & Even Better TOML saja.".into(),
            extensions: filter_for("Tutu-Rust"),
            estimated_ram_saved_mb: 600,
        },
    ]
}

pub fn open_in_vscode_profile(project_path: &str, profile_name: &str) -> Result<String, String> {
    let mut cmd = if cfg!(windows) {
        let mut c = Command::new("cmd");
        c.args(["/C", "code"]);
        c
    } else {
        Command::new("code")
    };
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    if !profile_name.trim().is_empty() {
        cmd.arg("--profile").arg(profile_name);
    }
    cmd.arg(project_path);

    cmd.spawn()
        .map_err(|e| format!("Gagal membuka VS Code (`code` tidak ada di PATH?): {e}"))?;

    Ok(format!(
        "VS Code dibuka dengan profile '{profile_name}' untuk {project_path}"
    ))
}
