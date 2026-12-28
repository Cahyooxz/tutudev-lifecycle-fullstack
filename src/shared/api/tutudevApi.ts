export type ThemeId = "oren-pixel" | "calico-cream" | "matcha-cat" | "midnight-cyber";

export interface ProcessMemoryInfo {
  pid: number;
  name: string;
  memory_mb: number;
  cpu_percent: number;
  category: string;
}

export interface SystemSnapshot {
  os_name: string;
  host_name: string;
  total_ram_mb: number;
  used_ram_mb: number;
  available_ram_mb: number;
  ram_usage_percent: number;
  total_swap_mb: number;
  used_swap_mb: number;
  cpu_usage_percent: number;
  wsl_available: boolean;
  top_processes: ProcessMemoryInfo[];
  heavy_dev_ram_mb: number;
}

export interface ServiceDefinition {
  id: string;
  name: string;
  category: string;
  command: string;
  args: string[];
  cwd: string;
  port?: number;
  auto_sleep_minutes?: number;
  notes: string;
}

export interface ServiceRuntimeStatus {
  id: string;
  running: boolean;
  pid?: number;
  memory_mb: number;
  uptime_seconds: number;
  idle_seconds: number;
  last_exit?: string;
  log_count: number;
}

export interface LogLine {
  timestamp: string;
  stream: string;
  line: string;
}

export interface ProfileDefinition {
  id: string;
  name: string;
  description: string;
  service_ids: string[];
}

export interface ProjectItem {
  id: string;
  name: string;
  path: string;
  stacks: string[];
  php_hint?: string;
  required_services: string[];
  vscode_profile: string;
  local_url?: string;
}

export interface PhpInstallation {
  version: string;
  label: string;
  path: string;
  ini_path?: string;
  active: boolean;
}

export interface PhpExtensionToggle {
  name: string;
  enabled: boolean;
  description: string;
}

export interface SshHost {
  id: string;
  label: string;
  group: string;
  host: string;
  port: number;
  username: string;
  key_path?: string;
  tags: string[];
  notes: string;
}

export interface SshSnippet {
  id: string;
  name: string;
  command: string;
  category: string;
}

export interface DbConnectionConfig {
  id: string;
  name: string;
  driver: "sqlite" | "postgres" | "mysql";
  host: string;
  port: number;
  database: string;
  username: string;
  password?: string;
  file_path?: string;
}

export interface SshCommandOutput {
  host_id: string;
  command: string;
  stdout: string;
  stderr: string;
  exit_code: number;
  elapsed_ms: number;
}

export interface IdeFileEntry {
  name: string;
  path: string;
  is_dir: boolean;
  size_bytes: number;
}

export interface DockerEngineStatus {
  running: boolean;
  backend: string;
  version: string;
}

export interface ComposeProjectInfo {
  name: string;
  path: string;
  compose_file: string;
}

export interface IdeSearchMatch {
  path: string;
  name: string;
  line_number: number;
  line_text: string;
}

export interface IdeCommandOutput {
  stdout: string;
  stderr: string;
  exit_code: number;
}

export interface GitChangeItem {
  path: string;
  status: string;
  staged: boolean;
}

export interface GitCommitItem {
  hash: string;
  author: string;
  time_ago: string;
  refs: string;
  message: string;
}

export interface HttpResponseData {
  status: number;
  headers: string;
  body: string;
  elapsed_ms: number;
  size_bytes: number;
}

export interface GitBlameInfo {
  author: string;
  time_ago: string;
  summary: string;
  hash: string;
}

export interface QueryResult {
  columns: string[];
  rows: string[][];
  affected_rows: number;
  truncated: boolean;
  elapsed_ms: number;
}

export interface ColumnInfo {
  cid: number;
  name: string;
  col_type: string;
  notnull: boolean;
  default_value?: string;
  pk: boolean;
}

export interface TableSummary {
  name: string;
  row_count: number;
  columns: ColumnInfo[];
}

