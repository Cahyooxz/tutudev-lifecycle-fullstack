use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PhpInstallation {
    pub version: String,
    pub label: String,
    pub path: String,
    pub ini_path: Option<String>,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PhpExtensionToggle {
    pub name: String,
    pub enabled: bool,
    pub description: String,
}
