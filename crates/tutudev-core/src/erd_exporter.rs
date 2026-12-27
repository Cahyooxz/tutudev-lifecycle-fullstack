use rust_xlsxwriter::{Color, Format, Workbook};
use std::collections::HashSet;
use std::fs;
use std::path::Path;
use tutudev_domain::{ErdGraph, ErdRelation, RelationSource, TableSummary};

fn to_snake_case(input: &str) -> String {
    let mut out = String::new();
    for (i, ch) in input.chars().enumerate() {
        if ch.is_uppercase() {
            if i > 0 {
                out.push('_');
            }
            out.extend(ch.to_lowercase());
        } else {
            out.push(ch);
        }
    }
    out
}

fn infer_table_name(class_name: &str) -> String {
    let snake = to_snake_case(class_name);
    if snake.ends_with('s') {
        snake
    } else if snake.ends_with('y') && !snake.ends_with("ay") && !snake.ends_with("ey") {
        format!("{}ies", &snake[..snake.len() - 1])
    } else {
        format!("{snake}s")
    }
}

fn extract_quoted_arg(text: &str) -> Option<String> {
    let quote = if text.contains('\'') { '\'' } else { '"' };
    let start = text.find(quote)? + 1;
    let rest = &text[start..];
    let end = rest.find(quote)?;
    Some(rest[..end].to_string())
}

fn parse_model_file(path: &Path) -> Vec<ErdRelation> {
    let Ok(raw) = fs::read_to_string(path) else {
        return Vec::new();
    };

    let class_name = raw
        .lines()
        .find_map(|line| {
            let t = line.trim();
            if let Some(rest) = t.strip_prefix("class ") {
                rest.split_whitespace().next().map(|s| s.to_string())
            } else {
                None
            }
        })
        .or_else(|| {
            path.file_stem()
                .map(|s| s.to_string_lossy().into_owned())
        })
        .unwrap_or_else(|| "Model".into());

    let explicit_table = raw.lines().find_map(|line| {
        let t = line.trim();
        if t.contains("$table") && t.contains('=') {
            extract_quoted_arg(t.split('=').nth(1).unwrap_or(""))
        } else {
            None
        }
    });

    let from_table = explicit_table.unwrap_or_else(|| infer_table_name(&class_name));
    let mut relations = Vec::new();
    let mut current_method: Option<String> = None;

    for line in raw.lines() {
        let t = line.trim();
        if let Some(idx) = t.find("function ") {
            let after = &t[idx + 9..];
            if let Some(paren) = after.find('(') {
                current_method = Some(after[..paren].trim().to_string());
            }
        }

        for (rel_fn, cardinality) in [
            ("belongsTo(", "N:1"),
            ("hasMany(", "1:N"),
            ("hasOne(", "1:1"),
            ("belongsToMany(", "N:M"),
            ("morphMany(", "1:N (morph)"),
        ] {
            if let Some(pos) = t.find(rel_fn) {
                let args_slice = &t[pos + rel_fn.len()..];
                let end_paren = args_slice.find(')').unwrap_or(args_slice.len());
                let args_raw = &args_slice[..end_paren];
                let parts: Vec<&str> = args_raw.split(',').map(str::trim).collect();

                if let Some(target_arg) = parts.first() {
                    let target_class = target_arg
                        .trim_end_matches("::class")
                        .split('\\')
                        .next_back()
                        .unwrap_or("Unknown")
                        .trim_matches(|c| c == '\'' || c == '"');
                    let to_table = infer_table_name(target_class);

                    let fk_col = parts
                        .get(1)
                        .and_then(|p| extract_quoted_arg(p))
                        .unwrap_or_else(|| {
                            if rel_fn.starts_with("belongsTo(") {
                                format!("{}_id", to_snake_case(target_class))
                            } else {
                                format!("{}_id", to_snake_case(&class_name))
                            }
                        });

                    let owner_col = parts
                        .get(2)
                        .and_then(|p| extract_quoted_arg(p))
                        .unwrap_or_else(|| "id".into());

                    relations.push(ErdRelation {
                        from_table: from_table.clone(),
                        from_column: fk_col,
                        to_table,
                        to_column: owner_col,
                        cardinality: cardinality.to_string(),
                        source: RelationSource::EloquentModel,
                        method_name: current_method.clone(),
                    });
                }
            }
        }
    }

    relations
}

