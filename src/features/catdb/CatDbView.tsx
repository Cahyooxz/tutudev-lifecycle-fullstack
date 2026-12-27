import React, { useState } from "react";
import { Database, Download, FileSpreadsheet, GitFork, Play, Sparkles } from "lucide-react";
import { DbConnectionConfig, ErdGraph, QueryResult, tutudevApi } from "../../shared/api/tutudevApi";

interface Props {
  connections: DbConnectionConfig[];
}

const SAMPLE_RESULT: QueryResult = {
  columns: ["id", "name", "stack", "status"],
  rows: [
    ["1", "ecommerce-laravel", "PHP 8.3 + PostgreSQL", "active"],
    ["2", "kasir-mysql", "PHP 8.1 + MySQL", "idle"],
    ["3", "dashboard-go", "Go + React TS", "active"],
  ],
  affected_rows: 0,
  truncated: false,
  elapsed_ms: 4,
};

export const CatDbView: React.FC<Props> = ({ connections }) => {
  const [selectedId, setSelectedId] = useState(connections[0]?.id ?? "local-pg");
  const [subTab, setSubTab] = useState<"query" | "erd">("query");
  const [sql, setSql] = useState("SELECT id, name, stack, status FROM projects LIMIT 50;");
  const [result, setResult] = useState<QueryResult>(SAMPLE_RESULT);
  const [laravelDir, setLaravelDir] = useState("C:\\laragon\\www\\ecommerce-laravel");
  const [xlsxPath, setXlsxPath] = useState("C:\\laragon\\www\\db_dictionary.xlsx");
  const [erdGraph, setErdGraph] = useState<ErdGraph | null>(null);
  const [erdStatus, setErdStatus] = useState("");

  const selected = connections.find((c) => c.id === selectedId) ?? connections[0];

  const handleRun = () => {
    setResult({
      ...SAMPLE_RESULT,
      elapsed_ms: Math.floor(Math.random() * 8) + 2,
    });
  };

  const handleExportCsv = () => {
    const csvLines = [
      result.columns.join(","),
      ...result.rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")),
    ].join("\n");
    const blob = new Blob([csvLines], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "catdb_export.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleScanErd = async () => {
    const graph = await tutudevApi.scanErdAndModels(selected?.file_path, laravelDir);
    setErdGraph(graph);
    setErdStatus(
      `Terdeteksi ${graph.tables.length} tabel & ${graph.relations.length} relasi (termasuk Eloquent Models).`,
    );
  };

  const handleExportXlsx = async () => {
    const graph = erdGraph ?? (await tutudevApi.scanErdAndModels(selected?.file_path, laravelDir));
    setErdGraph(graph);
    const msg = await tutudevApi.exportErdXlsx(graph, xlsxPath);
    setErdStatus(msg);
  };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "250px 1fr", gap: 16 }}>
      <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div className="font-pixel" style={{ fontSize: 13, color: "var(--accent)" }}>
          CONNECTIONS
        </div>
        {connections.map((conn) => (
          <button
            key={conn.id}
            className={`pixel-btn ${conn.id === selectedId ? "primary" : ""}`}
            style={{ justifyContent: "flex-start", flexDirection: "column", alignItems: "flex-start", gap: 2 }}
            onClick={() => setSelectedId(conn.id)}
          >
            <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <Database size={13} /> {conn.name}
            </span>
            <span style={{ fontSize: 11, opacity: 0.8, fontWeight: 400 }}>
              {conn.driver.toUpperCase()} · {conn.database}
            </span>
          </button>
        ))}

        <div style={{ borderTop: "1.5px solid var(--border-pixel)", marginTop: 8, paddingTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
          <button
            className={`pixel-btn ${subTab === "query" ? "primary" : ""}`}
            onClick={() => setSubTab("query")}
          >
            <Play size={13} /> SQL Runner
          </button>
          <button
            className={`pixel-btn ${subTab === "erd" ? "primary" : ""}`}
            onClick={() => {
              setSubTab("erd");
              if (!erdGraph) handleScanErd();
            }}
          >
            <GitFork size={13} /> CatERD &amp; Excel (.xlsx)
          </button>
        </div>
      </div>

      {subTab === "query" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <span className="font-pixel" style={{ fontSize: 13 }}>
                CATDB EXPLORER · {selected?.name}
              </span>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="pixel-btn primary" onClick={handleRun}>
                  <Play size={13} /> Run Query
                </button>
                <button className="pixel-btn" onClick={handleExportCsv}>
                  <Download size={13} /> Export CSV
                </button>
              </div>
            </div>
            <textarea
              className="pixel-input font-mono"
              rows={4}
              value={sql}
              onChange={(e) => setSql(e.target.value)}
              style={{ width: "100%", resize: "vertical" }}
            />
          </div>

          <div className="pixel-card" style={{ overflowX: "auto" }}>
            <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 8 }}>
              {result.rows.length} baris ditampilkan · {result.elapsed_ms} ms
            </div>
            <table className="table-clean">
              <thead>
                <tr>
                  {result.columns.map((col) => (
                    <th key={col}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row, idx) => (
                  <tr key={idx}>
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="font-mono">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <div>
                <div className="font-pixel" style={{ fontSize: 13, color: "var(--accent)" }}>
                  CATERD · HYBRID DB + LARAVEL MODEL PARSER
                </div>
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  Scan relasi dari `app/Models/*.php` meski database tidak punya Foreign Key fisik, lalu export ke Excel (1 sheet per tabel).
                </div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="pixel-btn" onClick={handleScanErd}>
                  <Sparkles size={13} /> Scan Relasi
                </button>
                <button className="pixel-btn primary" onClick={handleExportXlsx}>
                  <FileSpreadsheet size={13} /> Export .xlsx (Per Table)
                </button>
              </div>
            </div>

            <div className="grid-2">
              <label style={{ fontSize: 12, display: "flex", flexDirection: "column", gap: 4 }}>
                Folder Project Laravel (`app/Models`):
                <input className="pixel-input font-mono" value={laravelDir} onChange={(e) => setLaravelDir(e.target.value)} />
              </label>
              <label style={{ fontSize: 12, display: "flex", flexDirection: "column", gap: 4 }}>
                Output File Excel (`.xlsx`):
                <input className="pixel-input font-mono" value={xlsxPath} onChange={(e) => setXlsxPath(e.target.value)} />
              </label>
            </div>
            {erdStatus && <div className="badge ok">{erdStatus}</div>}
          </div>

          {erdGraph && (
            <div className="grid-2">
              <div className="pixel-card">
                <div className="font-pixel" style={{ fontSize: 12.5, marginBottom: 8 }}>
                  SHEET YANG AKAN DIBUAT ({erdGraph.tables.length + 1} SHEETS)
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div className="badge accent">Sheet 1: Overview &amp; Relations</div>
                  {erdGraph.tables.map((t, i) => (
                    <div key={t.name} style={{ display: "flex", justifyContent: "space-between", padding: "6px 8px", background: "var(--bg-elevated)", borderRadius: 6 }}>
                      <span className="font-mono" style={{ fontWeight: 600 }}>Sheet {i + 2}: {t.name}</span>
                      <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{t.columns.length} kolom · {t.row_count} rows</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pixel-card">
                <div className="font-pixel" style={{ fontSize: 12.5, marginBottom: 8 }}>
                  RELASI TERDETEKSI ({erdGraph.relations.length})
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {erdGraph.relations.map((r, i) => (
                    <div key={i} style={{ padding: "7px 9px", background: "var(--bg-elevated)", borderRadius: 6, fontSize: 12.5 }}>
                      <span className="font-mono" style={{ fontWeight: 600 }}>
                        {r.from_table}.{r.from_column}
                      </span>{" "}
                      <span className="badge accent">{r.cardinality}</span>{" "}
                      <span className="font-mono" style={{ fontWeight: 600 }}>
                        {r.to_table}.{r.to_column}
                      </span>
                      <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 3 }}>
                        Sumber: {r.source === "eloquent_model" ? `Eloquent (${r.method_name}())` : r.source}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
