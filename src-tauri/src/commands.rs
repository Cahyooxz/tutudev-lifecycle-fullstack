use crate::state::AppState;
use std::path::Path;
use tauri::State;
use tutudev_core::config::{
    generate_mysql_ini_snippet, generate_postgres_conf_snippet, generate_wslconfig, save_config,
    AppConfig,
};
use tutudev_core::db_client::{execute_connection_query, export_result_csv, list_sqlite_tables};
use tutudev_core::docker_ctl::{container_action, list_containers};
use tutudev_core::erd_exporter::{
    build_erd_graph, export_erd_mermaid, export_erd_xlsx, parse_laravel_models,
};
use tutudev_core::git_radar::{git_quick_action, inspect_git_status};
use tutudev_core::monitor::{capture_snapshot, kill_process_by_pid, shutdown_wsl_memory};
use tutudev_core::php_switcher::{
    read_php_extensions, scan_php_installations, toggle_php_extension,
};
use tutudev_core::scanner::scan_projects_root;
use tutudev_core::ssh_vault::{parse_ssh_config, run_ssh_command};
use tutudev_core::vscode_sync::{
    default_profile_presets, list_installed_extensions, open_in_vscode_profile,
};
use tutudev_domain::{
    DbConnectionConfig, DockerContainerInfo, ErdGraph, GitRepoStatus, LogLine, OptimizerSettings,
    PhpExtensionToggle, PhpInstallation, ProjectItem, ProjectRunPlan, QueryResult, ReclaimResult,
    ServiceRuntimeStatus, SshCommandOutput, SshHost, SystemSnapshot, TableSummary,
    VsCodeExtension, VsCodeProfilePreset,
};

#[tauri::command]
pub fn get_system_snapshot(top_n: Option<usize>) -> SystemSnapshot {
    capture_snapshot(top_n.unwrap_or(10))
}

#[tauri::command]
pub fn get_config(state: State<'_, AppState>) -> Result<AppConfig, String> {
    state
        .config
        .lock()
        .map(|c| c.clone())
        .map_err(|e| format!("Lock error: {e}"))
}

#[tauri::command]
pub fn save_app_config(state: State<'_, AppState>, config: AppConfig) -> Result<AppConfig, String> {
    save_config(&state.config_path, &config)?;
    let mut guard = state.config.lock().map_err(|e| format!("Lock error: {e}"))?;
    *guard = config.clone();
    Ok(config)
}

#[tauri::command]
pub fn scan_projects(state: State<'_, AppState>, root_dir: Option<String>) -> Result<Vec<ProjectItem>, String> {
    let mut cfg = state.config.lock().map_err(|e| format!("Lock error: {e}"))?;
    let root = root_dir.unwrap_or_else(|| cfg.projects_root.clone());
    let found = scan_projects_root(Path::new(&root));
    cfg.projects_root = root;
    cfg.projects = found.clone();
    let _ = save_config(&state.config_path, &cfg);
    Ok(found)
}

#[tauri::command]
pub fn run_project_stack(state: State<'_, AppState>, project_id: String) -> Result<ProjectRunPlan, String> {
    let cfg = state.config.lock().map_err(|e| format!("Lock error: {e}"))?.clone();
    let project = cfg
        .projects
        .iter()
        .find(|p| p.id == project_id)
        .ok_or_else(|| format!("Project '{project_id}' tidak ditemukan."))?;
    let mut mgr = state.services.lock().map_err(|e| format!("Lock error: {e}"))?;
    Ok(mgr.run_project_stack(&cfg.services, project))
}

#[tauri::command]
pub fn get_service_statuses(state: State<'_, AppState>) -> Result<Vec<ServiceRuntimeStatus>, String> {
    let cfg = state.config.lock().map_err(|e| format!("Lock error: {e}"))?;
    let mut mgr = state.services.lock().map_err(|e| format!("Lock error: {e}"))?;
    Ok(mgr.statuses(&cfg.services))
}

#[tauri::command]
pub fn start_service(state: State<'_, AppState>, service_id: String) -> Result<ServiceRuntimeStatus, String> {
    let cfg = state.config.lock().map_err(|e| format!("Lock error: {e}"))?;
    let def = cfg
        .services
        .iter()
        .find(|s| s.id == service_id)
        .ok_or_else(|| format!("Service '{service_id}' tidak ditemukan."))?;
    let mut mgr = state.services.lock().map_err(|e| format!("Lock error: {e}"))?;
    mgr.start_service(def, None)
}

#[tauri::command]
pub fn stop_service(state: State<'_, AppState>, service_id: String) -> Result<ServiceRuntimeStatus, String> {
    let mut mgr = state.services.lock().map_err(|e| format!("Lock error: {e}"))?;
    mgr.stop_service(&service_id)
}

#[tauri::command]
pub fn stop_all_services(state: State<'_, AppState>) -> Result<usize, String> {
    let mut mgr = state.services.lock().map_err(|e| format!("Lock error: {e}"))?;
    Ok(mgr.stop_all())
}

#[tauri::command]
pub fn apply_profile(state: State<'_, AppState>, profile_id: String) -> Result<Vec<String>, String> {
    let mut cfg = state.config.lock().map_err(|e| format!("Lock error: {e}"))?;
    let profile = cfg
        .profiles
        .iter()
        .find(|p| p.id == profile_id)
        .cloned()
        .ok_or_else(|| format!("Profile '{profile_id}' tidak ditemukan."))?;
    let mut mgr = state.services.lock().map_err(|e| format!("Lock error: {e}"))?;
    let (_stopped, errors) = mgr.apply_profile(&cfg.services, &profile);
    cfg.active_profile = Some(profile_id);
    let _ = save_config(&state.config_path, &cfg);
    Ok(errors)
}