pub fn parse_laravel_models(project_dir: &Path) -> Vec<ErdRelation> {
    let mut relations = Vec::new();
    let models_dir = project_dir.join("app").join("Models");
    let search_dir = if models_dir.is_dir() {
        models_dir
    } else {
        project_dir.join("app")
    };

    if let Ok(entries) = fs::read_dir(&search_dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_file() && p.extension().and_then(|e| e.to_str()) == Some("php") {
                relations.extend(parse_model_file(&p));
            }
        }
    }
    relations
}

pub fn build_erd_graph(tables: Vec<TableSummary>, model_relations: Vec<ErdRelation>) -> ErdGraph {
    ErdGraph {
        tables,
        relations: model_relations,
    }
}

pub fn export_erd_mermaid(graph: &ErdGraph) -> String {
    let mut out = String::from("erDiagram\n");
    for t in &graph.tables {
        out.push_str(&format!("  {} {{\n", t.name));
        for c in &t.columns {
            let dtype = if c.col_type.is_empty() { "TEXT" } else { &c.col_type };
            let key = if c.pk { " PK" } else { "" };
            out.push_str(&format!("    {} {}{}\n", dtype.replace(' ', "_"), c.name, key));
        }
        out.push_str("  }\n");
    }
    for r in &graph.relations {
        let arrow = match r.cardinality.as_str() {
            "1:N" => "||--o{",
            "N:1" => "}o--||",
            "1:1" => "||--||",
            "N:M" => "}o--o{",
            _ => "||--o{",
        };
        let label = r
            .method_name
            .as_deref()
            .unwrap_or(&r.from_column);
        out.push_str(&format!("  {} {} {} : \"{}\"\n", r.from_table, arrow, r.to_table, label));
    }
    out
}

fn sanitize_sheet_name(raw: &str, used: &mut HashSet<String>) -> String {
    let mut cleaned: String = raw
        .chars()
        .map(|c| match c {
            '\\' | '/' | '?' | '*' | '[' | ']' | ':' => '_',
            _ => c,
        })
        .collect();
    if cleaned.is_empty() {
        cleaned = "table".into();
    }
    if cleaned.len() > 31 {
        cleaned.truncate(31);
    }

    let mut candidate = cleaned.clone();
    let mut idx = 2;
    while used.contains(&candidate) {
        let suffix = format!("_{idx}");
        let max_base = 31usize.saturating_sub(suffix.len());
        let base: String = cleaned.chars().take(max_base).collect();
        candidate = format!("{base}{suffix}");
        idx += 1;
    }
    used.insert(candidate.clone());
    candidate
}

