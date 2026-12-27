use std::fs;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};
use tutudev_core::config::{
    generate_mysql_ini_snippet, generate_postgres_conf_snippet, generate_wslconfig, AppConfig,
};
use tutudev_core::db_client::{execute_sqlite_query, export_result_csv, list_sqlite_tables};
use tutudev_core::monitor::capture_snapshot;
use tutudev_core::php_switcher::{read_php_extensions, scan_php_installations, toggle_php_extension};
use tutudev_core::scanner::inspect_project_dir;
use tutudev_core::ssh_vault::parse_ssh_config;
use tutudev_domain::StackKind;

fn temp_dir(prefix: &str) -> std::path::PathBuf {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let dir = std::env::temp_dir().join(format!("{prefix}_{nanos}"));
    fs::create_dir_all(&dir).unwrap();
    dir
}

#[test]
fn test_project_scanner_detects_laravel_postgres_and_vite() {
    let dir = temp_dir("tutudev_laravel");
    fs::write(
        dir.join("composer.json"),
        r#"{"require": {"php": "^8.3", "laravel/framework": "^11.0"}}"#,
    )
    .unwrap();
    fs::write(
        dir.join(".env"),
        "APP_NAME=TutuShop\nDB_CONNECTION=pgsql\nREDIS_HOST=127.0.0.1\n",
    )
    .unwrap();
    fs::write(
        dir.join("package.json"),
        r#"{"dependencies": {"react": "^18.3.1"}, "devDependencies": {"vite": "^6.0.0"}}"#,
    )
    .unwrap();

    let proj = inspect_project_dir(&dir).expect("Project should be detected");
    assert!(proj.stacks.contains(&StackKind::Laravel));
    assert!(proj.stacks.contains(&StackKind::ReactTs));
    assert_eq!(proj.php_hint.as_deref(), Some("8.3"));
    assert!(proj.required_services.contains(&"postgres-local".to_string()));
    assert!(proj.required_services.contains(&"laravel-api".to_string()));
    assert!(proj.required_services.contains(&"vite-frontend".to_string()));
    assert_eq!(proj.vscode_profile, "Tutu-Laravel");

    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn test_php_switcher_scans_and_toggles_ini() {
    let base = temp_dir("tutudev_php");
    let php83 = base.join("php-8.3.14");
    fs::create_dir_all(&php83).unwrap();
    fs::write(php83.join("php.exe"), "").unwrap();
    let ini = php83.join("php.ini");
    fs::write(&ini, ";extension=pdo_pgsql\nextension=pdo_mysql\n").unwrap();

    let installs = scan_php_installations(&base, Some("8.3"));
    assert_eq!(installs.len(), 1);
    assert!(installs[0].active);

    let exts = read_php_extensions(&ini);
    assert!(!exts.iter().find(|e| e.name == "pdo_pgsql").unwrap().enabled);
    assert!(exts.iter().find(|e| e.name == "pdo_mysql").unwrap().enabled);

    let updated = toggle_php_extension(&ini, "pdo_pgsql", true).unwrap();
    assert!(updated.iter().find(|e| e.name == "pdo_pgsql").unwrap().enabled);

    let _ = fs::remove_dir_all(&base);
}

#[test]
fn test_sqlite_explorer_and_csv_export() {
    let dir = temp_dir("tutudev_db");
    let db_path = dir.join("test.sqlite");
    let db_str = db_path.to_str().unwrap();

    execute_sqlite_query(
        db_str,
        "CREATE TABLE cats (id INTEGER PRIMARY KEY, name TEXT, color TEXT)",
        50,
    )
    .unwrap();
    execute_sqlite_query(
        db_str,
        "INSERT INTO cats (name, color) VALUES ('Tutu', 'Oren'), ('Mochi', 'Calico')",
        50,
    )
    .unwrap();

    let tables = list_sqlite_tables(db_str).unwrap();
    assert_eq!(tables.len(), 1);
    assert_eq!(tables[0].name, "cats");
    assert_eq!(tables[0].row_count, 2);

    let res = execute_sqlite_query(db_str, "SELECT name, color FROM cats ORDER BY id", 10).unwrap();
    assert_eq!(res.rows.len(), 2);
    let csv_out = export_result_csv(&res).unwrap();
    assert!(csv_out.contains("Tutu,Oren"));

    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn test_ssh_config_parser() {
    let dir = temp_dir("tutudev_ssh");
    let cfg = dir.join("config");
    fs::write(
        &cfg,
        "Host prod-api\n  HostName 10.0.1.42\n  User deploy\n  Port 2222\n  IdentityFile ~/.ssh/id_ed25519\n",
    )
    .unwrap();

    let hosts = parse_ssh_config(&cfg);
    assert_eq!(hosts.len(), 1);
    assert_eq!(hosts[0].label, "prod-api");
    assert_eq!(hosts[0].host, "10.0.1.42");
    assert_eq!(hosts[0].port, 2222);
    assert_eq!(hosts[0].username, "deploy");

    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn test_optimizer_generators_and_system_snapshot() {
    let cfg = AppConfig::default();
    let wsl = generate_wslconfig(&cfg.optimizer);
    assert!(wsl.contains("memory=2GB"));
    let myini = generate_mysql_ini_snippet(&cfg.optimizer);
    assert!(myini.contains("innodb_buffer_pool_size = 64M"));
    let pg = generate_postgres_conf_snippet(&cfg.optimizer);
    assert!(pg.contains("shared_buffers = 128MB"));

    let snap = capture_snapshot(5);
    assert!(snap.total_ram_mb > 0.0);
    assert!(!snap.top_processes.is_empty());
}

#[test]
fn test_laravel_model_erd_and_multisheet_xlsx_export() {
    use tutudev_core::erd_exporter::{
        build_erd_graph, export_erd_mermaid, export_erd_xlsx, parse_laravel_models,
    };

    let dir = temp_dir("tutudev_erd");
    let models_dir = dir.join("app").join("Models");
    fs::create_dir_all(&models_dir).unwrap();

    fs::write(
        models_dir.join("Order.php"),
        r#"<?php
namespace App\Models;
class Order extends Model {
    protected $table = 'orders';
    public function user() {
        return $this->belongsTo(User::class, 'user_id');
    }
    public function items() {
        return $this->hasMany(OrderItem::class, 'order_id');
    }
}
"#,
    )
    .unwrap();

    let db_path = dir.join("shop.sqlite");
    let db_str = db_path.to_str().unwrap();
    execute_sqlite_query(
        db_str,
        "CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL);
         CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, total REAL);",
        50,
    )
    .unwrap();

    let tables = list_sqlite_tables(db_str).unwrap();
    let rels = parse_laravel_models(&dir);
    assert_eq!(rels.len(), 2);
    assert!(rels.iter().any(|r| r.from_table == "orders" && r.to_table == "users" && r.cardinality == "N:1"));
    assert!(rels.iter().any(|r| r.from_table == "orders" && r.to_table == "order_items" && r.cardinality == "1:N"));

    let graph = build_erd_graph(tables, rels);
    let mermaid = export_erd_mermaid(&graph);
    assert!(mermaid.contains("erDiagram"));
    assert!(mermaid.contains("orders }o--|| users"));

    let xlsx_path = dir.join("db_docs.xlsx");
    let saved = export_erd_xlsx(&graph, &xlsx_path).unwrap();
    assert!(Path::new(&saved).exists());
    let bytes = fs::read(&xlsx_path).unwrap();
    assert!(bytes.len() > 500);
    assert_eq!(&bytes[0..2], b"PK"); // Valid ZIP/XLSX container

    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn test_git_radar_on_current_repo() {
    use tutudev_core::git_radar::inspect_git_status;

    let repo_root = Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap().parent().unwrap();
    let status = inspect_git_status(repo_root);
    assert!(status.has_git);
    assert!(!status.branch.is_empty());
}
