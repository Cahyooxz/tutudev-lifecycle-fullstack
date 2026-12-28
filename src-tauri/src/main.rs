#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod commands;
mod state;

use state::AppState;

fn main() {
    tauri::Builder::default()
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            commands::get_system_snapshot,
            commands::get_config,
            commands::save_app_config,
            commands::scan_projects,
            commands::run_project_stack,
            commands::get_service_statuses,
            commands::start_service,
            commands::stop_service,
            commands::stop_all_services,
            commands::apply_profile,
            commands::get_service_logs,
            commands::clear_service_logs,
            commands::list_php_versions,
            commands::switch_php_version,
            commands::get_php_extensions,
            commands::set_php_extension,
            commands::get_vscode_sync,
            commands::open_vscode_with_profile,
            commands::import_ssh_config_hosts,
            commands::execute_ssh,
            commands::db_list_sqlite_tables,
            commands::db_run_query,
            commands::db_export_csv,
            commands::docker_list_containers,
            commands::docker_container_action,
            commands::docker_start_engine,
            commands::docker_stop_engine,
            commands::docker_engine_status,
            commands::docker_list_compose_projects,
            commands::docker_compose_action,
            commands::docker_container_logs,
            commands::docker_compose_logs,
            commands::db_list_databases,
            commands::db_list_tables,
            commands::db_import_from_env,
            commands::ide_list_dir,
            commands::ide_read_file,
            commands::ide_write_file,
            commands::ide_search_files,
            commands::ide_refresh_index,
            commands::ide_grep_files,
            commands::ide_run_terminal,
            commands::ide_git_changes,
            commands::ide_git_diff,
            commands::ide_git_stage,
            commands::ide_git_unstage,
            commands::ide_git_discard,
            commands::ide_git_commit,
            commands::ide_git_commits,
            commands::ide_git_commit_detail,
            commands::ide_run_cli_agent,
            commands::http_send_request,
            commands::mcp_call_tool,
            commands::ide_git_blame_line,
            commands::reclaim_wsl_memory,
            commands::get_optimizer_snippets,
            commands::scan_erd_and_models,
            commands::export_erd_to_xlsx,
            commands::export_erd_to_mermaid,
            commands::get_git_status,
            commands::run_git_action,
            commands::kill_process_pid,
        ])
        .run(tauri::generate_context!())
        .expect("error while running TutuDev");
}