pub fn export_erd_xlsx(graph: &ErdGraph, output_path: &Path) -> Result<String, String> {
    if let Some(parent) = output_path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Gagal buat folder output: {e}"))?;
    }

    let mut workbook = Workbook::new();
    let header_fmt = Format::new()
        .set_bold()
        .set_background_color(Color::RGB(0xFF8A3D))
        .set_font_color(Color::RGB(0x1A1614));
    let title_fmt = Format::new().set_bold().set_font_size(13);

    let mut used_sheets = HashSet::new();
    used_sheets.insert("Overview & Relations".to_string());

    // Sheet 1: Overview & Relations
    {
        let sheet = workbook.add_worksheet();
        sheet
            .set_name("Overview & Relations")
            .map_err(|e| format!("XLSX sheet name error: {e}"))?;

        sheet.write_string_with_format(0, 0, "TutuDev — Database & Eloquent Data Dictionary", &title_fmt).map_err(|e| e.to_string())?;
        sheet.write_string_with_format(2, 0, "Table Name", &header_fmt).map_err(|e| e.to_string())?;
        sheet.write_string_with_format(2, 1, "Columns", &header_fmt).map_err(|e| e.to_string())?;
        sheet.write_string_with_format(2, 2, "Rows", &header_fmt).map_err(|e| e.to_string())?;

        for (i, tbl) in graph.tables.iter().enumerate() {
            let row = (i + 3) as u32;
            sheet.write_string(row, 0, &tbl.name).map_err(|e| e.to_string())?;
            sheet.write_number(row, 1, tbl.columns.len() as f64).map_err(|e| e.to_string())?;
            sheet.write_number(row, 2, tbl.row_count as f64).map_err(|e| e.to_string())?;
        }

        let rel_start = (graph.tables.len() + 5) as u32;
        sheet.write_string_with_format(rel_start, 0, "From Table", &header_fmt).map_err(|e| e.to_string())?;
        sheet.write_string_with_format(rel_start, 1, "Column / FK", &header_fmt).map_err(|e| e.to_string())?;
        sheet.write_string_with_format(rel_start, 2, "Cardinality", &header_fmt).map_err(|e| e.to_string())?;
        sheet.write_string_with_format(rel_start, 3, "To Table", &header_fmt).map_err(|e| e.to_string())?;
        sheet.write_string_with_format(rel_start, 4, "Source", &header_fmt).map_err(|e| e.to_string())?;

        for (i, rel) in graph.relations.iter().enumerate() {
            let row = rel_start + 1 + (i as u32);
            let src_label = match rel.source {
                RelationSource::DatabaseFk => "DB FK",
                RelationSource::EloquentModel => "Eloquent Model",
                RelationSource::Migration => "Migration",
            };
            sheet.write_string(row, 0, &rel.from_table).map_err(|e| e.to_string())?;
            sheet.write_string(row, 1, &rel.from_column).map_err(|e| e.to_string())?;
            sheet.write_string(row, 2, &rel.cardinality).map_err(|e| e.to_string())?;
            sheet.write_string(row, 3, &rel.to_table).map_err(|e| e.to_string())?;
            sheet.write_string(row, 4, src_label).map_err(|e| e.to_string())?;
        }

        sheet.autofit();
    }

    // 1 Sheet per Table (Title = Table Name)
    for tbl in &graph.tables {
        let sheet_name = sanitize_sheet_name(&tbl.name, &mut used_sheets);
        let sheet = workbook.add_worksheet();
        sheet
            .set_name(&sheet_name)
            .map_err(|e| format!("XLSX sheet '{sheet_name}' error: {e}"))?;

        sheet
            .write_string_with_format(0, 0, &format!("Table: {} ({} rows)", tbl.name, tbl.row_count), &title_fmt)
            .map_err(|e| e.to_string())?;

        for (col_idx, h) in ["Column", "Type", "PK", "Not Null", "Default", "Relations"].iter().enumerate() {
            sheet
                .write_string_with_format(2, col_idx as u16, *h, &header_fmt)
                .map_err(|e| e.to_string())?;
        }

        for (i, col) in tbl.columns.iter().enumerate() {
            let row = (i + 3) as u32;
            let rel_notes: Vec<String> = graph
                .relations
                .iter()
                .filter(|r| r.from_table == tbl.name && r.from_column == col.name)
                .map(|r| format!("-> {}.{} ({})", r.to_table, r.to_column, r.cardinality))
                .collect();

            sheet.write_string(row, 0, &col.name).map_err(|e| e.to_string())?;
            sheet.write_string(row, 1, &col.col_type).map_err(|e| e.to_string())?;
            sheet.write_string(row, 2, if col.pk { "YES" } else { "" }).map_err(|e| e.to_string())?;
            sheet.write_string(row, 3, if col.notnull { "YES" } else { "NO" }).map_err(|e| e.to_string())?;
            sheet.write_string(row, 4, col.default_value.as_deref().unwrap_or("")).map_err(|e| e.to_string())?;
            sheet.write_string(row, 5, &rel_notes.join("; ")).map_err(|e| e.to_string())?;
        }

        sheet.autofit();
    }

    workbook
        .save(output_path)
        .map_err(|e| format!("Gagal menyimpan file XLSX: {e}"))?;

    Ok(output_path.to_string_lossy().into_owned())
}
