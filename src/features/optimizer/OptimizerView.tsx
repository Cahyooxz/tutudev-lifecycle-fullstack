import React, { useState } from "react";
import { Code2, Copy, FileSpreadsheet, KeyRound, Wrench } from "lucide-react";
import {
  OptimizerSettings,
  VsCodeExtension,
  VsCodeProfilePreset,
} from "../../shared/api/tutudevApi";

interface Props {
  settings: OptimizerSettings;
  extensions: VsCodeExtension[];
  presets: VsCodeProfilePreset[];
}

export const OptimizerView: React.FC<Props> = ({ settings, extensions, presets }) => {
  const [wslMem, setWslMem] = useState(settings.wsl_memory_gb);
  const [mysqlPool, setMysqlPool] = useState(settings.mysql_buffer_pool_mb);
  const [pgShared, setPgShared] = useState(settings.postgres_shared_buffers_mb);
  const [copied, setCopied] = useState("");
  const [quickCsv, setQuickCsv] = useState(
    "item,qty,ram_saved\nDocker Desktop Off,1,2800 MB\nVS Code Profiles,1,650 MB\nMySQL Buffer Tuning,1,320 MB",
  );

  // Offline DevTools state
  const [devInput, setDevInput] = useState('{"sub":"42","name":"Tutu Oren","role":"fullstack"}');
  const [devOutput, setDevOutput] = useState("");

  const wslSnippet = `[wsl2]\nmemory=${wslMem}GB\nprocessors=${settings.wsl_processors}\nswap=${settings.wsl_swap_gb}GB\n\n[experimental]\nautoMemoryReclaim=gradual\nsparseVhd=true`;
  const dbSnippet = `# my.ini (Laragon MySQL)\ninnodb_buffer_pool_size = ${mysqlPool}M\nperformance_schema = OFF\n\n# postgresql.conf\nshared_buffers = ${pgShared}MB\nmax_connections = 25`;

  const copyText = (label: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopied(`Snippet ${label} disalin ke clipboard!`);
    setTimeout(() => setCopied(""), 2500);
  };

  const formatJson = () => {
    try {
      setDevOutput(JSON.stringify(JSON.parse(devInput), null, 2));
    } catch (e) {
      setDevOutput(`JSON Error: ${String(e)}`);
    }
  };

  const decodeJwt = () => {
    try {
      const parts = devInput.trim().split(".");
      if (parts.length < 2) throw new Error("Bukan format JWT (header.payload.sig)");
      const decodePart = (p: string) =>
        JSON.parse(atob(p.replace(/-/g, "+").replace(/_/g, "/")));
      setDevOutput(
        JSON.stringify({ header: decodePart(parts[0]), payload: decodePart(parts[1]) }, null, 2),
      );
    } catch (e) {
      setDevOutput(`JWT Error: ${String(e)}`);
    }
  };

  const encodeBase64 = () => {
    try {
      setDevOutput(btoa(unescape(encodeURIComponent(devInput))));
    } catch (e) {
      setDevOutput(`Base64 Error: ${String(e)}`);
    }
  };

  const genUuid = () => {
    const uuid =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-tutu-4xxx-yxxx`;
    setDevOutput(uuid);
  };

  const csvRows = quickCsv
    .trim()
    .split("\n")
    .map((line) => line.split(","));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {copied && <div className="badge ok">{copied}</div>}

      <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <div>
            <div className="font-pixel" style={{ fontSize: 14, color: "var(--accent)", display: "flex", alignItems: "center", gap: 7 }}>
              <Wrench size={16} /> DEVTOOLS OFFLINE (TANPA BUKA TAB BROWSER)
            </div>
            <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
              Format JSON, decode JWT Laravel/Go, Base64, &amp; generate UUID langsung di TutuDev.
            </div>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button className="pixel-btn primary" onClick={formatJson}>Format JSON</button>
            <button className="pixel-btn" onClick={decodeJwt}><KeyRound size={13} /> Decode JWT</button>
            <button className="pixel-btn" onClick={encodeBase64}>Base64</button>
            <button className="pixel-btn" onClick={genUuid}>UUID v4</button>
          </div>
        </div>
        <div className="grid-2">
          <textarea
            className="pixel-input font-mono"
            rows={5}
            value={devInput}
            onChange={(e) => setDevInput(e.target.value)}
            placeholder="Paste JSON, JWT token, atau teks..."
          />
          <pre className="terminal-box" style={{ margin: 0, minHeight: 110 }}>
            {devOutput || "Hasil DevTools tampil di sini..."}
          </pre>
        </div>
      </div>

      <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <div>
            <div className="font-pixel" style={{ fontSize: 14, color: "var(--accent)" }}>
              <Code2 size={16} style={{ verticalAlign: "middle", marginRight: 6 }} />
              VS CODE EXTENSION &amp; PROFILE SYNC
            </div>
            <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
              Ekstensi VS Code kamu ({extensions.length} terdeteksi) tetap dipakai, tapi dipisah per stack agar hemat RAM.
            </div>
          </div>
        </div>

        <div className="grid-2">
          {presets.map((p) => (
            <div
              key={p.id}
              style={{
                padding: 12,
                borderRadius: 6,
                background: "var(--bg-elevated)",
                border: "1.5px solid var(--border-pixel)",
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong>{p.name}</strong>
                <span className="badge ok">Hemat ~{p.estimated_ram_saved_mb} MB</span>
              </div>
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{p.description}</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                {p.extensions.map((ext) => (
                  <span key={ext} className="badge font-mono" style={{ fontSize: 11 }}>
                    {ext}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid-2">
        <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="font-pixel" style={{ fontSize: 13 }}>.WSLCONFIG &amp; DB TUNING</span>
            <button className="pixel-btn primary" style={{ padding: "5px 10px", fontSize: 12 }} onClick={() => copyText(".wslconfig", wslSnippet)}>
              <Copy size={12} /> Copy .wslconfig
            </button>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <label style={{ fontSize: 12 }}>
              WSL RAM (GB):{" "}
              <input className="pixel-input" type="number" min={1} max={16} value={wslMem} onChange={(e) => setWslMem(Number(e.target.value))} style={{ width: 64 }} />
            </label>
            <label style={{ fontSize: 12 }}>
              MySQL Pool (MB):{" "}
              <input className="pixel-input" type="number" min={32} max={512} value={mysqlPool} onChange={(e) => setMysqlPool(Number(e.target.value))} style={{ width: 74 }} />
            </label>
            <label style={{ fontSize: 12 }}>
              Postgres Buf (MB):{" "}
              <input className="pixel-input" type="number" min={64} max={512} value={pgShared} onChange={(e) => setPgShared(Number(e.target.value))} style={{ width: 74 }} />
            </label>
          </div>
          <pre className="terminal-box" style={{ margin: 0 }}>{wslSnippet}{"\n\n"}{dbSnippet}</pre>
        </div>

        <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="font-pixel" style={{ fontSize: 13, display: "flex", alignItems: "center", gap: 7 }}>
            <FileSpreadsheet size={15} color="var(--accent)" /> QUICK CSV / SHEET VIEWER
          </div>
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
            Cek data CSV cepat tanpa harus membuka Excel.
          </div>
          <textarea
            className="pixel-input font-mono"
            rows={4}
            value={quickCsv}
            onChange={(e) => setQuickCsv(e.target.value)}
          />
          <table className="table-clean">
            <tbody>
              {csvRows.map((r, i) => (
                <tr key={i} style={{ fontWeight: i === 0 ? 700 : 400 }}>
                  {r.map((cell, j) => (
                    <td key={j}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
