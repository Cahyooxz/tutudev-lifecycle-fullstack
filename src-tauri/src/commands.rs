use crate::state::AppState;
use std::path::Path;
use tauri::{Emitter, State};
use tutudev_core::config::{
    generate_mysql_ini_snippet, generate_postgres_conf_snippet, generate_wslconfig, save_config,
    AppConfig,
};
use tutudev_core::db_client::{
    execute_connection_query, export_result_csv, list_databases, list_sqlite_tables, list_tables,
    parse_env_db_connection,
};
use tutudev_core::docker_ctl::{
    compose_action_streaming, compose_logs, container_action, container_logs, get_engine_status,
    list_compose_projects, list_containers, start_docker_engine_managed, stop_docker_engine_managed,
    ComposeProjectInfo, DockerEngineStatus,
};
use tutudev_core::erd_exporter::{
    build_erd_graph, export_erd_mermaid, export_erd_xlsx, parse_laravel_models,
};
use tutudev_core::git_radar::{
    get_git_blame_line, get_git_commit_detail, get_git_diff, git_commit, git_discard_file,
    git_quick_action, git_stage_file, git_unstage_file, inspect_git_status, list_git_changes,
    list_git_commits, GitBlameInfo, GitChangeItem, GitCommitItem,
};
use tutudev_core::http_client::{send_http_request, HttpResponseData};
use tutudev_core::ide_fs::{
    grep_project_files, list_dir_entries, read_text_file, run_cli_agent, run_ide_terminal_command,
    search_project_files, write_text_file, IdeCommandOutput, IdeFileEntry, IdeSearchMatch,
};
use tutudev_core::mcp_bridge::call_mcp_tool;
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

async fn run_blocking<F, T>(f: F) -> Result<T, String>
where
    F: FnOnce() -> T + Send + 'static,
    T: Send + 'static,
{
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| format!("Task join error: {e}"))
}

#[tauri::command]
pub async fn get_system_snapshot(top_n: Option<usize>) -> Result<SystemSnapshot, String> {
    run_blocking(move || capture_snapshot(top_n.unwrap_or(10))).await
}

#[tauri::command]
pub async fn get_config(state: State<'_, AppState>) -> Result<AppConfig, String> {
    let cfg = state.config.clone();
    run_blocking(move || {
        cfg.lock()
            .map(|c| c.clone())
            .map_err(|e| format!("Lock error: {e}"))
    })
    .await?
}

#[tauri::command]
pub async fn save_app_config(
    state: State<'_, AppState>,
    config: AppConfig,
) -> Result<AppConfig, String> {
    let cfg = state.config.clone();
    let path = state.config_path.clone();
    run_blocking(move || {
        save_config(&path, &config)?;
        let mut guard = cfg.lock().map_err(|e| format!("Lock error: {e}"))?;
        *guard = config.clone();
        Ok(config)
    })
    .await?
}

#[tauri::command]
pub async fn scan_projects(
    state: State<'_, AppState>,
    root_dir: Option<String>,
) -> Result<Vec<ProjectItem>, String> {
    let cfg_arc = state.config.clone();
    let path = state.config_path.clone();
    run_blocking(move || {
        let mut cfg = cfg_arc.lock().map_err(|e| format!("Lock error: {e}"))?;
        let root = root_dir.unwrap_or_else(|| cfg.projects_root.clone());
        let found = scan_projects_root(Path::new(&root));
        cfg.projects_root = root;
        cfg.projects = found.clone();
        let _ = save_config(&path, &cfg);
        Ok(found)
    })
    .await?
}

#[tauri::command]
pub async fn run_project_stack(
    state: State<'_, AppState>,
    project_id: String,
) -> Result<ProjectRunPlan, String> {
    let cfg_arc = state.config.clone();
    let svc_arc = state.services.clone();
    run_blocking(move || {
        let cfg = cfg_arc
            .lock()
            .map_err(|e| format!("Lock error: {e}"))?
            .clone();
        let project = cfg
            .projects
            .iter()
            .find(|p| p.id == project_id)
            .ok_or_else(|| format!("Project '{project_id}' tidak ditemukan."))?;
        let mut mgr = svc_arc.lock().map_err(|e| format!("Lock error: {e}"))?;
        Ok(mgr.run_project_stack(&cfg.services, project))
    })
    .await?
}

