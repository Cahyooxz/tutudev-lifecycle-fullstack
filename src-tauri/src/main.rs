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
