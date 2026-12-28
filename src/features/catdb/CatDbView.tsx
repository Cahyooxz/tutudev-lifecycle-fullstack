import React, { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Filter,
  GitFork,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Table2,
  Trash2,
  Wifi,
  X,
} from "lucide-react";
import { DbConnectionConfig, ErdGraph, ProjectItem, QueryResult, tutudevApi } from "../../shared/api/tutudevApi";

interface Props {
  connections: DbConnectionConfig[];
  projects?: ProjectItem[];
  onSaveConnections: (connections: DbConnectionConfig[]) => void;
}

type FilterOp =
  | "="
  | "!="
  | "<"
  | "<="
  | ">"
  | ">="
  | "contains"
  | "does not contain"
  | "begins with"
  | "ends with"
  | "is null"
  | "is not null"
  | "is empty"
  | "is not empty";

const FILTER_OPS: FilterOp[] = [
  "=",
  "!=",
  "<",
  "<=",
  ">",
  ">=",
  "contains",
  "does not contain",
  "begins with",
  "ends with",
  "is null",
  "is not null",
  "is empty",
  "is not empty",
];

interface FilterRule {
  id: string;
  enabled: boolean;
  column: string;
  op: FilterOp;
  value: string;
}

interface TableTab {
  id: string;
  connection: DbConnectionConfig;
  database: string;
  table: string;
  filters: FilterRule[];
  showFilter: boolean;
  sql: string;
  result: QueryResult | null;
  error: string;
  loading: boolean;
}

const DEFAULT_PORT: Record<DbConnectionConfig["driver"], number> = {
  postgres: 5432,
  mysql: 3306,
  sqlite: 0,
};

function quoteIdent(driver: DbConnectionConfig["driver"], ident: string): string {
  return driver === "mysql" ? `\`${ident.replace(/`/g, "``")}\`` : `"${ident.replace(/"/g, '""')}"`;
}