#[tauri::command]
pub fn get_service_logs(state: State<'_, AppState>, service_id: String) -> Result<Vec<LogLine>, String> {
    let mgr = state.services.lock().map_err(|e| format!("Lock error: {e}"))?;
    Ok(mgr.get_logs(&service_id))
}

#[tauri::command]
pub fn clear_service_logs(state: State<'_, AppState>, service_id: String) -> Result<(), String> {
    let mgr = state.services.lock().map_err(|e| format!("Lock error: {e}"))?;
    mgr.clear_logs(&service_id);
    Ok(())
}

#[tauri::command]
pub fn list_php_versions(state: State<'_, AppState>) -> Result<Vec<PhpInstallation>, String> {
    let cfg = state.config.lock().map_err(|e| format!("Lock error: {e}"))?;
    Ok(scan_php_installations(
        Path::new(&cfg.php_base_dir),
        cfg.active_php_version.as_deref(),
    ))
}

#[tauri::command]
pub fn switch_php_version(state: State<'_, AppState>, version: String) -> Result<Vec<PhpInstallation>, String> {
    let mut cfg = state.config.lock().map_err(|e| format!("Lock error: {e}"))?;
    cfg.active_php_version = Some(version);
    save_config(&state.config_path, &cfg)?;
    Ok(scan_php_installations(
        Path::new(&cfg.php_base_dir),
        cfg.active_php_version.as_deref(),
    ))
}

#[tauri::command]
pub fn get_php_extensions(ini_path: String) -> Vec<PhpExtensionToggle> {
    read_php_extensions(Path::new(&ini_path))
}

#[tauri::command]
pub fn set_php_extension(
    ini_path: String,
    ext_name: String,
    enable: bool,
) -> Result<Vec<PhpExtensionToggle>, String> {
    toggle_php_extension(Path::new(&ini_path), &ext_name, enable)
}

#[tauri::command]
pub fn get_vscode_sync() -> (Vec<VsCodeExtension>, Vec<VsCodeProfilePreset>) {
    let exts = list_installed_extensions();
    let presets = default_profile_presets(&exts);
    (exts, presets)
}

#[tauri::command]
pub fn open_vscode_with_profile(project_path: String, profile_name: String) -> Result<String, String> {
    open_in_vscode_profile(&project_path, &profile_name)
}

#[tauri::command]
pub fn import_ssh_config_hosts() -> Vec<SshHost> {
    let home = std::env::var("HOME")
        .or_else(|_| std::env::var("USERPROFILE"))
        .unwrap_or_else(|_| ".".into());
    parse_ssh_config(&Path::new(&home).join(".ssh").join("config"))
}

#[tauri::command]
pub fn execute_ssh(host: SshHost, command: String) -> Result<SshCommandOutput, String> {
    run_ssh_command(&host, &command)
}

#[tauri::command]
pub fn db_list_sqlite_tables(db_path: String) -> Result<Vec<TableSummary>, String> {
    list_sqlite_tables(&db_path)
}

#[tauri::command]
pub fn db_run_query(
    connection: DbConnectionConfig,
    sql: String,
    max_rows: Option<usize>,
) -> Result<QueryResult, String> {
    execute_connection_query(&connection, &sql, max_rows.unwrap_or(200))
}

#[tauri::command]
pub fn db_export_csv(result: QueryResult) -> Result<String, String> {
    export_result_csv(&result)
}

#[tauri::command]
pub fn docker_list_containers() -> Result<Vec<DockerContainerInfo>, String> {
    list_containers()
}

#[tauri::command]
pub fn docker_container_action(container_id: String, action: String) -> Result<String, String> {
    container_action(&container_id, &action)
}

#[tauri::command]
pub fn reclaim_wsl_memory() -> ReclaimResult {
    shutdown_wsl_memory()
}

#[tauri::command]
pub fn get_optimizer_snippets(settings: OptimizerSettings) -> (String, String, String) {
    (
        generate_wslconfig(&settings),
        generate_mysql_ini_snippet(&settings),
        generate_postgres_conf_snippet(&settings),
    )
}

#[tauri::command]
pub fn scan_erd_and_models(
    sqlite_path: Option<String>,
    laravel_project_dir: Option<String>,
) -> Result<ErdGraph, String> {
    let tables = match sqlite_path {
        Some(p) if !p.trim().is_empty() => list_sqlite_tables(&p)?,
        _ => Vec::new(),
    };
    let rels = match laravel_project_dir {
        Some(dir) if !dir.trim().is_empty() => parse_laravel_models(Path::new(&dir)),
        _ => Vec::new(),
    };
    Ok(build_erd_graph(tables, rels))
}

#[tauri::command]
pub fn export_erd_to_xlsx(graph: ErdGraph, output_path: String) -> Result<String, String> {
    export_erd_xlsx(&graph, Path::new(&output_path))
}

#[tauri::command]
pub fn export_erd_to_mermaid(graph: ErdGraph) -> String {
    export_erd_mermaid(&graph)
}

#[tauri::command]
pub fn get_git_status(project_dir: String) -> GitRepoStatus {
    inspect_git_status(Path::new(&project_dir))
}

#[tauri::command]
pub fn run_git_action(project_dir: String, action: String) -> Result<String, String> {
    git_quick_action(Path::new(&project_dir), &action)
}

#[tauri::command]
pub fn kill_process_pid(pid: u32) -> Result<String, String> {
    kill_process_by_pid(pid)
}