#[tauri::command]
pub async fn get_service_statuses(
    state: State<'_, AppState>,
) -> Result<Vec<ServiceRuntimeStatus>, String> {
    let cfg_arc = state.config.clone();
    let svc_arc = state.services.clone();
    run_blocking(move || {
        let services = cfg_arc
            .lock()
            .map_err(|e| format!("Lock error: {e}"))?
            .services
            .clone();
        let mut mgr = svc_arc.lock().map_err(|e| format!("Lock error: {e}"))?;
        Ok(mgr.statuses(&services))
    })
    .await?
}

#[tauri::command]
pub async fn start_service(
    state: State<'_, AppState>,
    service_id: String,
) -> Result<ServiceRuntimeStatus, String> {
    let cfg_arc = state.config.clone();
    let svc_arc = state.services.clone();
    run_blocking(move || {
        let def = cfg_arc
            .lock()
            .map_err(|e| format!("Lock error: {e}"))?
            .services
            .iter()
            .find(|s| s.id == service_id)
            .cloned()
            .ok_or_else(|| format!("Service '{service_id}' tidak ditemukan."))?;
        let mut mgr = svc_arc.lock().map_err(|e| format!("Lock error: {e}"))?;
        mgr.start_service(&def, None)
    })
    .await?
}

#[tauri::command]
pub async fn stop_service(
    state: State<'_, AppState>,
    service_id: String,
) -> Result<ServiceRuntimeStatus, String> {
    let svc_arc = state.services.clone();
    run_blocking(move || {
        let mut mgr = svc_arc.lock().map_err(|e| format!("Lock error: {e}"))?;
        mgr.stop_service(&service_id)
    })
    .await?
}

#[tauri::command]
pub async fn stop_all_services(state: State<'_, AppState>) -> Result<usize, String> {
    let svc_arc = state.services.clone();
    run_blocking(move || {
        let mut mgr = svc_arc.lock().map_err(|e| format!("Lock error: {e}"))?;
        Ok(mgr.stop_all())
    })
    .await?
}

#[tauri::command]
pub async fn apply_profile(
    state: State<'_, AppState>,
    profile_id: String,
) -> Result<Vec<String>, String> {
    let cfg_arc = state.config.clone();
    let svc_arc = state.services.clone();
    let path = state.config_path.clone();
    run_blocking(move || {
        let mut cfg = cfg_arc.lock().map_err(|e| format!("Lock error: {e}"))?;
        let profile = cfg
            .profiles
            .iter()
            .find(|p| p.id == profile_id)
            .cloned()
            .ok_or_else(|| format!("Profile '{profile_id}' tidak ditemukan."))?;
        let mut mgr = svc_arc.lock().map_err(|e| format!("Lock error: {e}"))?;
        let (_stopped, errors) = mgr.apply_profile(&cfg.services, &profile);
        cfg.active_profile = Some(profile_id);
        let _ = save_config(&path, &cfg);
        Ok(errors)
    })
    .await?
}

#[tauri::command]
pub async fn get_service_logs(
    state: State<'_, AppState>,
    service_id: String,
) -> Result<Vec<LogLine>, String> {
    let svc_arc = state.services.clone();
    run_blocking(move || {
        let mgr = svc_arc.lock().map_err(|e| format!("Lock error: {e}"))?;
        Ok(mgr.get_logs(&service_id))
    })
    .await?
}

#[tauri::command]
pub async fn clear_service_logs(
    state: State<'_, AppState>,
    service_id: String,
) -> Result<(), String> {
    let svc_arc = state.services.clone();
    run_blocking(move || {
        let mgr = svc_arc.lock().map_err(|e| format!("Lock error: {e}"))?;
        mgr.clear_logs(&service_id);
        Ok(())
    })
    .await?
}

#[tauri::command]
pub async fn list_php_versions(
    state: State<'_, AppState>,
) -> Result<Vec<PhpInstallation>, String> {
    let cfg_arc = state.config.clone();
    run_blocking(move || {
        let cfg = cfg_arc.lock().map_err(|e| format!("Lock error: {e}"))?;
        Ok(scan_php_installations(
            Path::new(&cfg.php_base_dir),
            cfg.active_php_version.as_deref(),
        ))
    })
    .await?
}

