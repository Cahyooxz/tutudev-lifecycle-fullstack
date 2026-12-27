import React, { useState } from "react";
import { Database, Download, Play } from "lucide-react";
import { DbConnectionConfig, QueryResult } from "../../shared/api/tutudevApi";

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
  const [sql, setSql] = useState("SELECT id, name, stack, status FROM projects LIMIT 50;");
  const [result, setResult] = useState<QueryResult>(SAMPLE_RESULT);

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
      </div>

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
    </div>
  );
};