export interface ErdRelation {
  from_table: string;
  from_column: string;
  to_table: string;
  to_column: string;
  cardinality: string;
  source: "database_fk" | "eloquent_model" | "migration";
  method_name?: string;
}

export interface ErdGraph {
  tables: TableSummary[];
  relations: ErdRelation[];
}

export interface GitRepoStatus {
  has_git: boolean;
  branch: string;
  dirty_count: number;
  ahead: number;
  behind: number;
  summary: string;
}

export interface DockerContainerInfo {
  id: string;
  name: string;
  image: string;
  status: string;
  state: string;
  ports: string;
}

export interface VsCodeExtension {
  id: string;
  recommended_profiles: string[];
  heavy_lsp: boolean;
}

export interface VsCodeProfilePreset {
  id: string;
  name: string;
  description: string;
  extensions: string[];
  estimated_ram_saved_mb: number;
}

export interface OptimizerSettings {
  wsl_memory_gb: number;
  wsl_processors: number;
  wsl_swap_gb: number;
  mysql_buffer_pool_mb: number;
  postgres_shared_buffers_mb: number;
  auto_sleep_enabled: boolean;
  total_system_ram_gb: number;
}

export interface AppConfig {
  theme: ThemeId;
  projects_root: string;
  php_base_dir: string;
  active_php_version?: string;
  services: ServiceDefinition[];
  profiles: ProfileDefinition[];
  active_profile?: string;
  projects: ProjectItem[];
  ssh_hosts: SshHost[];
  ssh_snippets: SshSnippet[];
  db_connections: DbConnectionConfig[];
  optimizer: OptimizerSettings;
}

export const isTauriRuntime = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

async function callTauri<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

// Browser preview fallback data so UI is 100% interactive outside WebView2 too
export const DEMO_SNAPSHOT: SystemSnapshot = {
  os_name: "Windows 11 Pro (Preview Mode)",
  host_name: "TUTU-WORKSTATION",
  total_ram_mb: 16384,
  used_ram_mb: 6880,
  available_ram_mb: 9504,
  ram_usage_percent: 42.0,
  total_swap_mb: 4096,
  used_swap_mb: 512,
  cpu_usage_percent: 14.2,
  wsl_available: true,
  heavy_dev_ram_mb: 3920,
  top_processes: [
    { pid: 18422, name: "vmmemWSL (Docker)", memory_mb: 2410, cpu_percent: 4.2, category: "Container / WSL" },
    { pid: 19280, name: "Code.exe (VS Code)", memory_mb: 1680, cpu_percent: 2.1, category: "Editor / LSP" },
    { pid: 12044, name: "postgres.exe", memory_mb: 540, cpu_percent: 0.8, category: "Database" },
    { pid: 11893, name: "mysqld.exe", memory_mb: 390, cpu_percent: 1.1, category: "Database" },
    { pid: 9402, name: "node.exe (Vite)", memory_mb: 215, cpu_percent: 0.6, category: "Runtime / Web" },
  ],
};