function escapeSqlStr(val: string): string {
  return val.replace(/'/g, "''");
}

function buildSelectSql(
  driver: DbConnectionConfig["driver"],
  database: string,
  table: string,
  filters: FilterRule[],
): string {
  const qTable =
    driver === "mysql" && database
      ? `${quoteIdent(driver, database)}.${quoteIdent(driver, table)}`
      : quoteIdent(driver, table);

  const clauses = filters
    .filter((f) => f.enabled && f.column.trim())
    .map((f) => {
      const col = quoteIdent(driver, f.column);
      const val = escapeSqlStr(f.value);
      switch (f.op) {
        case "is null":
          return `${col} IS NULL`;
        case "is not null":
          return `${col} IS NOT NULL`;
        case "is empty":
          return `${col} = ''`;
        case "is not empty":
          return `${col} <> ''`;
        case "contains":
          return `${col} LIKE '%${val}%'`;
        case "does not contain":
          return `${col} NOT LIKE '%${val}%'`;
        case "begins with":
          return `${col} LIKE '${val}%'`;
        case "ends with":
          return `${col} LIKE '%${val}'`;
        default:
          return `${col} ${f.op} '${val}'`;
      }
    });

  const where = clauses.length > 0 ? ` WHERE ${clauses.join(" AND ")}` : "";
  return `SELECT * FROM ${qTable}${where} LIMIT 1000;`;
}

export const CatDbView: React.FC<Props> = ({ connections, projects = [], onSaveConnections }) => {
  const [selectedId, setSelectedId] = useState(connections[0]?.id ?? "");
  const [mode, setMode] = useState<"browser" | "query" | "erd">("browser");

  // Navicat tree state
  const [expandedConns, setExpandedConns] = useState<Record<string, boolean>>({});
  const [connDbs, setConnDbs] = useState<Record<string, string[]>>({});
  const [expandedDbs, setExpandedDbs] = useState<Record<string, boolean>>({});
  const [dbTables, setDbTables] = useState<Record<string, string[]>>({});
  const [treeError, setTreeError] = useState("");

  // Table tabs (Navicat-style)
  const [tableTabs, setTableTabs] = useState<TableTab[]>([]);
  const [activeTableTabId, setActiveTableTabId] = useState<string>("");

  // Raw SQL Query state
  const [sql, setSql] = useState("SELECT version();");
  const [queryResult, setQueryResult] = useState<QueryResult | null>(null);
  const [queryError, setQueryError] = useState("");
  const [queryRunning, setQueryRunning] = useState(false);

  // Add / Edit Connection form
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingConnId, setEditingConnId] = useState<string | null>(null);
  const [testStatus, setTestStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [testingConn, setTestingConn] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDriver, setNewDriver] = useState<DbConnectionConfig["driver"]>("mysql");
  const [newHost, setNewHost] = useState("127.0.0.1");
  const [newPort, setNewPort] = useState("3306");
  const [newDatabase, setNewDatabase] = useState("");
  const [newUsername, setNewUsername] = useState("root");
  const [newPassword, setNewPassword] = useState("");
  const [newFilePath, setNewFilePath] = useState("");

  // CatERD state
  const [laravelDir, setLaravelDir] = useState("C:\\laragon\\www\\bws");
  const [xlsxPath, setXlsxPath] = useState("C:\\laragon\\www\\db_dictionary.xlsx");
  const [erdGraph, setErdGraph] = useState<ErdGraph | null>(null);
  const [erdStatus, setErdStatus] = useState("");

  const selected = connections.find((c) => c.id === selectedId) ?? connections[0];
  const activeTab = tableTabs.find((t) => t.id === activeTableTabId) ?? tableTabs[0];

  const toggleConnection = async (conn: DbConnectionConfig) => {
    setSelectedId(conn.id);
    const nextOpen = !expandedConns[conn.id];
    setExpandedConns((prev) => ({ ...prev, [conn.id]: nextOpen }));
    if (nextOpen && !connDbs[conn.id]) {
      setTreeError("");
      try {
        const dbs = await tutudevApi.dbListDatabases(conn);
        setConnDbs((prev) => ({ ...prev, [conn.id]: dbs }));
      } catch (err) {
        setTreeError(`${conn.name}: ${String(err)}`);
      }
    }
  };

  const toggleDatabase = async (conn: DbConnectionConfig, dbName: string) => {
    const key = `${conn.id}::${dbName}`;
    const nextOpen = !expandedDbs[key];
    setExpandedDbs((prev) => ({ ...prev, [key]: nextOpen }));
    if (nextOpen && !dbTables[key]) {
      setTreeError("");
      try {
        const tables = await tutudevApi.dbListTables(conn, dbName);
        setDbTables((prev) => ({ ...prev, [key]: tables }));
      } catch (err) {
        setTreeError(`${dbName}: ${String(err)}`);
      }
    }
  };

  const executeTableTab = async (tab: TableTab, customFilters?: FilterRule[]) => {
    const filters = customFilters ?? tab.filters;
    const builtSql = buildSelectSql(tab.connection.driver, tab.database, tab.table, filters);
    setTableTabs((prev) =>
      prev.map((t) =>
        t.id === tab.id ? { ...t, filters, sql: builtSql, loading: true, error: "" } : t,
      ),
    );
    try {
      const connForDb: DbConnectionConfig = { ...tab.connection, database: tab.database };
      const res = await tutudevApi.dbRunQuery(connForDb, builtSql, 1000);
      setTableTabs((prev) =>
        prev.map((t) => (t.id === tab.id ? { ...t, result: res, loading: false } : t)),
      );
    } catch (err) {
      setTableTabs((prev) =>
        prev.map((t) => (t.id === tab.id ? { ...t, error: String(err), loading: false } : t)),
      );
    }
  };

  const openTableTab = (conn: DbConnectionConfig, dbName: string, tableName: string) => {
    setMode("browser");
    const tabId = `${conn.id}::${dbName}::${tableName}`;
    const existing = tableTabs.find((t) => t.id === tabId);
    if (existing) {
      setActiveTableTabId(existing.id);
      return;
    }
    const initialSql = buildSelectSql(conn.driver, dbName, tableName, []);
    const newTab: TableTab = {
      id: tabId,
      connection: conn,
      database: dbName,
      table: tableName,
      filters: [{ id: `f-${Date.now()}`, enabled: false, column: "", op: "=", value: "" }],
      showFilter: true,
      sql: initialSql,
      result: null,
      error: "",
      loading: true,
    };
    setTableTabs((prev) => [...prev, newTab]);
    setActiveTableTabId(tabId);
    executeTableTab(newTab);
  };

  const handleRunRawQuery = async () => {
    if (!selected) {
      setQueryError("Pilih atau tambahkan koneksi database terlebih dahulu.");
      return;
    }
    setQueryRunning(true);
    setQueryError("");
    try {
      const res = await tutudevApi.dbRunQuery(selected, sql, 1000);
      setQueryResult(res);
    } catch (err) {
      setQueryError(String(err));
    } finally {
      setQueryRunning(false);
    }
  };

  const buildFormConn = (): DbConnectionConfig => ({
    id: editingConnId ?? `db-${Date.now()}`,
    name: newName.trim() || "New Connection",
    driver: newDriver,
    host: newDriver === "sqlite" ? "" : newHost.trim() || "127.0.0.1",
    port: newDriver === "sqlite" ? 0 : Number(newPort) || DEFAULT_PORT[newDriver],
    database:
      newDriver === "sqlite"
        ? newFilePath.split(/[\\/]/).pop() || "sqlite.db"
        : newDatabase.trim(),
    username: newDriver === "sqlite" ? "" : newUsername.trim(),
    password: newPassword || undefined,
    file_path: newDriver === "sqlite" ? newFilePath.trim() : undefined,
  });

  const handleTestConnection = async () => {
    setTestingConn(true);
    setTestStatus(null);
    const started = performance.now();
    try {
      const dbs = await tutudevApi.dbListDatabases(buildFormConn());
      const ms = Math.round(performance.now() - started);
      setTestStatus({ ok: true, msg: `Terhubung! (${dbs.length} database, ${ms} ms)` });
    } catch (err) {
      setTestStatus({ ok: false, msg: String(err) });
    } finally {
      setTestingConn(false);
    }
  };

  const handleSaveConnection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    if (newDriver === "sqlite" && !newFilePath.trim()) return;

    const conn = buildFormConn();
    const updated = editingConnId
      ? connections.map((c) => (c.id === editingConnId ? conn : c))
      : [...connections, conn];

    onSaveConnections(updated);
    setSelectedId(conn.id);
    setShowAddForm(false);
    setEditingConnId(null);
    setTestStatus(null);
    setNewName("");
    setNewDatabase("");
    setNewPassword("");
    setNewFilePath("");
  };

  const startEditConnection = (conn: DbConnectionConfig) => {
    setEditingConnId(conn.id);
    setNewName(conn.name);
    setNewDriver(conn.driver);
    setNewHost(conn.host || "127.0.0.1");
    setNewPort(String(conn.port || DEFAULT_PORT[conn.driver]));
    setNewDatabase(conn.database || "");
    setNewUsername(conn.username || "");
    setNewPassword(conn.password || "");
    setNewFilePath(conn.file_path || "");
    setTestStatus(null);
    setShowAddForm(true);
  };

  const handleDeleteConnection = (id: string) => {
    const updated = connections.filter((c) => c.id !== id);
    onSaveConnections(updated);
    if (selectedId === id) {
      setSelectedId(updated[0]?.id ?? "");
    }
  };

  const exportCsv = (res: QueryResult | null, filename = "catdb_export.csv") => {
    if (!res) return;
    const csvLines = [
      res.columns.join(","),
      ...res.rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")),
    ].join("\n");
    const blob = new Blob([csvLines], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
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
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Navicat-style Top Ribbon */}
      <div className="pixel-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, padding: "10px 14px" }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            className="pixel-btn primary"
            onClick={() => {
              setEditingConnId(null);
              setTestStatus(null);
              setShowAddForm((v) => !v);
            }}
          >
            <Plus size={14} /> Connection
          </button>
          <button
            className={`pixel-btn ${mode === "browser" ? "primary" : ""}`}
            onClick={() => setMode("browser")}
          >
            <Table2 size={14} /> Table Browser
          </button>
          <button
            className={`pixel-btn ${mode === "query" ? "primary" : ""}`}
            onClick={() => setMode("query")}
          >
            <Play size={14} /> New Query
          </button>
          <button
            className={`pixel-btn ${mode === "erd" ? "primary" : ""}`}
            onClick={() => {
              setMode("erd");
              if (!erdGraph) handleScanErd();
            }}
          >
            <GitFork size={14} /> CatERD &amp; Excel
          </button>
        </div>
        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
          Active: <strong>{selected ? `${selected.name} (${selected.host || selected.file_path})` : "-"}</strong>
        </span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "280px 1fr", gap: 14, alignItems: "start" }}>
        {/* Left Navicat Tree */}
        <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: "74vh", overflowY: "auto" }}>
          <div className="font-pixel" style={{ fontSize: 12.5, color: "var(--accent)" }}>
            CONNECTIONS TREE
          </div>

          {showAddForm && (
            <form
              onSubmit={handleSaveConnection}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 6,
                padding: 8,
                borderRadius: 6,
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-pixel)",
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent)" }}>
                {editingConnId ? "EDIT CONNECTION" : "NEW CONNECTION"}
              </div>
              {!editingConnId && projects.length > 0 && (
                <select
                  className="pixel-select"
                  defaultValue=""
                  onChange={async (e) => {
                    const projPath = e.target.value;
                    if (!projPath) return;
                    try {
                      const imported = await tutudevApi.dbImportFromEnv(projPath);
                      setNewName(imported.name);
                      setNewDriver(imported.driver);
                      setNewHost(imported.host);
                      setNewPort(String(imported.port));
                      setNewDatabase(imported.database);
                      setNewUsername(imported.username);
                      setNewPassword(imported.password ?? "");
                      setNewFilePath(imported.file_path ?? "");
                      setTestStatus({ ok: true, msg: `Berhasil baca .env dari ${imported.name}` });
                    } catch (err) {
                      setTestStatus({ ok: false, msg: String(err) });
                    }
                  }}
                >
                  <option value="">-- Import dari .env Project --</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.path}>
                      {p.name} (.env)
                    </option>
                  ))}
                </select>
              )}
              <input
                className="pixel-input"
                placeholder="Nama (mis. localhost_3306)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
              />
              <select
                className="pixel-select"
                value={newDriver}
                onChange={(e) => {
                  const drv = e.target.value as DbConnectionConfig["driver"];
                  setNewDriver(drv);
                  setNewPort(String(DEFAULT_PORT[drv]));
                  if (drv === "mysql") setNewUsername("root");
                  if (drv === "postgres") setNewUsername("postgres");
                }}
              >
                <option value="mysql">MySQL / MariaDB</option>
                <option value="postgres">PostgreSQL</option>
                <option value="sqlite">SQLite (.sqlite)</option>
              </select>
              {newDriver === "sqlite" ? (
                <input
                  className="pixel-input font-mono"
                  placeholder="Path file .sqlite"
                  value={newFilePath}
                  onChange={(e) => setNewFilePath(e.target.value)}
                  required
                />
              ) : (
                <>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 70px", gap: 6 }}>
                    <input className="pixel-input font-mono" placeholder="Host" value={newHost} onChange={(e) => setNewHost(e.target.value)} />
                    <input className="pixel-input font-mono" placeholder="Port" value={newPort} onChange={(e) => setNewPort(e.target.value)} />
                  </div>
                  <input className="pixel-input font-mono" placeholder="Default DB (opsional)" value={newDatabase} onChange={(e) => setNewDatabase(e.target.value)} />
                  <input className="pixel-input font-mono" placeholder="Username" value={newUsername} onChange={(e) => setNewUsername(e.target.value)} />
                  <input className="pixel-input font-mono" type="password" placeholder="Password (opsional)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                </>
              )}
              {testStatus && (
                <div
                  style={{
                    fontSize: 11,
                    padding: "5px 7px",
                    borderRadius: 5,
                    color: testStatus.ok ? "#86efac" : "#fca5a5",
                    background: testStatus.ok ? "rgba(34,197,94,0.12)" : "rgba(239,68,68,0.12)",
                  }}
                >
                  {testStatus.msg}
                </div>
              )}
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="pixel-btn"
                  style={{ fontSize: 11 }}
                  disabled={testingConn}
                  onClick={handleTestConnection}
                >
                  <Wifi size={11} /> {testingConn ? "Testing..." : "Test"}
                </button>
                <button type="submit" className="pixel-btn primary" style={{ flex: 1, fontSize: 11 }}>
                  {editingConnId ? "Update" : "Simpan"}
                </button>
                <button
                  type="button"
                  className="pixel-btn"
                  style={{ fontSize: 11 }}
                  onClick={() => {
                    setShowAddForm(false);
                    setEditingConnId(null);
                    setTestStatus(null);
                  }}
                >
                  Batal
                </button>
              </div>
            </form>
          )}

          {treeError && (
            <div style={{ fontSize: 11.5, color: "#fca5a5", background: "rgba(239,68,68,0.12)", padding: "6px 8px", borderRadius: 6 }}>
              {treeError}
            </div>
          )}

          {connections.map((conn) => {
            const isExpanded = !!expandedConns[conn.id];
            const dbs = connDbs[conn.id] ?? [];
            return (
              <div key={conn.id} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                  <button
                    className={`pixel-btn ${conn.id === selected?.id ? "primary" : ""}`}
                    style={{ flex: 1, justifyContent: "flex-start", padding: "6px 8px", fontSize: 12.5, gap: 6 }}
                    onClick={() => toggleConnection(conn)}
                  >
                    {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    <span
                      className="font-mono"
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        padding: "1px 5px",
                        borderRadius: 4,
                        background:
                          conn.driver === "postgres"
                            ? "rgba(56,189,248,0.18)"
                            : conn.driver === "mysql"
                              ? "rgba(251,146,60,0.2)"
                              : "rgba(74,222,128,0.18)",
                        color:
                          conn.driver === "postgres"
                            ? "#38bdf8"
                            : conn.driver === "mysql"
                              ? "#fb923c"
                              : "#4ade80",
                      }}
                    >
                      {conn.driver === "postgres" ? "PG" : conn.driver === "mysql" ? "MY" : "SL"}
                    </span>
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{conn.name}</span>
                  </button>
                  <button
                    className="pixel-btn"
                    style={{ padding: "6px 7px" }}
                    title="Edit koneksi"
                    onClick={() => startEditConnection(conn)}
                  >
                    <Pencil size={12} />
                  </button>
                  <button
                    className="pixel-btn"
                    style={{ padding: "6px 7px" }}
                    title="Hapus koneksi"
                    onClick={() => handleDeleteConnection(conn.id)}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>

                {isExpanded && (
                  <div style={{ paddingLeft: 14, display: "flex", flexDirection: "column", gap: 3 }}>
                    {dbs.map((dbName) => {
                      const dbKey = `${conn.id}::${dbName}`;
                      const dbOpen = !!expandedDbs[dbKey];
                      const tables = dbTables[dbKey] ?? [];
                      return (
                        <div key={dbKey} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          <button
                            className="pixel-btn"
                            style={{ justifyContent: "flex-start", padding: "4px 8px", fontSize: 12 }}
                            onClick={() => toggleDatabase(conn, dbName)}
                          >
                            {dbOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                            <span className="font-mono">{dbName}</span>
                          </button>

                          {dbOpen && (
                            <div style={{ paddingLeft: 16, display: "flex", flexDirection: "column", gap: 2 }}>
                              {tables.map((tbl) => (
                                <button
                                  key={tbl}
                                  className={`pixel-btn ${activeTab?.id === `${conn.id}::${dbName}::${tbl}` ? "primary" : ""}`}
                                  style={{ justifyContent: "flex-start", padding: "3px 8px", fontSize: 11.5 }}
                                  onClick={() => openTableTab(conn, dbName, tbl)}
                                >
                                  <Table2 size={11} />
                                  <span className="font-mono">{tbl}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Right Workspace */}
        {mode === "browser" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {tableTabs.length > 0 && (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {tableTabs.map((tab) => (
                  <div key={tab.id} style={{ display: "flex", alignItems: "center" }}>
                    <button
                      className={`pixel-btn ${tab.id === activeTab?.id ? "primary" : ""}`}
                      style={{ padding: "5px 10px", fontSize: 12, gap: 6 }}
                      onClick={() => setActiveTableTabId(tab.id)}
                    >
                      <Table2 size={12} />
                      <span>{tab.table} @{tab.database}</span>
                      <span
                        onClick={(e) => {
                          e.stopPropagation();
                          setTableTabs((prev) => prev.filter((t) => t.id !== tab.id));
                        }}
                        style={{ opacity: 0.75, marginLeft: 4 }}
                      >
                        <X size={12} />
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            )}

            {activeTab ? (
              <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <button
                      className={`pixel-btn ${activeTab.showFilter ? "primary" : ""}`}
                      style={{ padding: "5px 10px", fontSize: 12 }}
                      onClick={() =>
                        setTableTabs((prev) =>
                          prev.map((t) => (t.id === activeTab.id ? { ...t, showFilter: !t.showFilter } : t)),
                        )
                      }
                    >
                      <Filter size={13} /> Filter
                    </button>
                    <button
                      className="pixel-btn primary"
                      style={{ padding: "5px 10px", fontSize: 12 }}
                      onClick={() => executeTableTab(activeTab)}
                      disabled={activeTab.loading}
                    >
                      <Play size={13} /> {activeTab.loading ? "Loading..." : "Apply / Refresh"}
                    </button>
                  </div>
                  <button
                    className="pixel-btn"
                    style={{ padding: "5px 10px", fontSize: 12 }}
                    onClick={() => exportCsv(activeTab.result, `${activeTab.table}.csv`)}
                    disabled={!activeTab.result}
                  >
                    <Download size={13} /> Export CSV
                  </button>
                </div>

                {/* Navicat-style Visual Filter Builder */}
                {activeTab.showFilter && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: 10, borderRadius: 6, background: "var(--bg-elevated)", border: "1px solid var(--border-pixel)" }}>
                    {activeTab.filters.map((rule, idx) => (
                      <div key={rule.id} style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                        <input
                          type="checkbox"
                          checked={rule.enabled}
                          onChange={(e) => {
                            const next = activeTab.filters.map((f) =>
                              f.id === rule.id ? { ...f, enabled: e.target.checked } : f,
                            );
                            setTableTabs((prev) =>
                              prev.map((t) => (t.id === activeTab.id ? { ...t, filters: next } : t)),
                            );
                          }}
                        />
                        <select
                          className="pixel-select font-mono"
                          style={{ minWidth: 140 }}
                          value={rule.column}
                          onChange={(e) => {
                            const next = activeTab.filters.map((f) =>
                              f.id === rule.id ? { ...f, column: e.target.value, enabled: true } : f,
                            );
                            setTableTabs((prev) =>
                              prev.map((t) => (t.id === activeTab.id ? { ...t, filters: next } : t)),
                            );
                          }}
                        >
                          <option value="">-- pilih kolom --</option>
                          {(activeTab.result?.columns ?? []).map((col) => (
                            <option key={col} value={col}>{col}</option>
                          ))}
                        </select>
                        <select
                          className="pixel-select font-mono"
                          value={rule.op}
                          onChange={(e) => {
                            const next = activeTab.filters.map((f) =>
                              f.id === rule.id ? { ...f, op: e.target.value as FilterOp } : f,
                            );
                            setTableTabs((prev) =>
                              prev.map((t) => (t.id === activeTab.id ? { ...t, filters: next } : t)),
                            );
                          }}
                        >
                          {FILTER_OPS.map((op) => (
                            <option key={op} value={op}>{op}</option>
                          ))}
                        </select>
                        {!["is null", "is not null", "is empty", "is not empty"].includes(rule.op) && (
                          <input
                            className="pixel-input font-mono"
                            style={{ flex: 1, minWidth: 140 }}
                            placeholder="Nilai..."
                            value={rule.value}
                            onChange={(e) => {
                              const next = activeTab.filters.map((f) =>
                                f.id === rule.id ? { ...f, value: e.target.value, enabled: true } : f,
                              );
                              setTableTabs((prev) =>
                                prev.map((t) => (t.id === activeTab.id ? { ...t, filters: next } : t)),
                              );
                            }}
                          />
                        )}
                        {idx === activeTab.filters.length - 1 && (
                          <button
                            className="pixel-btn"
                            style={{ padding: "4px 8px", fontSize: 11 }}
                            onClick={() => {
                              const next = [
                                ...activeTab.filters,
                                { id: `f-${Date.now()}`, enabled: false, column: "", op: "=" as FilterOp, value: "" },
                              ];
                              setTableTabs((prev) =>
                                prev.map((t) => (t.id === activeTab.id ? { ...t, filters: next } : t)),
                              );
                            }}
                          >
                            +
                          </button>
                        )}
                        {activeTab.filters.length > 1 && (
                          <button
                            className="pixel-btn"
                            style={{ padding: "4px 8px", fontSize: 11 }}
                            onClick={() => {
                              const next = activeTab.filters.filter((f) => f.id !== rule.id);
                              setTableTabs((prev) =>
                                prev.map((t) => (t.id === activeTab.id ? { ...t, filters: next } : t)),
                              );
                            }}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {activeTab.error && (
                  <div style={{ color: "#fca5a5", fontSize: 12.5, padding: "8px 10px", background: "rgba(239,68,68,0.12)", borderRadius: 6 }}>
                    {activeTab.error}
                  </div>
                )}

                <div style={{ overflowX: "auto", maxHeight: "50vh" }}>
                  {activeTab.result ? (
                    <table className="table-clean">
                      <thead>
                        <tr>
                          {activeTab.result.columns.map((col) => (
                            <th key={col}>{col}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {activeTab.result.rows.map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            title="Klik kanan untuk copy row sebagai JSON"
                            onContextMenu={(e) => {
                              e.preventDefault();
                              const obj: Record<string, string> = {};
                              activeTab.result?.columns.forEach((col, i) => {
                                obj[col] = row[i] ?? "";
                              });
                              navigator.clipboard.writeText(JSON.stringify(obj, null, 2));
                            }}
                          >
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className="font-mono"
                                onDoubleClick={() => navigator.clipboard.writeText(cell)}
                                title="Double-click untuk copy cell"
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                      {activeTab.loading ? "Mengambil data tabel..." : "Belum ada data."}
                    </div>
                  )}
                </div>

                {/* Bottom SQL status bar like Navicat */}
                <div className="font-mono" style={{ fontSize: 11.5, color: "var(--text-muted)", borderTop: "1px solid var(--border-pixel)", paddingTop: 6, display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{activeTab.sql}</span>
                  <span>{activeTab.result ? `${activeTab.result.rows.length} rows · ${activeTab.result.elapsed_ms} ms` : ""}</span>
                </div>
              </div>
            ) : (
              <div className="pixel-card" style={{ padding: 24, color: "var(--text-muted)", fontSize: 13 }}>
                Klik koneksi di panel kiri (mis. <strong>Laragon MySQL</strong> / <strong>Local PostgreSQL</strong>) untuk membuka daftar database &amp; tabel seperti Navicat, atau klik <strong>+ Connection</strong> untuk menambah server baru.
              </div>
            )}
          </div>
        )}

        {mode === "query" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <span className="font-pixel" style={{ fontSize: 13 }}>
                  SQL RUNNER · {selected ? `${selected.name} (${selected.driver})` : "No Connection"}
                </span>
                <div style={{ display: "flex", gap: 8 }}>
                  <button className="pixel-btn primary" onClick={handleRunRawQuery} disabled={queryRunning}>
                    <Play size={13} /> {queryRunning ? "Running..." : "Run Query"}
                  </button>
                  <button className="pixel-btn" onClick={() => exportCsv(queryResult)} disabled={!queryResult}>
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
              {queryError && (
                <div style={{ color: "#fca5a5", fontSize: 12.5, padding: "8px 10px", background: "rgba(239,68,68,0.12)", borderRadius: 6 }}>
                  {queryError}
                </div>
              )}
            </div>

            <div className="pixel-card" style={{ overflowX: "auto" }}>
              {queryResult ? (
                <>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 8 }}>
                    {queryResult.rows.length} baris ditampilkan · {queryResult.elapsed_ms} ms
                  </div>
                  <table className="table-clean">
                    <thead>
                      <tr>
                        {queryResult.columns.map((col) => (
                          <th key={col}>{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {queryResult.rows.map((row, idx) => (
                        <tr key={idx}>
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="font-mono">{cell}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              ) : (
                <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                  Klik <strong>Run Query</strong> untuk mengeksekusi SQL ke koneksi aktif.
                </div>
              )}
            </div>
          </div>
        )}

        {mode === "erd" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <div>
                  <div className="font-pixel" style={{ fontSize: 13, color: "var(--accent)" }}>
                    CATERD · HYBRID DB + LARAVEL MODEL PARSER
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    Scan relasi dari `app/Models/*.php` meski database tidak punya Foreign Key fisik, lalu export ke Excel.
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button className="pixel-btn" onClick={handleScanErd}>
                    <Sparkles size={13} /> Scan Relasi
                  </button>
                  <button className="pixel-btn primary" onClick={handleExportXlsx}>
                    <FileSpreadsheet size={13} /> Export .xlsx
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
                        <span className="font-mono" style={{ fontWeight: 600 }}>{r.from_table}.{r.from_column}</span>{" "}
                        <span className="badge accent">{r.cardinality}</span>{" "}
                        <span className="font-mono" style={{ fontWeight: 600 }}>{r.to_table}.{r.to_column}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
