use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::process::Command;
use std::time::Instant;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HttpResponseData {
    pub status: u16,
    pub headers: String,
    pub body: String,
    pub elapsed_ms: u128,
    pub size_bytes: usize,
}

pub fn send_http_request(
    method: &str,
    url: &str,
    headers: &HashMap<String, String>,
    body: Option<&str>,
) -> Result<HttpResponseData, String> {
    let trimmed_url = url.trim();
    if trimmed_url.is_empty() {
        return Err("URL tidak boleh kosong.".into());
    }

    let started = Instant::now();
    let curl_bin = if cfg!(windows) { "curl.exe" } else { "curl" };
    let mut cmd = Command::new(curl_bin);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }

    cmd.args([
        "-sS",
        "-i",
        "-X",
        method,
        "--max-time",
        "30",
        trimmed_url,
    ]);

    for (k, v) in headers {
        if !k.trim().is_empty() {
            cmd.arg("-H").arg(format!("{}: {}", k.trim(), v.trim()));
        }
    }

    if let Some(b) = body {
        if !b.is_empty() && !matches!(method, "GET" | "HEAD") {
            cmd.arg("-d").arg(b);
        }
    }

    let out = cmd
        .output()
        .map_err(|e| format!("Gagal menjalankan curl: {e}"))?;

    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Err(if err.is_empty() {
            "HTTP request gagal.".into()
        } else {
            err
        });
    }

    let raw = String::from_utf8_lossy(&out.stdout).into_owned();
    let (resp_headers, resp_body) = if let Some((h, b)) = raw.split_once("\r\n\r\n") {
        (h.to_string(), b.to_string())
    } else if let Some((h, b)) = raw.split_once("\n\n") {
        (h.to_string(), b.to_string())
    } else {
        (String::new(), raw)
    };

    let status = resp_headers
        .lines()
        .next()
        .and_then(|l| l.split_whitespace().nth(1))
        .and_then(|code| code.parse::<u16>().ok())
        .unwrap_or(200);

    let size_bytes = resp_body.len();
    Ok(HttpResponseData {
        status,
        headers: resp_headers,
        body: resp_body,
        elapsed_ms: started.elapsed().as_millis(),
        size_bytes,
    })
}
