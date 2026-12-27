use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum StackKind {
    Laravel,
    ReactTs,
    NextJs,
    GoApi,
    RustApp,
    NodeApi,
    StaticWeb,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectItem {
    pub id: String,
    pub name: String,
    pub path: String,
    pub stacks: Vec<StackKind>,
    pub php_hint: Option<String>,
    pub required_services: Vec<String>,
    pub vscode_profile: String,
    pub local_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectRunPlan {
    pub project_id: String,
    pub started_services: Vec<String>,
    pub stopped_idle_services: Vec<String>,
    pub errors: Vec<String>,
    pub active_php: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitRepoStatus {
    pub has_git: bool,
    pub branch: String,
    pub dirty_count: usize,
    pub ahead: u32,
    pub behind: u32,
    pub summary: String,
}
