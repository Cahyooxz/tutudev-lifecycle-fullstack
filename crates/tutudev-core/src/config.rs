use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use tutudev_domain::{
    DbConnectionConfig, DbDriver, OptimizerSettings, ProfileDefinition, ProjectItem,
    ServiceCategory, ServiceDefinition, SshHost, SshSnippet,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppConfig {
    pub theme: String,
    pub projects_root: String,
    pub php_base_dir: String,
    pub active_php_version: Option<String>,
    pub services: Vec<ServiceDefinition>,
    pub profiles: Vec<ProfileDefinition>,
    pub active_profile: Option<String>,
    pub projects: Vec<ProjectItem>,
    pub ssh_hosts: Vec<SshHost>,
    pub ssh_snippets: Vec<SshSnippet>,
    pub db_connections: Vec<DbConnectionConfig>,
    pub optimizer: OptimizerSettings,
}

impl Default for AppConfig {
    fn default() -> Self {
        let services = vec![
            ServiceDefinition {
                id: "laravel-api".into(),
                name: "Laravel Artisan Serve".into(),
                category: ServiceCategory::Runtime,
                command: "php".into(),
                args: vec!["artisan".into(), "serve".into(), "--port=8000".into()],
                cwd: ".".into(),
                port: Some(8000),
                auto_sleep_minutes: Some(25),
                notes: "Backend PHP/Laravel dev server".into(),
            },
            ServiceDefinition {
                id: "vite-frontend".into(),
                name: "Vite / React TS Dev".into(),
                category: ServiceCategory::Frontend,
                command: "npm".into(),
                args: vec!["run".into(), "dev".into()],
                cwd: ".".into(),
                port: Some(5173),
                auto_sleep_minutes: Some(20),
                notes: "Frontend React + TypeScript HMR".into(),
            },
            ServiceDefinition {
                id: "go-backend".into(),
                name: "Go API Server".into(),
                category: ServiceCategory::Runtime,
                command: "go".into(),
                args: vec!["run".into(), ".".into()],
                cwd: ".".into(),
                port: Some(8080),
                auto_sleep_minutes: Some(25),
                notes: "Backend Go REST API".into(),
            },
            ServiceDefinition {
                id: "postgres-local".into(),
                name: "PostgreSQL (Local / Laragon)".into(),
                category: ServiceCategory::Database,
                command: "pg_ctl".into(),
                args: vec!["start".into(), "-D".into(), "data".into()],
                cwd: "C:\\laragon\\bin\\postgresql".into(),
                port: Some(5432),
                auto_sleep_minutes: Some(45),
                notes: "Database utama PostgreSQL".into(),
            },
            ServiceDefinition {
                id: "mysql-laragon".into(),
                name: "MySQL / MariaDB (Laragon)".into(),
                category: ServiceCategory::Database,
                command: "mysqld".into(),
                args: vec!["--defaults-file=my.ini".into()],
                cwd: "C:\\laragon\\bin\\mysql".into(),
                port: Some(3306),
                auto_sleep_minutes: Some(45),
                notes: "Database MySQL dengan buffer pool hemat RAM".into(),
            },
            ServiceDefinition {
                id: "redis-local".into(),
                name: "Redis Cache".into(),
                category: ServiceCategory::Database,
                command: "redis-server".into(),
                args: vec!["--maxmemory".into(), "64mb".into()],
                cwd: ".".into(),
                port: Some(6379),
                auto_sleep_minutes: Some(45),
                notes: "Dibatasi 64 MB agar tidak bengkak".into(),
            },
        ];

        let profiles = vec![
            ProfileDefinition {
                id: "minimal".into(),
                name: "Minimal (Tutu Tidur)".into(),
                description: "Matikan semua runtime & database yang sedang tidak dipakai.".into(),
                service_ids: vec![],
            },
            ProfileDefinition {
                id: "laravel-pg".into(),
                name: "Laravel + Postgres".into(),
                description: "Artisan Serve + PostgreSQL + Vite frontend.".into(),
                service_ids: vec![
                    "laravel-api".into(),
                    "postgres-local".into(),
                    "vite-frontend".into(),
                ],
            },
            ProfileDefinition {
                id: "laravel-mysql".into(),
                name: "Laravel + MySQL".into(),
                description: "Artisan Serve + MySQL Laragon + Vite frontend.".into(),
                service_ids: vec![
                    "laravel-api".into(),
                    "mysql-laragon".into(),
                    "vite-frontend".into(),
                ],
            },
            ProfileDefinition {
                id: "go-react".into(),
                name: "Go + React TS".into(),
                description: "Go API ringan + Vite dev server tanpa beban Laragon.".into(),
                service_ids: vec!["go-backend".into(), "vite-frontend".into()],
            },
        ];

        let ssh_hosts = vec![
            SshHost {
                id: "prod-api".into(),
                label: "prod-api".into(),
                group: "Production".into(),
                host: "10.0.1.42".into(),
                port: 22,
                username: "deploy".into(),
                key_path: Some("~/.ssh/id_ed25519".into()),
                tags: vec!["laravel".into(), "nginx".into()],
                notes: "API Production Server".into(),
            },
            SshHost {
                id: "staging-db".into(),
                label: "staging-db".into(),
                group: "Staging".into(),
                host: "10.0.2.18".into(),
                port: 22,
                username: "ubuntu".into(),
                key_path: Some("~/.ssh/staging.pem".into()),
                tags: vec!["postgres".into(), "docker".into()],
                notes: "Staging PostgreSQL & Docker host".into(),
            },
        ];

        let ssh_snippets = vec![
            SshSnippet {
                id: "snip-nginx".into(),
                name: "restart-nginx".into(),
                command: "sudo systemctl restart nginx && sudo systemctl status nginx --no-pager".into(),
                category: "Web".into(),
            },
            SshSnippet {
                id: "snip-laravel-log".into(),
                name: "tail-logs".into(),
                command: "tail -n 40 storage/logs/laravel.log".into(),
                category: "Laravel".into(),
            },
            SshSnippet {
                id: "snip-docker".into(),
                name: "docker-ps".into(),
                command: "docker ps --format 'table {{.Names}}\\t{{.Status}}\\t{{.Ports}}'".into(),
                category: "Docker".into(),
            },
            SshSnippet {
                id: "snip-disk".into(),
                name: "disk-ram".into(),
                command: "free -h && df -h /".into(),
                category: "System".into(),
            },
        ];

        let db_connections = vec![
            DbConnectionConfig {
                id: "local-pg".into(),
                name: "Local PostgreSQL".into(),
                driver: DbDriver::Postgres,
                host: "127.0.0.1".into(),
                port: 5432,
                database: "app_dev".into(),
                username: "postgres".into(),
                password: None,
                file_path: None,
            },
            DbConnectionConfig {
                id: "local-mysql".into(),
                name: "Laragon MySQL".into(),
                driver: DbDriver::Mysql,
                host: "127.0.0.1".into(),
                port: 3306,
                database: "laravel".into(),
                username: "root".into(),
                password: None,
                file_path: None,
            },
        ];

        Self {
            theme: "oren-pixel".into(),
            projects_root: if cfg!(target_os = "windows") {
                "C:\\laragon\\www".into()
            } else {
                "/home/antigravity".into()
            },
            php_base_dir: if cfg!(target_os = "windows") {
                "C:\\laragon\\bin\\php".into()
            } else {
                "/usr/bin".into()
            },
            active_php_version: Some("8.3".into()),
            services,
            profiles,
            active_profile: Some("minimal".into()),
            projects: vec![],
            ssh_hosts,
            ssh_snippets,
            db_connections,
            optimizer: OptimizerSettings {
                wsl_memory_gb: 2,
                wsl_processors: 2,
                wsl_swap_gb: 1,
                mysql_buffer_pool_mb: 64,
                postgres_shared_buffers_mb: 128,
                auto_sleep_enabled: true,
                total_system_ram_gb: 16,
            },
        }
    }
}

pub fn default_config_path() -> PathBuf {
    dirs::config_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("tutudev")
        .join("config.json")
}

pub fn load_config(path: &Path) -> AppConfig {
    if let Ok(raw) = fs::read_to_string(path) {
        if let Ok(cfg) = serde_json::from_str::<AppConfig>(&raw) {
            return cfg;
        }
    }
    AppConfig::default()
}

pub fn save_config(path: &Path, config: &AppConfig) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Gagal membuat folder config: {e}"))?;
    }
    let json = serde_json::to_string_pretty(config)
        .map_err(|e| format!("Gagal serialize config: {e}"))?;
    fs::write(path, json).map_err(|e| format!("Gagal menyimpan config: {e}"))
}

