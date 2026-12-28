use rusqlite::types::ValueRef;
use rusqlite::{Connection, OpenFlags};
use std::path::Path;
use std::process::Command;
use std::time::Instant;
use tutudev_domain::{ColumnInfo, DbConnectionConfig, DbDriver, QueryResult, TableSummary};

fn format_value(v: ValueRef<'_>) -> String {
    match v {
        ValueRef::Null => "NULL".to_string(),
        ValueRef::Integer(i) => i.to_string(),
        ValueRef::Real(f) => format!("{f}"),
        ValueRef::Text(t) => String::from_utf8_lossy(t).into_owned(),
        ValueRef::Blob(b) => format!("<BLOB {} B>", b.len()),
    }
}

fn open_sqlite(path: &str, read_write: bool) -> Result<Connection, String> {
    if !read_write && !Path::new(path).exists() {
        return Err(format!("File SQLite tidak ditemukan: {path}"));
    }
    let flags = if read_write {
        OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_CREATE
    } else {
        OpenFlags::SQLITE_OPEN_READ_ONLY
    };
    Connection::open_with_flags(path, flags).map_err(|e| format!("Gagal membuka SQLite: {e}"))
}

pub fn list_sqlite_tables(db_path: &str) -> Result<Vec<TableSummary>, String> {
    let conn = open_sqlite(db_path, false)?;
    let mut stmt = conn
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
        .map_err(|e| format!("Gagal membaca daftar tabel: {e}"))?;

    let table_names: Vec<String> = stmt
        .query_map([], |row| row.get(0))
        .map_err(|e| format!("Query tabel gagal: {e}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Gagal membaca nama tabel: {e}"))?;

    let mut summaries = Vec::with_capacity(table_names.len());
    for name in table_names {
        let escaped = name.replace('"', "\"\"");
        let count_sql = format!("SELECT COUNT(*) FROM \"{escaped}\"");
        let row_count: i64 = conn
            .query_row(&count_sql, [], |row| row.get(0))
            .unwrap_or(0);

        let pragma_sql = format!("PRAGMA table_info(\"{escaped}\")");
        let mut p_stmt = conn
            .prepare(&pragma_sql)
            .map_err(|e| format!("Gagal baca schema '{name}': {e}"))?;
        let columns = p_stmt
            .query_map([], |row| {
                Ok(ColumnInfo {
                    cid: row.get(0)?,
                    name: row.get(1)?,
                    col_type: row.get(2)?,
                    notnull: row.get::<_, i64>(3)? != 0,
                    default_value: row.get(4)?,
                    pk: row.get::<_, i64>(5)? != 0,
                })
            })
            .map_err(|e| format!("Schema error '{name}': {e}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| format!("Kolom error '{name}': {e}"))?;

        summaries.push(TableSummary {
            name,
            row_count,
            columns,
        });
    }

    Ok(summaries)
}

pub fn execute_sqlite_query(db_path: &str, sql: &str, max_rows: usize) -> Result<QueryResult, String> {
    let trimmed = sql.trim();
    if trimmed.is_empty() {
        return Err("Query SQL kosong.".into());
    }

    let limit = max_rows.clamp(1, 2000);
    let started = Instant::now();
    let lower = trimmed.to_ascii_lowercase();
    let is_select = lower.starts_with("select")
        || lower.starts_with("pragma")
        || lower.starts_with("with")
        || lower.starts_with("explain");

    let conn = open_sqlite(db_path, !is_select)?;

    if is_select {
        let mut stmt = conn
            .prepare(trimmed)
            .map_err(|e| format!("SQL error: {e}"))?;
        let col_count = stmt.column_count();
        let columns: Vec<String> = stmt.column_names().iter().map(|s| s.to_string()).collect();

        let mut rows_iter = stmt.query([]).map_err(|e| format!("Query gagal: {e}"))?;
        let mut rows = Vec::new();
        let mut truncated = false;

        while let Some(row) = rows_iter
            .next()
            .map_err(|e| format!("Gagal membaca baris: {e}"))?
        {
            if rows.len() >= limit {
                truncated = true;
                break;
            }
            let mut vals = Vec::with_capacity(col_count);
            for i in 0..col_count {
                let raw = row
                    .get_ref(i)
                    .map_err(|e| format!("Gagal membaca kolom {i}: {e}"))?;
                vals.push(format_value(raw));
            }
            rows.push(vals);
        }

        Ok(QueryResult {
            columns,
            rows,
            affected_rows: 0,
            truncated,
            elapsed_ms: started.elapsed().as_millis(),
        })
    } else {
        let affected = conn
            .execute(trimmed, [])
            .map_err(|e| format!("Eksekusi SQL gagal: {e}"))?;
        Ok(QueryResult {
            columns: vec!["status".into(), "affected_rows".into()],
            rows: vec![vec!["OK".into(), affected.to_string()]],
            affected_rows: affected,
            truncated: false,
            elapsed_ms: started.elapsed().as_millis(),
        })
    }
}

pub fn execute_connection_query(
    conn_cfg: &DbConnectionConfig,
    sql: &str,
    max_rows: usize,
) -> Result<QueryResult, String> {
    match conn_cfg.driver {
        DbDriver::Sqlite => {
            let path = conn_cfg
                .file_path
                .as_deref()
                .ok_or_else(|| "Path file SQLite belum diisi.".to_string())?;
            execute_sqlite_query(path, sql, max_rows)
        }
        DbDriver::Postgres => {
            let started = Instant::now();
            let bin = find_db_cli("psql", &["C:\\laragon\\bin\\postgresql", "C:\\laragon\\bin\\pgsql"]);
            let mut cmd = Command::new(&bin);
            #[cfg(windows)]
            {
                use std::os::windows::process::CommandExt;
                cmd.creation_flags(0x0800_0000);
            }
            if let Some(pwd) = &conn_cfg.password {
                if !pwd.is_empty() {
                    cmd.env("PGPASSWORD", pwd);
                }
            }
            let target_db = if conn_cfg.database.trim().is_empty() {
                "postgres"
            } else {
                conn_cfg.database.trim()
            };
            let out = cmd
                .arg("-h")
                .arg(&conn_cfg.host)
                .arg("-p")
                .arg(conn_cfg.port.to_string())
                .arg("-U")
                .arg(&conn_cfg.username)
                .arg("-d")
                .arg(target_db)
                .arg("--csv")
                .arg("-c")
                .arg(sql)
                .output()
                .map_err(|e| format!("Gagal menjalankan `{bin}`: {e}"))?;

            if !out.status.success() {
                return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
            }
            parse_csv_output(&out.stdout, max_rows, started.elapsed().as_millis())
        }
        DbDriver::Mysql => {
            let started = Instant::now();
            let bin = find_db_cli("mysql", &["C:\\laragon\\bin\\mysql"]);
            let mut cmd = Command::new(&bin);
            #[cfg(windows)]
            {
                use std::os::windows::process::CommandExt;
                cmd.creation_flags(0x0800_0000);
            }
            if let Some(pwd) = &conn_cfg.password {
                if !pwd.is_empty() {
                    cmd.env("MYSQL_PWD", pwd);
                }
            }
            cmd.arg("-h")
                .arg(&conn_cfg.host)
                .arg("-P")
                .arg(conn_cfg.port.to_string())
                .arg("-u")
                .arg(&conn_cfg.username);
            if !conn_cfg.database.trim().is_empty() {
                cmd.arg(conn_cfg.database.trim());
            }
            let out = cmd
                .arg("--batch")
                .arg("-e")
                .arg(sql)
                .output()
                .map_err(|e| format!("Gagal menjalankan `{bin}`: {e}"))?;

            if !out.status.success() {
                return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
            }
            parse_tsv_output(&out.stdout, max_rows, started.elapsed().as_millis())
        }
    }
}

fn find_db_cli(name: &str, laragon_roots: &[&str]) -> String {
    let exe_name = if cfg!(windows) {
        format!("{name}.exe")
    } else {
        name.to_string()
    };
    for root in laragon_roots {
        let root_path = Path::new(root);
        if let Ok(entries) = std::fs::read_dir(root_path) {
            for entry in entries.flatten() {
                let candidate = entry.path().join("bin").join(&exe_name);
                if candidate.is_file() {
                    return candidate.to_string_lossy().into_owned();
                }
            }
        }
    }
    name.to_string()
}

fn parse_csv_output(bytes: &[u8], max_rows: usize, elapsed_ms: u128) -> Result<QueryResult, String> {
    let mut rdr = csv::Reader::from_reader(bytes);
    let columns: Vec<String> = rdr
        .headers()
        .map_err(|e| format!("CSV header error: {e}"))?
        .iter()
        .map(|s| s.to_string())
        .collect();
    let mut rows = Vec::new();
    let mut truncated = false;
    for rec in rdr.records() {
        let rec = rec.map_err(|e| format!("CSV record error: {e}"))?;
        if rows.len() >= max_rows {
            truncated = true;
            break;
        }
        rows.push(rec.iter().map(|s| s.to_string()).collect());
    }
    Ok(QueryResult {
        columns,
        rows,
        affected_rows: 0,
        truncated,
        elapsed_ms,
    })
}

fn parse_tsv_output(bytes: &[u8], max_rows: usize, elapsed_ms: u128) -> Result<QueryResult, String> {
    let text = String::from_utf8_lossy(bytes);
    let mut lines = text.lines();
    let columns = lines
        .next()
        .map(|h| h.split('\t').map(|s| s.to_string()).collect())
        .unwrap_or_default();
    let mut rows = Vec::new();
    let mut truncated = false;
    for line in lines {
        if rows.len() >= max_rows {
            truncated = true;
            break;
        }
        rows.push(line.split('\t').map(|s| s.to_string()).collect());
    }
    Ok(QueryResult {
        columns,
        rows,
        affected_rows: 0,
        truncated,
        elapsed_ms,
    })
}

pub fn export_result_csv(result: &QueryResult) -> Result<String, String> {
    let mut wtr = csv::Writer::from_writer(Vec::new());
    wtr.write_record(&result.columns)
        .map_err(|e| format!("CSV header error: {e}"))?;
    for row in &result.rows {
        wtr.write_record(row)
            .map_err(|e| format!("CSV row error: {e}"))?;
    }
    let bytes = wtr
        .into_inner()
        .map_err(|e| format!("CSV flush error: {e}"))?;
    String::from_utf8(bytes).map_err(|e| format!("CSV UTF-8 error: {e}"))
}

pub fn list_databases(conn_cfg: &DbConnectionConfig) -> Result<Vec<String>, String> {
    match conn_cfg.driver {
        DbDriver::Sqlite => Ok(vec![conn_cfg.database.clone()]),
        DbDriver::Mysql => {
            let mut tmp = conn_cfg.clone();
            tmp.database = String::new();
            let res = execute_connection_query(&tmp, "SHOW DATABASES;", 500)?;
            Ok(res
                .rows
                .into_iter()
                .filter_map(|r| r.into_iter().next())
                .collect())
        }
        DbDriver::Postgres => {
            let mut tmp = conn_cfg.clone();
            if tmp.database.trim().is_empty() {
                tmp.database = "postgres".into();
            }
            let res = execute_connection_query(
                &tmp,
                "SELECT datname FROM pg_database WHERE datistemplate = false ORDER BY datname;",
                500,
            )?;
            Ok(res
                .rows
                .into_iter()
                .filter_map(|r| r.into_iter().next())
                .collect())
        }
    }
}

pub fn list_tables(conn_cfg: &DbConnectionConfig, database: &str) -> Result<Vec<String>, String> {
    let mut tmp = conn_cfg.clone();
    if !database.trim().is_empty() {
        tmp.database = database.to_string();
    }
    match tmp.driver {
        DbDriver::Sqlite => {
            let path = tmp
                .file_path
                .as_deref()
                .ok_or_else(|| "Path file SQLite belum diisi.".to_string())?;
            let tables = list_sqlite_tables(path)?;
            Ok(tables.into_iter().map(|t| t.name).collect())
        }
        DbDriver::Mysql => {
            let res = execute_connection_query(&tmp, "SHOW TABLES;", 1000)?;
            Ok(res
                .rows
                .into_iter()
                .filter_map(|r| r.into_iter().next())
                .collect())
        }
        DbDriver::Postgres => {
            let res = execute_connection_query(
                &tmp,
                "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;",
                1000,
            )?;
            Ok(res
                .rows
                .into_iter()
                .filter_map(|r| r.into_iter().next())
                .collect())
        }
    }
}

pub fn parse_env_db_connection(project_dir: &Path) -> Result<DbConnectionConfig, String> {
    let env_path = project_dir.join(".env");
    let raw = std::fs::read_to_string(&env_path)
        .map_err(|e| format!("File .env tidak ditemukan di {}: {e}", project_dir.display()))?;

    let mut map = std::collections::HashMap::new();
    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        if let Some((k, v)) = trimmed.split_once('=') {
            let val = v.trim().trim_matches('"').trim_matches('\'').to_string();
            map.insert(k.trim().to_string(), val);
        }
    }

    let conn_type = map.get("DB_CONNECTION").map(|s| s.as_str()).unwrap_or("mysql");
    let driver = match conn_type {
        "pgsql" | "postgres" | "postgresql" => DbDriver::Postgres,
        "sqlite" => DbDriver::Sqlite,
        _ => DbDriver::Mysql,
    };

    let proj_name = project_dir
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| "project".into());

    let default_port: u16 = match driver {
        DbDriver::Postgres => 5432,
        DbDriver::Mysql => 3306,
        DbDriver::Sqlite => 0,
    };

    let host = map
        .get("DB_HOST")
        .cloned()
        .unwrap_or_else(|| "127.0.0.1".into());
    let port = map
        .get("DB_PORT")
        .and_then(|p| p.parse::<u16>().ok())
        .unwrap_or(default_port);
    let database = map
        .get("DB_DATABASE")
        .cloned()
        .unwrap_or_else(|| proj_name.clone());
    let username = map
        .get("DB_USERNAME")
        .cloned()
        .unwrap_or_else(|| if driver == DbDriver::Postgres { "postgres".into() } else { "root".into() });
    let password = map.get("DB_PASSWORD").filter(|s| !s.is_empty()).cloned();

    Ok(DbConnectionConfig {
        id: format!("env-{proj_name}"),
        name: format!("{proj_name} (.env)"),
        driver: driver.clone(),
        host: if driver == DbDriver::Sqlite { String::new() } else { host },
        port,
        database: database.clone(),
        username: if driver == DbDriver::Sqlite { String::new() } else { username },
        password,
        file_path: if driver == DbDriver::Sqlite {
            Some(project_dir.join("database").join(database).to_string_lossy().into_owned())
        } else {
            None
        },
    })
}
