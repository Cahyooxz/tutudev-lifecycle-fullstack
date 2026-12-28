use serde_json::Value;
use std::fs;
use std::path::PathBuf;
use std::process::Command;

fn candidate_mcp_configs() -> Vec<PathBuf> {
    let mut paths = Vec::new();
    let home = std::env::var("USERPROFILE")
        .or_else(|_| std::env::var("HOME"))
        .unwrap_or_else(|_| ".".into());
    let home_path = PathBuf::from(&home);

    paths.push(PathBuf::from(".mcp.json"));
    paths.push(PathBuf::from("C:\\laragon\\www\\bws\\.mcp.json"));
    paths.push(home_path.join(".claude").join("mcp_settings.json"));
    paths.push(home_path.join(".claude.json"));
    paths.push(
        home_path
            .join(".gemini")
            .join("antigravity")
            .join("mcp_config.json"),
    );
    paths
}

fn find_server_entry(server_name: &str) -> Option<(String, Vec<(String, String)>)> {
    for path in candidate_mcp_configs() {
        let Ok(raw) = fs::read_to_string(&path) else {
            continue;
        };
        let Ok(doc) = serde_json::from_str::<Value>(&raw) else {
            continue;
        };
        let Some(entry) = doc
            .get("mcpServers")
            .and_then(|s| s.get(server_name))
        else {
            continue;
        };
        let Some(url) = entry
            .get("url")
            .or_else(|| entry.get("serverUrl"))
            .and_then(|v| v.as_str())
        else {
            continue;
        };
        let mut headers = Vec::new();
        if let Some(hdrs) = entry.get("headers").and_then(|h| h.as_object()) {
            for (k, v) in hdrs {
                if let Some(vs) = v.as_str() {
                    headers.push((k.clone(), vs.to_string()));
                }
            }
        }
        return Some((url.to_string(), headers));
    }
    None
}

pub fn call_mcp_tool(server_name: &str, tool_name: &str, arguments: Value) -> Result<Value, String> {
    let (url, headers) = find_server_entry(server_name).ok_or_else(|| {
        format!("Konfigurasi MCP '{server_name}' tidak ditemukan di .mcp.json / .claude.json / mcp_config.json.")
    })?;

    let payload = serde_json::json!({
        "jsonrpc": "2.0",
        "id": 1,
        "method": "tools/call",
        "params": {
            "name": tool_name,
            "arguments": arguments
        }
    });

    let curl_bin = if cfg!(windows) { "curl.exe" } else { "curl" };
    let mut cmd = Command::new(curl_bin);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }

    cmd.args([
        "-sS",
        "-X",
        "POST",
        "--max-time",
        "20",
        "-H",
        "Content-Type: application/json",
        "-H",
        "Accept: application/json, text/event-stream",
    ]);

    for (k, v) in headers {
        cmd.arg("-H").arg(format!("{k}: {v}"));
    }

    cmd.arg("-d").arg(payload.to_string()).arg(&url);

    let out = cmd
        .output()
        .map_err(|e| format!("Gagal memanggil MCP '{server_name}': {e}"))?;

    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }

    let raw = String::from_utf8_lossy(&out.stdout);
    // Support plain JSON or SSE (`data: {...}`)
    let json_line = raw
        .lines()
        .find_map(|l| l.strip_prefix("data: "))
        .unwrap_or(raw.trim());

    let parsed: Value = serde_json::from_str(json_line)
        .map_err(|e| format!("Respon MCP '{server_name}' tidak valid: {e}"))?;

    if let Some(err) = parsed.get("error") {
        return Err(format!("MCP '{server_name}' error: {err}"));
    }

    let result = parsed
        .get("result")
        .ok_or_else(|| format!("Respon MCP '{server_name}' kosong."))?;

    if result
        .get("isError")
        .and_then(|v| v.as_bool())
        .unwrap_or(false)
    {
        let msg = result
            .get("content")
            .and_then(|c| c.as_array())
            .and_then(|arr| arr.first())
            .and_then(|x| x.get("text"))
            .and_then(|t| t.as_str())
            .unwrap_or("MCP tool error");
        return Err(msg.to_string());
    }

    let text = result
        .get("content")
        .and_then(|c| c.as_array())
        .and_then(|arr| {
            arr.iter()
                .find(|x| x.get("type").and_then(|t| t.as_str()) == Some("text"))
        })
        .and_then(|x| x.get("text"))
        .and_then(|t| t.as_str())
        .unwrap_or("{}");

    Ok(serde_json::from_str(text).unwrap_or_else(|_| Value::String(text.to_string())))
}