#[tauri::command]
pub async fn switch_php_version(
    state: State<'_, AppState>,
    version: String,
) -> Result<Vec<PhpInstallation>, String> {
    let cfg_arc = state.config.clone();
    let path = state.config_path.clone();
    run_blocking(move || {
        let mut cfg = cfg_arc.lock().map_err(|e| format!("Lock error: {e}"))?;
        cfg.active_php_version = Some(version);
        save_config(&path, &cfg)?;
        Ok(scan_php_installations(
            Path::new(&cfg.php_base_dir),
            cfg.active_php_version.as_deref(),
        ))
    })
    .await?
}

#[tauri::command]
pub async fn get_php_extensions(ini_path: String) -> Result<Vec<PhpExtensionToggle>, String> {
    run_blocking(move || read_php_extensions(Path::new(&ini_path))).await
}

#[tauri::command]
pub async fn set_php_extension(
    ini_path: String,
    ext_name: String,
    enable: bool,
) -> Result<Vec<PhpExtensionToggle>, String> {
    run_blocking(move || toggle_php_extension(Path::new(&ini_path), &ext_name, enable)).await?
}

#[tauri::command]
pub async fn get_vscode_sync() -> Result<(Vec<VsCodeExtension>, Vec<VsCodeProfilePreset>), String> {
    run_blocking(|| {
        let exts = list_installed_extensions();
        let presets = default_profile_presets(&exts);
        (exts, presets)
    })
    .await
}

#[tauri::command]
pub async fn open_vscode_with_profile(
    project_path: String,
    profile_name: String,
) -> Result<String, String> {
    run_blocking(move || open_in_vscode_profile(&project_path, &profile_name)).await?
}

#[tauri::command]
pub async fn import_ssh_config_hosts() -> Result<Vec<SshHost>, String> {
    run_blocking(|| {
        let home = std::env::var("HOME")
            .or_else(|_| std::env::var("USERPROFILE"))
            .unwrap_or_else(|_| ".".into());
        parse_ssh_config(&Path::new(&home).join(".ssh").join("config"))
    })
    .await
}

#[tauri::command]
pub async fn execute_ssh(host: SshHost, command: String) -> Result<SshCommandOutput, String> {
    run_blocking(move || run_ssh_command(&host, &command)).await?
}

#[tauri::command]
pub async fn db_list_sqlite_tables(db_path: String) -> Result<Vec<TableSummary>, String> {
    run_blocking(move || list_sqlite_tables(&db_path)).await?
}

#[tauri::command]
pub async fn db_run_query(
    connection: DbConnectionConfig,
    sql: String,
    max_rows: Option<usize>,
) -> Result<QueryResult, String> {
    run_blocking(move || execute_connection_query(&connection, &sql, max_rows.unwrap_or(200)))
        .await?
}

#[tauri::command]
pub async fn db_export_csv(result: QueryResult) -> Result<String, String> {
    run_blocking(move || export_result_csv(&result)).await?
}

#[tauri::command]
pub async fn docker_list_containers() -> Result<Vec<DockerContainerInfo>, String> {
    run_blocking(list_containers).await?
}

#[tauri::command]
pub async fn docker_container_action(
    container_id: String,
    action: String,
) -> Result<String, String> {
    run_blocking(move || container_action(&container_id, &action)).await?
}

#[tauri::command]
pub async fn docker_start_engine(state: State<'_, AppState>) -> Result<String, String> {
    let slot = state.dockerd_child.clone();
    run_blocking(move || start_docker_engine_managed(&slot)).await?
}

#[tauri::command]
pub async fn docker_stop_engine(state: State<'_, AppState>) -> Result<String, String> {
    let slot = state.dockerd_child.clone();
    run_blocking(move || stop_docker_engine_managed(&slot)).await?
}

#[tauri::command]
pub async fn docker_engine_status() -> Result<DockerEngineStatus, String> {
    run_blocking(get_engine_status).await
}

#[tauri::command]
pub async fn docker_list_compose_projects(
    state: State<'_, AppState>,
) -> Result<Vec<ComposeProjectInfo>, String> {
    let cfg_arc = state.config.clone();
    run_blocking(move || {
        let root = cfg_arc
            .lock()
            .map(|c| c.projects_root.clone())
            .unwrap_or_else(|_| "C:\\laragon\\www".into());
        list_compose_projects(&root)
    })
    .await
}

