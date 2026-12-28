import React, { useState } from "react";
import { Clock, Globe, Plus, Send, Trash2 } from "lucide-react";
import { HttpResponseData, tutudevApi } from "../../shared/api/tutudevApi";

type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

interface HeaderPair {
  id: string;
  key: string;
  value: string;
}

interface HistoryItem {
  id: string;
  method: HttpMethod;
  url: string;
  status: number;
  elapsed_ms: number;
}

function tryPrettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export const CatApiView: React.FC = () => {
  const [method, setMethod] = useState<HttpMethod>("GET");
  const [url, setUrl] = useState("http://localhost:8003/api/health");
  const [bearer, setBearer] = useState("");
  const [headers, setHeaders] = useState<HeaderPair[]>([
    { id: "h1", key: "Accept", value: "application/json" },
    { id: "h2", key: "Content-Type", value: "application/json" },
  ]);
  const [body, setBody] = useState("{\n  \"hello\": \"world\"\n}");
  const [reqTab, setReqTab] = useState<"headers" | "body" | "auth">("headers");
  const [respTab, setRespTab] = useState<"body" | "headers">("body");
  const [response, setResponse] = useState<HttpResponseData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim() || loading) return;
    setLoading(true);
    setError("");

    const hdrMap: Record<string, string> = {};
    headers.forEach((h) => {
      if (h.key.trim()) hdrMap[h.key.trim()] = h.value;
    });
    if (bearer.trim()) {
      hdrMap["Authorization"] = `Bearer ${bearer.trim()}`;
    }

    try {
      const res = await tutudevApi.httpSendRequest(
        method,
        url.trim(),
        hdrMap,
        method === "GET" ? undefined : body,
      );
      setResponse(res);
      setHistory((prev) => [
        { id: `req-${Date.now()}`, method, url: url.trim(), status: res.status, elapsed_ms: res.elapsed_ms },
        ...prev.slice(0, 19),
      ]);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "240px 1fr", gap: 14, alignItems: "start" }}>
      {/* History Sidebar */}
      <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: "75vh", overflowY: "auto" }}>
        <div className="font-pixel" style={{ fontSize: 12.5, color: "var(--accent)" }}>
          REQUEST HISTORY
        </div>
        {history.length === 0 ? (
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
            Belum ada request. Coba kirim GET / POST ke API lokal atau HTTPS eksternal.
          </div>
        ) : (
          history.map((h) => (
            <button
              key={h.id}
              className="pixel-btn"
              style={{ flexDirection: "column", alignItems: "flex-start", gap: 2, padding: "6px 8px", fontSize: 11.5 }}
              onClick={() => {
                setMethod(h.method);
                setUrl(h.url);
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
                <strong style={{ color: "var(--accent)" }}>{h.method}</strong>
                <span className={`badge ${h.status < 400 ? "ok" : "warn"}`}>{h.status}</span>
              </div>
              <span className="font-mono" style={{ fontSize: 10.5, opacity: 0.8, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "100%" }}>
                {h.url}
              </span>
            </button>
          ))
        )}
      </div>

      {/* Main Postman Request/Response */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <form onSubmit={handleSend} className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", gap: 8 }}>
            <select
              className="pixel-select font-mono"
              style={{ width: 110, fontWeight: 700 }}
              value={method}
              onChange={(e) => setMethod(e.target.value as HttpMethod)}
            >
              <option value="GET">GET</option>
              <option value="POST">POST</option>
              <option value="PUT">PUT</option>
              <option value="PATCH">PATCH</option>
              <option value="DELETE">DELETE</option>
            </select>
            <input
              className="pixel-input font-mono"
              style={{ flex: 1 }}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://api.example.com/v1/users atau http://localhost:8003/..."
            />
            <button type="submit" className="pixel-btn primary" disabled={loading}>
              <Send size={13} /> {loading ? "Sending..." : "Send"}
            </button>
          </div>

          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" className={`pixel-btn ${reqTab === "headers" ? "primary" : ""}`} style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => setReqTab("headers")}>
              Headers ({headers.length})
            </button>
            <button type="button" className={`pixel-btn ${reqTab === "body" ? "primary" : ""}`} style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => setReqTab("body")}>
              JSON Body
            </button>
            <button type="button" className={`pixel-btn ${reqTab === "auth" ? "primary" : ""}`} style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => setReqTab("auth")}>
              Bearer Auth
            </button>
          </div>

          {reqTab === "headers" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {headers.map((h) => (
                <div key={h.id} style={{ display: "flex", gap: 6 }}>
                  <input
                    className="pixel-input font-mono"
                    style={{ flex: 1 }}
                    placeholder="Header Key"
                    value={h.key}
                    onChange={(e) => setHeaders((prev) => prev.map((x) => (x.id === h.id ? { ...x, key: e.target.value } : x)))}
                  />
                  <input
                    className="pixel-input font-mono"
                    style={{ flex: 2 }}
                    placeholder="Value"
                    value={h.value}
                    onChange={(e) => setHeaders((prev) => prev.map((x) => (x.id === h.id ? { ...x, value: e.target.value } : x)))}
                  />
                  <button type="button" className="pixel-btn" style={{ padding: "4px 8px" }} onClick={() => setHeaders((prev) => prev.filter((x) => x.id !== h.id))}>
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="pixel-btn"
                style={{ alignSelf: "flex-start", fontSize: 11.5 }}
                onClick={() => setHeaders((prev) => [...prev, { id: `h-${Date.now()}`, key: "", value: "" }])}
              >
                <Plus size={12} /> Tambah Header
              </button>
            </div>
          )}

          {reqTab === "body" && (
            <textarea
              className="pixel-input font-mono"
              rows={6}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder='{"key": "value"}'
            />
          )}

          {reqTab === "auth" && (
            <input
              className="pixel-input font-mono"
              type="password"
              placeholder="Bearer Token (opsional)..."
              value={bearer}
              onChange={(e) => setBearer(e.target.value)}
            />
          )}
        </form>

        {error && (
          <div className="pixel-card" style={{ borderColor: "#ef4444", color: "#fca5a5", fontSize: 12.5 }}>
            {error}
          </div>
        )}

        <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <div style={{ display: "flex", gap: 6 }}>
              <button className={`pixel-btn ${respTab === "body" ? "primary" : ""}`} style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => setRespTab("body")}>
                Response Body
              </button>
              <button className={`pixel-btn ${respTab === "headers" ? "primary" : ""}`} style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => setRespTab("headers")}>
                Response Headers
              </button>
            </div>
            {response && (
              <div style={{ display: "flex", gap: 10, fontSize: 12 }}>
                <span className={`badge ${response.status < 400 ? "ok" : "warn"}`}>Status: {response.status}</span>
                <span className="badge"><Clock size={11} /> {response.elapsed_ms} ms</span>
                <span className="badge"><Globe size={11} /> {response.size_bytes} B</span>
              </div>
            )}
          </div>

          <pre className="terminal-box font-mono" style={{ maxHeight: 360, overflowY: "auto", margin: 0, fontSize: 12, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
            {response
              ? respTab === "body"
                ? tryPrettyJson(response.body)
                : response.headers
              : "Klik Send untuk melihat response HTTP/HTTPS (bebas CORS via curl native)."}
          </pre>
        </div>
      </div>
    </div>
  );
};
