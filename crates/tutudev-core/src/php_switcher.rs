use std::fs;
use std::path::Path;
use tutudev_domain::{PhpExtensionToggle, PhpInstallation};

const COMMON_EXTENSIONS: &[(&str, &str)] = &[
    ("pdo_pgsql", "Driver PostgreSQL untuk Laravel / PDO"),
    ("pdo_mysql", "Driver MySQL / MariaDB untuk Laravel / PDO"),
    ("mysqli", "Extension MySQLi klasik"),
    ("redis", "PHP Redis client extension"),
    ("gd", "Image processing (GD)"),
    ("mbstring", "Multibyte string (wajib Laravel)"),
    ("curl", "HTTP client cURL"),
    ("openssl", "Enkripsi & HTTPS"),
    ("opcache", "Bytecode cache (performa PHP)"),
    ("xdebug", "Debugger (matikan kalau mau hemat RAM)"),
];

pub fn scan_php_installations(base_dir: &Path, active_version: Option<&str>) -> Vec<PhpInstallation> {
    let mut list = Vec::new();
    if let Ok(entries) = fs::read_dir(base_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let dir_name = path
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_default();
            if !dir_name.to_ascii_lowercase().starts_with("php") {
                continue;
            }

            let exe_exists = path.join("php.exe").exists() || path.join("php").exists();
            if !exe_exists && !dir_name.contains('.') {
                continue;
            }

            let version = dir_name
                .trim_start_matches("php-")
                .trim_start_matches("php")
                .trim_start_matches('-')
                .to_string();

            let ini = path.join("php.ini");
            let ini_path = if ini.exists() {
                Some(ini.to_string_lossy().into_owned())
            } else {
                None
            };

            let is_active = active_version
                .map(|v| version.starts_with(v) || dir_name.contains(v))
                .unwrap_or(false);

            list.push(PhpInstallation {
                version: if version.is_empty() {
                    dir_name.clone()
                } else {
                    version.clone()
                },
                label: format!("PHP {}", if version.is_empty() { &dir_name } else { &version }),
                path: path.to_string_lossy().into_owned(),
                ini_path,
                active: is_active,
            });
        }
    }

    list.sort_by(|a, b| b.version.cmp(&a.version));
    list
}

pub fn read_php_extensions(ini_path: &Path) -> Vec<PhpExtensionToggle> {
    let content = fs::read_to_string(ini_path).unwrap_or_default();
    let lines: Vec<&str> = content.lines().collect();

    COMMON_EXTENSIONS
        .iter()
        .map(|(ext, desc)| {
            let enabled = lines.iter().any(|line| {
                let t = line.trim();
                !t.starts_with(';')
                    && (t == format!("extension={ext}")
                        || t == format!("extension=php_{ext}.dll")
                        || t == format!("zend_extension={ext}"))
            });
            PhpExtensionToggle {
                name: (*ext).to_string(),
                enabled,
                description: (*desc).to_string(),
            }
        })
        .collect()
}

pub fn toggle_php_extension(
    ini_path: &Path,
    ext_name: &str,
    enable: bool,
) -> Result<Vec<PhpExtensionToggle>, String> {
    let raw = fs::read_to_string(ini_path)
        .map_err(|e| format!("Gagal membaca php.ini ({}): {e}", ini_path.display()))?;

    let mut found = false;
    let mut out_lines: Vec<String> = Vec::new();

    for line in raw.lines() {
        let trimmed = line.trim();
        let uncommented = trimmed.trim_start_matches(';').trim();
        let matches_ext = uncommented == format!("extension={ext_name}")
            || uncommented == format!("extension=php_{ext_name}.dll")
            || uncommented == format!("zend_extension={ext_name}");

        if matches_ext {
            found = true;
            if enable {
                out_lines.push(uncommented.to_string());
            } else {
                out_lines.push(format!(";{uncommented}"));
            }
        } else {
            out_lines.push(line.to_string());
        }
    }

    if !found && enable {
        let directive = if ext_name == "opcache" || ext_name == "xdebug" {
            format!("zend_extension={ext_name}")
        } else {
            format!("extension={ext_name}")
        };
        out_lines.push(directive);
    }

    let mut final_text = out_lines.join("\n");
    if raw.ends_with('\n') {
        final_text.push('\n');
    }

    fs::write(ini_path, final_text)
        .map_err(|e| format!("Gagal menulis php.ini: {e}"))?;

    Ok(read_php_extensions(ini_path))
}