#[tauri::command]
pub async fn docker_compose_action(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    project_dir: String,
    action: String,
) -> Result<String, String> {
    let slot = state.dockerd_child.clone();
    run_blocking(move || {
        if !get_engine_status().running {
            let _ = start_docker_engine_managed(&slot);
        }
        compose_action_streaming(&project_dir, &action, move |line| {
            let _ = app.emit("docker-compose-log", line);
        })
    })
    .await?
}

#[tauri::command]
pub async fn docker_container_logs(
    container_id: String,
    tail: Option<usize>,
) -> Result<String, String> {
    run_blocking(move || container_logs(&container_id, tail.unwrap_or(120))).await?
}

#[tauri::command]
pub async fn docker_compose_logs(
    project_dir: String,
    tail: Option<usize>,
) -> Result<String, String> {
    run_blocking(move || compose_logs(&project_dir, tail.unwrap_or(120))).await?
}

#[tauri::command]
pub async fn ide_grep_files(
    root_dir: String,
    query: String,
) -> Result<Vec<IdeSearchMatch>, String> {
    run_blocking(move || grep_project_files(&root_dir, &query, 100)).await
}

#[tauri::command]
pub async fn ide_run_terminal(cwd: String, command: String) -> Result<IdeCommandOutput, String> {
    run_blocking(move || run_ide_terminal_command(&cwd, &command)).await?
}

#[tauri::command]
pub async fn ide_git_changes(project_dir: String) -> Result<Vec<GitChangeItem>, String> {
    run_blocking(move || list_git_changes(Path::new(&project_dir))).await
}

#[tauri::command]
pub async fn ide_git_diff(project_dir: String, rel_path: String) -> Result<String, String> {
    run_blocking(move || get_git_diff(Path::new(&project_dir), &rel_path)).await?
}

#[tauri::command]
pub async fn ide_git_stage(project_dir: String, rel_path: String) -> Result<(), String> {
    run_blocking(move || git_stage_file(Path::new(&project_dir), &rel_path)).await?
}

#[tauri::command]
pub async fn ide_git_unstage(project_dir: String, rel_path: String) -> Result<(), String> {
    run_blocking(move || git_unstage_file(Path::new(&project_dir), &rel_path)).await?
}

#[tauri::command]
pub async fn ide_git_discard(project_dir: String, rel_path: String) -> Result<(), String> {
    run_blocking(move || git_discard_file(Path::new(&project_dir), &rel_path)).await?
}

#[tauri::command]
pub async fn ide_git_commit(project_dir: String, message: String) -> Result<String, String> {
    run_blocking(move || git_commit(Path::new(&project_dir), &message)).await?
}

#[tauri::command]
pub async fn ide_git_commits(
    project_dir: String,
    limit: Option<usize>,
) -> Result<Vec<GitCommitItem>, String> {
    run_blocking(move || list_git_commits(Path::new(&project_dir), limit.unwrap_or(100))).await
}

#[tauri::command]
pub async fn ide_git_commit_detail(project_dir: String, hash: String) -> Result<String, String> {
    run_blocking(move || get_git_commit_detail(Path::new(&project_dir), &hash)).await?
}

#[tauri::command]
pub async fn ide_run_cli_agent(
    provider: String,
    cwd: String,
    prompt: String,
) -> Result<String, String> {
    run_blocking(move || run_cli_agent(&provider, &cwd, &prompt)).await?
}

#[tauri::command]
pub async fn http_send_request(
    method: String,
    url: String,
    headers: std::collections::HashMap<String, String>,
    body: Option<String>,
) -> Result<HttpResponseData, String> {
    run_blocking(move || send_http_request(&method, &url, &headers, body.as_deref())).await?
}

#[tauri::command]
pub async fn mcp_call_tool(
    server_name: String,
    tool_name: String,
    arguments: serde_json::Value,
) -> Result<serde_json::Value, String> {
    run_blocking(move || call_mcp_tool(&server_name, &tool_name, arguments)).await?
}

#[tauri::command]
pub async fn ide_git_blame_line(
    project_dir: String,
    file_path: String,
    line: usize,
) -> Result<Option<GitBlameInfo>, String> {
    run_blocking(move || get_git_blame_line(Path::new(&project_dir), &file_path, line)).await
}

#[tauri::command]
pub async fn db_list_databases(connection: DbConnectionConfig) -> Result<Vec<String>, String> {
    run_blocking(move || list_databases(&connection)).await?
}

