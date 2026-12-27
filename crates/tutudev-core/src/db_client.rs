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
            let out = Command::new("psql")
                .arg("-h")
                .arg(&conn_cfg.host)
                .arg("-p")
                .arg(conn_cfg.port.to_string())
                .arg("-U")
                .arg(&conn_cfg.username)
                .arg("-d")
                .arg(&conn_cfg.database)
                .arg("--csv")
                .arg("-c")
                .arg(sql)
                .output()
                .map_err(|e| format!("Gagal menjalankan `psql`: {e}"))?;

            if !out.status.success() {
                return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
            }
            parse_csv_output(&out.stdout, max_rows, started.elapsed().as_millis())
        }
        DbDriver::Mysql => {
            let started = Instant::now();
            let out = Command::new("mysql")
                .arg("-h")
                .arg(&conn_cfg.host)
                .arg("-P")
                .arg(conn_cfg.port.to_string())
                .arg("-u")
                .arg(&conn_cfg.username)
                .arg(&conn_cfg.database)
                .arg("--batch")
                .arg("-e")
                .arg(sql)
                .output()
                .map_err(|e| format!("Gagal menjalankan `mysql`: {e}"))?;

            if !out.status.success() {
                return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
            }
            parse_tsv_output(&out.stdout, max_rows, started.elapsed().as_millis())
        }
    }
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