pub fn generate_wslconfig(settings: &OptimizerSettings) -> String {
    let mem = settings.wsl_memory_gb.max(1);
    let cpus = settings.wsl_processors.max(1);
    let swap = settings.wsl_swap_gb.max(1);
    format!(
        "[wsl2]\n\
         memory={mem}GB\n\
         processors={cpus}\n\
         swap={swap}GB\n\
         localhostForwarding=true\n\
         \n\
         [experimental]\n\
         autoMemoryReclaim=gradual\n\
         sparseVhd=true\n"
    )
}

pub fn generate_mysql_ini_snippet(settings: &OptimizerSettings) -> String {
    let pool = settings.mysql_buffer_pool_mb.max(32);
    format!(
        "[mysqld]\n\
         innodb_buffer_pool_size = {pool}M\n\
         innodb_log_buffer_size = 8M\n\
         performance_schema = OFF\n\
         max_connections = 30\n\
         table_open_cache = 256\n\
         key_buffer_size = 16M\n"
    )
}

pub fn generate_postgres_conf_snippet(settings: &OptimizerSettings) -> String {
    let shared = settings.postgres_shared_buffers_mb.max(64);
    format!(
        "# Tambahkan ke postgresql.conf untuk lingkungan lokal hemat RAM\n\
         shared_buffers = {shared}MB\n\
         work_mem = 4MB\n\
         maintenance_work_mem = 32MB\n\
         max_connections = 25\n"
    )
}
