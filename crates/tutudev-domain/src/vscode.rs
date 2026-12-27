use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VsCodeExtension {
    pub id: String,
    pub recommended_profiles: Vec<String>,
    pub heavy_lsp: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VsCodeProfilePreset {
    pub id: String,
    pub name: String,
    pub description: String,
    pub extensions: Vec<String>,
    pub estimated_ram_saved_mb: u32,
}
