use std::fs;
use std::path::Path;
use tutudev_domain::{ProjectItem, StackKind};

pub fn inspect_project_dir(dir: &Path) -> Option<ProjectItem> {
    if !dir.is_dir() {
        return None;
    }

    let name = dir
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| "project".into());

    let mut stacks = Vec::new();
    let mut required_services = Vec::new();
    let mut php_hint = None;
    let mut local_url = None;

    let composer_path = dir.join("composer.json");
    if composer_path.exists() {
        stacks.push(StackKind::Laravel);
        required_services.push("laravel-api".into());
        local_url = Some("http://localhost:8000".into());

        if let Ok(raw) = fs::read_to_string(&composer_path) {
            if raw.contains("8.3") {
                php_hint = Some("8.3".into());
            } else if raw.contains("8.2") {
                php_hint = Some("8.2".into());
            } else if raw.contains("8.1") {
                php_hint = Some("8.1".into());
            }
        }

        let env_path = dir.join(".env");
        if let Ok(env_raw) = fs::read_to_string(&env_path) {
            if env_raw.contains("DB_CONNECTION=pgsql") {
                required_services.push("postgres-local".into());
            } else if env_raw.contains("DB_CONNECTION=mysql") {
                required_services.push("mysql-laragon".into());
            }
            if env_raw.contains("REDIS_HOST") && !env_raw.contains("#REDIS_HOST") {
                required_services.push("redis-local".into());
            }
        }
    }

    let pkg_path = dir.join("package.json");
    if pkg_path.exists() {
        if let Ok(raw) = fs::read_to_string(&pkg_path) {
            if raw.contains("\"next\"") {
                stacks.push(StackKind::NextJs);
                required_services.push("vite-frontend".into());
                if local_url.is_none() {
                    local_url = Some("http://localhost:3000".into());
                }
            } else if raw.contains("\"react\"") || raw.contains("\"vite\"") {
                stacks.push(StackKind::ReactTs);
                required_services.push("vite-frontend".into());
                if local_url.is_none() {
                    local_url = Some("http://localhost:5173".into());
                }
            } else {
                stacks.push(StackKind::NodeApi);
                required_services.push("vite-frontend".into());
            }
        }
    }

    if dir.join("go.mod").exists() {
        stacks.push(StackKind::GoApi);
        required_services.push("go-backend".into());
        if local_url.is_none() {
            local_url = Some("http://localhost:8080".into());
        }
    }

    if dir.join("Cargo.toml").exists() {
        stacks.push(StackKind::RustApp);
    }

    if stacks.is_empty() {
        return None;
    }

    required_services.sort();
    required_services.dedup();

    let vscode_profile = if stacks.contains(&StackKind::Laravel) {
        "Tutu-Laravel".into()
    } else if stacks.contains(&StackKind::GoApi) {
        "Tutu-GoReact".into()
    } else if stacks.contains(&StackKind::RustApp) {
        "Tutu-Rust".into()
    } else {
        "Tutu-Frontend".into()
    };

    Some(ProjectItem {
        id: name.to_ascii_lowercase().replace(' ', "-"),
        name,
        path: dir.to_string_lossy().into_owned(),
        stacks,
        php_hint,
        required_services,
        vscode_profile,
        local_url,
    })
}

pub fn scan_projects_root(root: &Path) -> Vec<ProjectItem> {
    let mut results = Vec::new();
    if let Some(self_proj) = inspect_project_dir(root) {
        results.push(self_proj);
    }
    if let Ok(entries) = fs::read_dir(root) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                let name = path
                    .file_name()
                    .map(|n| n.to_string_lossy().into_owned())
                    .unwrap_or_default();
                if name.starts_with('.') || name == "node_modules" || name == "vendor" {
                    continue;
                }
                if let Some(proj) = inspect_project_dir(&path) {
                    results.push(proj);
                }
            }
        }
    }
    results.sort_by(|a, b| a.name.cmp(&b.name));
    results
}
