use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ServiceCategory {
    Runtime,
    Database,
    Frontend,
    WebServer,
    Custom,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServiceDefinition {
    pub id: String,
    pub name: String,
    pub category: ServiceCategory,
    pub command: String,
    pub args: Vec<String>,
    pub cwd: String,
    pub port: Option<u16>,
    pub auto_sleep_minutes: Option<u32>,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServiceRuntimeStatus {
    pub id: String,
    pub running: bool,
    pub pid: Option<u32>,
    pub memory_mb: f64,
    pub uptime_seconds: u64,
    pub idle_seconds: u64,
    pub last_exit: Option<String>,
    pub log_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogLine {
    pub timestamp: String,
    pub stream: String,
    pub line: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProfileDefinition {
    pub id: String,
    pub name: String,
    pub description: String,
    pub service_ids: Vec<String>,
}