#[tauri::command]
pub async fn db_list_tables(
    connection: DbConnectionConfig,
    database: String,
) -> Result<Vec<String>, String> {
    run_blocking(move || list_tables(&connection, &database)).await?
}

#[tauri::command]
pub async fn db_import_from_env(project_dir: String) -> Result<DbConnectionConfig, String> {
    run_blocking(move || parse_env_db_connection(Path::new(&project_dir))).await?
}

#[tauri::command]
pub async fn ide_list_dir(dir_path: String) -> Result<Vec<IdeFileEntry>, String> {
    run_blocking(move || list_dir_entries(&dir_path)).await?
}

#[tauri::command]
pub async fn ide_read_file(file_path: String) -> Result<String, String> {
    run_blocking(move || read_text_file(&file_path)).await?
}

#[tauri::command]
pub async fn ide_write_file(file_path: String, content: String) -> Result<(), String> {
    run_blocking(move || write_text_file(&file_path, &content)).await?
}

#[tauri::command]
pub async fn ide_search_files(
    state: State<'_, AppState>,
    root_dir: String,
    query: String,
) -> Result<Vec<IdeFileEntry>, String> {
    let cache_arc = state.file_index_cache.clone();
    run_blocking(move || {
        let q = query.trim().to_lowercase();
        let all_files = {
            let mut guard = cache_arc.lock().ok();
            if let Some(ref mut map) = guard {
                if let Some(cached) = map.get(&root_dir) {
                    cached.clone()
                } else {
                    let built = search_project_files(&root_dir, "", 2000);
                    map.insert(root_dir.clone(), built.clone());
                    built
                }
            } else {
                search_project_files(&root_dir, "", 2000)
            }
        };
        all_files
            .into_iter()
            .filter(|f| q.is_empty() || f.path.to_lowercase().contains(&q))
            .take(60)
            .collect()
    })
    .await
}

#[tauri::command]
pub async fn ide_refresh_index(
    state: State<'_, AppState>,
    root_dir: String,
) -> Result<usize, String> {
    let cache_arc = state.file_index_cache.clone();
    run_blocking(move || {
        let built = search_project_files(&root_dir, "", 2000);
        let count = built.len();
        if let Ok(mut map) = cache_arc.lock() {
            map.insert(root_dir, built);
        }
        count
    })
    .await
}

#[tauri::command]
pub async fn reclaim_wsl_memory() -> Result<ReclaimResult, String> {
    run_blocking(shutdown_wsl_memory).await
}

#[tauri::command]
pub async fn get_optimizer_snippets(
    settings: OptimizerSettings,
) -> Result<(String, String, String), String> {
    run_blocking(move || {
        (
            generate_wslconfig(&settings),
            generate_mysql_ini_snippet(&settings),
            generate_postgres_conf_snippet(&settings),
        )
    })
    .await
}

#[tauri::command]
pub async fn scan_erd_and_models(
    sqlite_path: Option<String>,
    laravel_project_dir: Option<String>,
) -> Result<ErdGraph, String> {
    run_blocking(move || {
        let tables = match sqlite_path {
            Some(p) if !p.trim().is_empty() => list_sqlite_tables(&p)?,
            _ => Vec::new(),
        };
        let rels = match laravel_project_dir {
            Some(dir) if !dir.trim().is_empty() => parse_laravel_models(Path::new(&dir)),
            _ => Vec::new(),
        };
        Ok(build_erd_graph(tables, rels))
    })
    .await?
}

#[tauri::command]
pub async fn export_erd_to_xlsx(graph: ErdGraph, output_path: String) -> Result<String, String> {
    run_blocking(move || export_erd_xlsx(&graph, Path::new(&output_path))).await?
}

#[tauri::command]
pub async fn export_erd_to_mermaid(graph: ErdGraph) -> Result<String, String> {
    run_blocking(move || export_erd_mermaid(&graph)).await
}

#[tauri::command]
pub async fn get_git_status(project_dir: String) -> Result<GitRepoStatus, String> {
    run_blocking(move || inspect_git_status(Path::new(&project_dir))).await
}

#[tauri::command]
pub async fn run_git_action(project_dir: String, action: String) -> Result<String, String> {
    run_blocking(move || git_quick_action(Path::new(&project_dir), &action)).await?
}

#[tauri::command]
pub async fn kill_process_pid(pid: u32) -> Result<String, String> {
    run_blocking(move || kill_process_by_pid(pid)).await?
}
