use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessMemoryInfo {
    pub pid: u32,
    pub name: String,
    pub memory_mb: f64,
    pub cpu_percent: f32,
    pub category: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemSnapshot {
    pub os_name: String,
    pub host_name: String,
    pub total_ram_mb: f64,
    pub used_ram_mb: f64,
    pub available_ram_mb: f64,
    pub ram_usage_percent: f32,
    pub total_swap_mb: f64,
    pub used_swap_mb: f64,
    pub cpu_usage_percent: f32,
    pub wsl_available: bool,
    pub top_processes: Vec<ProcessMemoryInfo>,
    pub heavy_dev_ram_mb: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReclaimResult {
    pub success: bool,
    pub action: String,
    pub message: String,
    pub freed_hint: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OptimizerSettings {
    pub wsl_memory_gb: u32,
    pub wsl_processors: u32,
    pub wsl_swap_gb: u32,
    pub mysql_buffer_pool_mb: u32,
    pub postgres_shared_buffers_mb: u32,
    pub auto_sleep_enabled: bool,
    pub total_system_ram_gb: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DockerContainerInfo {
    pub id: String,
    pub name: String,
    pub image: String,
    pub status: String,
    pub state: String,
    pub ports: String,
}