export const DEMO_CONFIG: AppConfig = {
  theme: "oren-pixel",
  projects_root: "C:\\laragon\\www",
  php_base_dir: "C:\\laragon\\bin\\php",
  active_php_version: "8.3.14",
  active_profile: "laravel-pg",
  services: [
    { id: "laravel-api", name: "Laravel Artisan Serve", category: "runtime", command: "php", args: ["artisan", "serve"], cwd: ".", port: 8000, auto_sleep_minutes: 25, notes: "Backend PHP/Laravel" },
    { id: "vite-frontend", name: "Vite / React TS Dev", category: "frontend", command: "npm", args: ["run", "dev"], cwd: ".", port: 5173, auto_sleep_minutes: 20, notes: "Frontend React + TS" },
    { id: "go-backend", name: "Go API Server", category: "runtime", command: "go", args: ["run", "."], cwd: ".", port: 8080, auto_sleep_minutes: 25, notes: "Go REST API" },
    { id: "postgres-local", name: "PostgreSQL (Local)", category: "database", command: "pg_ctl", args: ["start"], cwd: "C:\\laragon\\bin\\postgresql", port: 5432, auto_sleep_minutes: 45, notes: "Primary DB" },
    { id: "mysql-laragon", name: "MySQL (Laragon)", category: "database", command: "mysqld", args: ["--defaults-file=my.ini"], cwd: "C:\\laragon\\bin\\mysql", port: 3306, auto_sleep_minutes: 45, notes: "Buffer pool 64MB" },
    { id: "redis-local", name: "Redis Cache", category: "database", command: "redis-server", args: ["--maxmemory", "64mb"], cwd: ".", port: 6379, auto_sleep_minutes: 45, notes: "Max 64MB" },
  ],
  profiles: [
    { id: "minimal", name: "Minimal (Tutu Tidur)", description: "Matikan semua runtime & DB.", service_ids: [] },
    { id: "laravel-pg", name: "Laravel + Postgres", description: "Artisan + PostgreSQL + Vite.", service_ids: ["laravel-api", "postgres-local", "vite-frontend"] },
    { id: "laravel-mysql", name: "Laravel + MySQL", description: "Artisan + MySQL + Vite.", service_ids: ["laravel-api", "mysql-laragon", "vite-frontend"] },
    { id: "go-react", name: "Go + React TS", description: "Go API + Vite tanpa Laragon.", service_ids: ["go-backend", "vite-frontend"] },
  ],
  projects: [
    { id: "ecommerce-laravel", name: "ecommerce-laravel", path: "C:\\laragon\\www\\ecommerce-laravel", stacks: ["laravel", "react_ts"], php_hint: "8.3", required_services: ["laravel-api", "postgres-local", "vite-frontend"], vscode_profile: "Tutu-Laravel", local_url: "http://localhost:8000" },
    { id: "dashboard-go", name: "dashboard-go", path: "D:\\Projects\\dashboard-go", stacks: ["go_api", "react_ts"], required_services: ["go-backend", "vite-frontend"], vscode_profile: "Tutu-GoReact", local_url: "http://localhost:8080" },
    { id: "kasir-mysql", name: "kasir-mysql", path: "C:\\laragon\\www\\kasir-mysql", stacks: ["laravel"], php_hint: "8.1", required_services: ["laravel-api", "mysql-laragon"], vscode_profile: "Tutu-Laravel", local_url: "http://localhost:8000" },
  ],
  ssh_hosts: [
    { id: "prod-api", label: "prod-api", group: "Production", host: "10.0.1.42", port: 22, username: "deploy", key_path: "~/.ssh/id_ed25519", tags: ["laravel", "nginx"], notes: "Main API" },
    { id: "staging-db", label: "staging-db", group: "Staging", host: "10.0.2.18", port: 22, username: "ubuntu", key_path: "~/.ssh/staging.pem", tags: ["postgres", "docker"], notes: "Staging DB" },
    { id: "vps-sg", label: "vps-sg", group: "Cloud", host: "128.199.10.5", port: 22, username: "root", key_path: "~/.ssh/id_ed25519", tags: ["go", "redis"], notes: "Singapore Node" },
  ],
  ssh_snippets: [
    { id: "s1", name: "restart-nginx", command: "sudo systemctl restart nginx", category: "Web" },
    { id: "s2", name: "tail-logs", command: "tail -n 40 storage/logs/laravel.log", category: "Laravel" },
    { id: "s3", name: "docker-ps", command: "docker ps --format 'table {{.Names}}\\t{{.Status}}'", category: "Docker" },
    { id: "s4", name: "free-ram", command: "free -h && df -h /", category: "System" },
  ],
  db_connections: [
    { id: "local-pg", name: "Local PostgreSQL", driver: "postgres", host: "127.0.0.1", port: 5432, database: "ecommerce_dev", username: "postgres" },
    { id: "local-mysql", name: "Laragon MySQL", driver: "mysql", host: "127.0.0.1", port: 3306, database: "kasir_db", username: "root" },
    { id: "local-sqlite", name: "Tutu Local SQLite", driver: "sqlite", host: "", port: 0, database: "database.sqlite", username: "", file_path: "./database/database.sqlite" },
  ],
  optimizer: {
    wsl_memory_gb: 2,
    wsl_processors: 2,
    wsl_swap_gb: 1,
    mysql_buffer_pool_mb: 64,
    postgres_shared_buffers_mb: 128,
    auto_sleep_enabled: true,
    total_system_ram_gb: 16,
  },
};

export const tutudevApi = {
  getSnapshot: async (): Promise<SystemSnapshot> =>
    isTauriRuntime() ? callTauri("get_system_snapshot", { topN: 8 }) : DEMO_SNAPSHOT,
  getConfig: async (): Promise<AppConfig> =>
    isTauriRuntime() ? callTauri("get_config") : DEMO_CONFIG,
  saveConfig: async (config: AppConfig): Promise<AppConfig> =>
    isTauriRuntime() ? callTauri("save_app_config", { config }) : config,
  getServiceStatuses: async (): Promise<ServiceRuntimeStatus[]> =>
    isTauriRuntime() ? callTauri("get_service_statuses") : [],
  startService: async (serviceId: string): Promise<ServiceRuntimeStatus> =>
    isTauriRuntime()
      ? callTauri("start_service", { serviceId })
      : { id: serviceId, running: true, pid: 4042, memory_mb: 48.2, uptime_seconds: 1, idle_seconds: 0, log_count: 1 },
  stopService: async (serviceId: string): Promise<ServiceRuntimeStatus> =>
    isTauriRuntime()
      ? callTauri("stop_service", { serviceId })
      : { id: serviceId, running: false, memory_mb: 0, uptime_seconds: 0, idle_seconds: 0, log_count: 0 },
  applyProfile: async (profileId: string): Promise<string[]> =>
    isTauriRuntime() ? callTauri("apply_profile", { profileId }) : [],
  scanProjects: async (rootDir: string): Promise<ProjectItem[]> =>
    isTauriRuntime() ? callTauri("scan_projects", { rootDir }) : DEMO_CONFIG.projects,
  runProjectStack: async (projectId: string) =>
    isTauriRuntime() ? callTauri("run_project_stack", { projectId }) : { project_id: projectId, started_services: [], stopped_idle_services: [], errors: [] },
  openVscode: async (projectPath: string, profileName: string): Promise<string> =>
    isTauriRuntime()
      ? callTauri("open_vscode_with_profile", { projectPath, profileName })
      : `code --profile "${profileName}" "${projectPath}"`,
  listPhpVersions: async (): Promise<PhpInstallation[]> =>
    isTauriRuntime()
      ? callTauri("list_php_versions")
      : [
          { version: "8.3.14", label: "PHP 8.3.14", path: "C:\\laragon\\bin\\php\\php-8.3.14", ini_path: "C:\\laragon\\bin\\php\\php-8.3.14\\php.ini", active: true },
          { version: "8.2.24", label: "PHP 8.2.24", path: "C:\\laragon\\bin\\php\\php-8.2.24", ini_path: "C:\\laragon\\bin\\php\\php-8.2.24\\php.ini", active: false },
          { version: "8.1.30", label: "PHP 8.1.30", path: "C:\\laragon\\bin\\php\\php-8.1.30", ini_path: "C:\\laragon\\bin\\php\\php-8.1.30\\php.ini", active: false },
        ],
  switchPhpVersion: async (version: string): Promise<PhpInstallation[]> =>
    isTauriRuntime() ? callTauri("switch_php_version", { version }) : [],
  listContainers: async (): Promise<DockerContainerInfo[]> =>
    isTauriRuntime()
      ? callTauri("docker_list_containers")
      : [
          { id: "c1a9f2", name: "tutu-postgres-16", image: "postgres:16-alpine", status: "Up 2 hours", state: "running", ports: "5432->5432" },
          { id: "b8d102", name: "tutu-redis-7", image: "redis:7-alpine", status: "Exited (0) 3h ago", state: "exited", ports: "6379" },
        ],
  dockerAction: async (containerId: string, action: "start" | "stop" | "restart"): Promise<string> =>
    isTauriRuntime()
      ? callTauri("docker_container_action", { containerId, action })
      : `Preview: docker ${action} ${containerId}`,
  dockerStartEngine: async (): Promise<string> =>
    isTauriRuntime()
      ? callTauri("docker_start_engine")
      : "Preview: Docker Engine dimulai.",
  dockerStopEngine: async (): Promise<string> =>
    isTauriRuntime()
      ? callTauri("docker_stop_engine")
      : "Preview: Docker Engine dihentikan.",
  dockerEngineStatus: async (): Promise<DockerEngineStatus> =>
    isTauriRuntime()
      ? callTauri("docker_engine_status")
      : { running: false, backend: "Offline", version: "" },
  dbListDatabases: async (connection: DbConnectionConfig): Promise<string[]> =>
    isTauriRuntime()
      ? callTauri("db_list_databases", { connection })
      : [connection.database],
  dbListTables: async (connection: DbConnectionConfig, database: string): Promise<string[]> =>
    isTauriRuntime()
      ? callTauri("db_list_tables", { connection, database })
      : ["users", "projects"],
  dbImportFromEnv: async (projectDir: string): Promise<DbConnectionConfig> =>
    isTauriRuntime()
      ? callTauri("db_import_from_env", { projectDir })
      : { id: "env-demo", name: "Demo (.env)", driver: "mysql", host: "127.0.0.1", port: 3306, database: "laravel", username: "root" },
  ideRefreshIndex: async (rootDir: string): Promise<number> =>
    isTauriRuntime() ? callTauri("ide_refresh_index", { rootDir }) : 0,
  dbRunQuery: async (
    connection: DbConnectionConfig,
    sql: string,
    maxRows = 200,
  ): Promise<QueryResult> =>
    isTauriRuntime()
      ? callTauri("db_run_query", { connection, sql, maxRows })
      : { columns: ["preview"], rows: [["Mode browser preview (jalankan via Tauri untuk koneksi DB real)"]], affected_rows: 0, truncated: false, elapsed_ms: 1 },
  ideListDir: async (dirPath: string): Promise<IdeFileEntry[]> =>
    isTauriRuntime() ? callTauri("ide_list_dir", { dirPath }) : [],
  ideReadFile: async (filePath: string): Promise<string> =>
    isTauriRuntime() ? callTauri("ide_read_file", { filePath }) : "",
  ideWriteFile: async (filePath: string, content: string): Promise<void> => {
    if (isTauriRuntime()) {
      await callTauri("ide_write_file", { filePath, content });
    }
  },
  ideSearchFiles: async (rootDir: string, query: string): Promise<IdeFileEntry[]> =>
    isTauriRuntime() ? callTauri("ide_search_files", { rootDir, query }) : [],
  dockerListComposeProjects: async (): Promise<ComposeProjectInfo[]> =>
    isTauriRuntime() ? callTauri("docker_list_compose_projects") : [],
  dockerComposeAction: async (
    projectDir: string,
    action: "up" | "down" | "restart",
  ): Promise<string> =>
    isTauriRuntime()
      ? callTauri("docker_compose_action", { projectDir, action })
      : `Preview: docker compose ${action}`,
  dockerContainerLogs: async (containerId: string, tail = 120): Promise<string> =>
    isTauriRuntime()
      ? callTauri("docker_container_logs", { containerId, tail })
      : `Preview logs for ${containerId}`,
  dockerComposeLogs: async (projectDir: string, tail = 120): Promise<string> =>
    isTauriRuntime()
      ? callTauri("docker_compose_logs", { projectDir, tail })
      : `Preview compose logs for ${projectDir}`,
  ideGrepFiles: async (rootDir: string, query: string): Promise<IdeSearchMatch[]> =>
    isTauriRuntime() ? callTauri("ide_grep_files", { rootDir, query }) : [],
  ideRunTerminal: async (cwd: string, command: string): Promise<IdeCommandOutput> =>
    isTauriRuntime()
      ? callTauri("ide_run_terminal", { cwd, command })
      : { stdout: `[preview] ${command}`, stderr: "", exit_code: 0 },
  ideGitChanges: async (projectDir: string): Promise<GitChangeItem[]> =>
    isTauriRuntime() ? callTauri("ide_git_changes", { projectDir }) : [],
  ideGitDiff: async (projectDir: string, relPath: string): Promise<string> =>
    isTauriRuntime() ? callTauri("ide_git_diff", { projectDir, relPath }) : "",
  ideGitStage: async (projectDir: string, relPath: string): Promise<void> => {
    if (isTauriRuntime()) await callTauri("ide_git_stage", { projectDir, relPath });
  },
  ideGitUnstage: async (projectDir: string, relPath: string): Promise<void> => {
    if (isTauriRuntime()) await callTauri("ide_git_unstage", { projectDir, relPath });
  },
  ideGitDiscard: async (projectDir: string, relPath: string): Promise<void> => {
    if (isTauriRuntime()) await callTauri("ide_git_discard", { projectDir, relPath });
  },
  ideGitCommit: async (projectDir: string, message: string): Promise<string> =>
    isTauriRuntime() ? callTauri("ide_git_commit", { projectDir, message }) : "Preview commit",
  ideGitCommits: async (projectDir: string, limit = 100): Promise<GitCommitItem[]> =>
    isTauriRuntime() ? callTauri("ide_git_commits", { projectDir, limit }) : [],
  ideGitCommitDetail: async (projectDir: string, hash: string): Promise<string> =>
    isTauriRuntime() ? callTauri("ide_git_commit_detail", { projectDir, hash }) : "",
  ideRunCliAgent: async (provider: string, cwd: string, prompt: string): Promise<string> =>
    isTauriRuntime() ? callTauri("ide_run_cli_agent", { provider, cwd, prompt }) : "Preview CLI agent",
  httpSendRequest: async (
    method: string,
    url: string,
    headers: Record<string, string>,
    body?: string,
  ): Promise<HttpResponseData> =>
    isTauriRuntime()
      ? callTauri("http_send_request", { method, url, headers, body })
      : { status: 200, headers: "HTTP/1.1 200 OK", body: "{\"ok\":true}", elapsed_ms: 12, size_bytes: 11 },
  mcpCallTool: async <T = unknown>(
    serverName: string,
    toolName: string,
    args: Record<string, unknown> = {},
  ): Promise<T> =>
    isTauriRuntime()
      ? callTauri("mcp_call_tool", { serverName, toolName, arguments: args })
      : ({} as T),
  ideGitBlameLine: async (
    projectDir: string,
    filePath: string,
    line: number,
  ): Promise<GitBlameInfo | null> =>
    isTauriRuntime() ? callTauri("ide_git_blame_line", { projectDir, filePath, line }) : null,
  importSshConfigHosts: async (): Promise<SshHost[]> =>
    isTauriRuntime() ? callTauri("import_ssh_config_hosts") : [],
  executeSsh: async (host: SshHost, command: string): Promise<SshCommandOutput> =>
    isTauriRuntime()
      ? callTauri("execute_ssh", { host, command })
      : { host_id: host.id, command, stdout: `[preview] ${command}`, stderr: "", exit_code: 0, elapsed_ms: 1 },
  reclaimWsl: async (): Promise<{
    success: boolean;
    action: string;
    message: string;
    freed_hint: string;
  }> =>
    isTauriRuntime()
      ? callTauri("reclaim_wsl_memory")
      : { success: true, action: "wsl_shutdown", message: "Preview: wsl --shutdown dijalankan di Windows host.", freed_hint: "Estimasi hemat 2.4 GB RAM." },
  getVscodeSync: async (): Promise<[VsCodeExtension[], VsCodeProfilePreset[]]> =>
    isTauriRuntime()
      ? callTauri("get_vscode_sync")
      : [
          [
            { id: "bmewburn.vscode-intelephense-client", recommended_profiles: ["Tutu-Laravel"], heavy_lsp: true },
            { id: "golang.go", recommended_profiles: ["Tutu-GoReact"], heavy_lsp: true },
            { id: "dbaeumer.vscode-eslint", recommended_profiles: ["Tutu-Laravel", "Tutu-GoReact", "Tutu-Frontend"], heavy_lsp: true },
            { id: "bradlc.vscode-tailwindcss", recommended_profiles: ["Tutu-Laravel", "Tutu-Frontend"], heavy_lsp: false },
          ],
          [
            { id: "Tutu-Laravel", name: "Tutu-Laravel (PHP + Blade)", description: "Matikan gopls & rust-analyzer saat ngoding Laravel.", extensions: ["bmewburn.vscode-intelephense-client", "bradlc.vscode-tailwindcss"], estimated_ram_saved_mb: 650 },
            { id: "Tutu-GoReact", name: "Tutu-GoReact (Go + React TS)", description: "Hanya nyalakan gopls + TypeScript tanpa Intelephense.", extensions: ["golang.go", "dbaeumer.vscode-eslint"], estimated_ram_saved_mb: 550 },
          ],
        ],
  scanErdAndModels: async (sqlitePath?: string, laravelProjectDir?: string): Promise<ErdGraph> =>
    isTauriRuntime()
      ? callTauri("scan_erd_and_models", { sqlitePath, laravelProjectDir })
      : {
          tables: [
            {
              name: "users",
              row_count: 142,
              columns: [
                { cid: 0, name: "id", col_type: "BIGINT", notnull: true, pk: true },
                { cid: 1, name: "name", col_type: "VARCHAR(255)", notnull: true, pk: false },
                { cid: 2, name: "email", col_type: "VARCHAR(255)", notnull: true, pk: false },
              ],
            },
            {
              name: "orders",
              row_count: 890,
              columns: [
                { cid: 0, name: "id", col_type: "BIGINT", notnull: true, pk: true },
                { cid: 1, name: "user_id", col_type: "BIGINT", notnull: true, pk: false },
                { cid: 2, name: "total", col_type: "DECIMAL(12,2)", notnull: true, pk: false },
              ],
            },
            {
              name: "order_items",
              row_count: 2340,
              columns: [
                { cid: 0, name: "id", col_type: "BIGINT", notnull: true, pk: true },
                { cid: 1, name: "order_id", col_type: "BIGINT", notnull: true, pk: false },
                { cid: 2, name: "qty", col_type: "INTEGER", notnull: true, pk: false },
              ],
            },
          ],
          relations: [
            { from_table: "orders", from_column: "user_id", to_table: "users", to_column: "id", cardinality: "N:1", source: "eloquent_model", method_name: "user" },
            { from_table: "orders", from_column: "order_id", to_table: "order_items", to_column: "id", cardinality: "1:N", source: "eloquent_model", method_name: "items" },
          ],
        },
  exportErdXlsx: async (graph: ErdGraph, outputPath: string): Promise<string> =>
    isTauriRuntime()
      ? callTauri("export_erd_to_xlsx", { graph, outputPath })
      : `Preview: ${graph.tables.length} sheet tabel + Overview & Relations siap di-export ke ${outputPath}`,
  getGitStatus: async (projectDir: string): Promise<GitRepoStatus> =>
    isTauriRuntime()
      ? callTauri("get_git_status", { projectDir })
      : { has_git: true, branch: "main", dirty_count: 2, ahead: 1, behind: 0, summary: "main · 2 uncommitted" },
  runGitAction: async (projectDir: string, action: "pull" | "stash" | "fetch"): Promise<string> =>
    isTauriRuntime()
      ? callTauri("run_git_action", { projectDir, action })
      : `Preview: git ${action} dijalankan di ${projectDir}`,
  killProcessPid: async (pid: number): Promise<string> =>
    isTauriRuntime()
      ? callTauri("kill_process_pid", { pid })
      : `Preview: Proses PID ${pid} dihentikan.`,
};
