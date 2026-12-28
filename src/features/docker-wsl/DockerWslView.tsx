import React, { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Container, FileText, Layers, Play, PowerOff, RefreshCw, RotateCw, Square, X } from "lucide-react";
import {
  ComposeProjectInfo,
  DockerContainerInfo,
  DockerEngineStatus,
  tutudevApi,
} from "../../shared/api/tutudevApi";

interface Props {
  containers: DockerContainerInfo[];
  dockerError?: string;
  onRefresh: () => void;
  onStartEngine: () => Promise<void>;
  onContainerAction: (containerId: string, action: "start" | "stop" | "restart") => Promise<void>;
  onReclaimWsl: () => void;
  wslMessage: string;
}

interface LogTarget {
  type: "container" | "compose" | "stream";
  idOrPath: string;
  label: string;
}

export const DockerWslView: React.FC<Props> = ({
  containers,
  dockerError,
  onRefresh,
  onStartEngine,
  onContainerAction,
  onReclaimWsl,
  wslMessage,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [engineBusy, setEngineBusy] = useState(false);
  const [engineStatus, setEngineStatus] = useState<DockerEngineStatus>({
    running: false,
    backend: "Checking...",
    version: "",
  });
  const [composeProjects, setComposeProjects] = useState<ComposeProjectInfo[]>([]);
  const [composeMsg, setComposeMsg] = useState("");
  const [busyCompose, setBusyCompose] = useState<string | null>(null);

  const [logTarget, setLogTarget] = useState<LogTarget | null>(null);
  const [logText, setLogText] = useState("");
  const [logLoading, setLogLoading] = useState(false);
  const [autoFollow, setAutoFollow] = useState(true);
  const logBoxRef = useRef<HTMLPreElement>(null);

  const refreshEngineStatus = () => {
    tutudevApi.dockerEngineStatus().then(setEngineStatus).catch(() => {});
  };

  useEffect(() => {
    refreshEngineStatus();
    tutudevApi.dockerListComposeProjects().then(setComposeProjects).catch(() => {});
  }, []);

  // Listen to real-time `docker compose` stdout/stderr events (StrictMode-safe)
  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    listen<string>("docker-compose-log", (event) => {
      setLogText((prev) => `${prev}${prev ? "\n" : ""}${event.payload}`);
    })
      .then((fn) => {
        if (disposed) {
          fn();
        } else {
          unlisten = fn;
        }
      })
      .catch(() => {});
    return () => {
      disposed = true;
      if (unlisten) unlisten();
    };
  }, []);

  useEffect(() => {
    if (logBoxRef.current && autoFollow) {
      logBoxRef.current.scrollTop = logBoxRef.current.scrollHeight;
    }
  }, [logText, autoFollow]);

  const fetchLogs = async (target: LogTarget) => {
    if (target.type === "stream") return;
    setLogLoading(true);
    try {
      const text =
        target.type === "container"
          ? await tutudevApi.dockerContainerLogs(target.idOrPath, 150)
          : await tutudevApi.dockerComposeLogs(target.idOrPath, 150);
      setLogText(text);
    } catch (err) {
      setLogText(`[Error mengambil log] ${String(err)}`);
    } finally {
      setLogLoading(false);
    }
  };

  useEffect(() => {
    if (!logTarget || logTarget.type === "stream" || !autoFollow) return;
    const timer = setInterval(() => {
      fetchLogs(logTarget);
    }, 3000);
    return () => clearInterval(timer);
  }, [logTarget, autoFollow]);

  const openLogs = (target: LogTarget) => {
    setLogTarget(target);
    if (target.type !== "stream") {
      fetchLogs(target);
    }
  };

  const handleAction = async (id: string, isRunning: boolean) => {
    setBusyId(id);
    try {
      await onContainerAction(id, isRunning ? "stop" : "start");
    } finally {
      setBusyId(null);
    }
  };

  const handleCompose = async (proj: ComposeProjectInfo, action: "up" | "down" | "restart") => {
    setBusyCompose(`${proj.path}:${action}`);
    setComposeMsg(`Menjalankan docker compose ${action} untuk ${proj.name}...`);
    setLogTarget({ type: "stream", idOrPath: proj.path, label: `Live Terminal: docker compose ${action} (${proj.name})` });
    setLogText(`$ cd ${proj.path} && docker compose ${action === "up" ? "up -d" : action}\n`);
    try {
      const msg = await tutudevApi.dockerComposeAction(proj.path, action);
      setComposeMsg(msg);
      setLogText((prev) => `${prev}\n[DONE] ${msg}`);
      onRefresh();
      refreshEngineStatus();
    } catch (err) {
      setComposeMsg(`Error (${proj.name}): ${String(err)}`);
      setLogText((prev) => `${prev}\n[ERROR] ${String(err)}`);
    } finally {
      setBusyCompose(null);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="pixel-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <div className="font-pixel" style={{ fontSize: 14, color: "var(--accent)" }}>
              DOCKER ENGINE &amp; WSL2 MEMORY CONTROLLER
            </div>
            <span className={`badge ${engineStatus.running ? "ok" : "warn"}`}>
              {engineStatus.running
                ? `● Active (${engineStatus.backend}${engineStatus.version ? ` v${engineStatus.version}` : ""})`
                : "● Engine Offline"}
            </span>
          </div>
          <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 4 }}>
            Kelola container &amp; docker-compose langsung di WSL2 tanpa Docker Desktop GUI (hemat 2–4 GB RAM).
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {engineStatus.running ? (
            <button
              className="pixel-btn danger"
              disabled={engineBusy}
              onClick={async () => {
                setEngineBusy(true);
                try {
                  const msg = await tutudevApi.dockerStopEngine();
                  setComposeMsg(msg);
                  refreshEngineStatus();
                  onRefresh();
                } finally {
                  setEngineBusy(false);
                }
              }}
            >
              <Square size={14} /> {engineBusy ? "Stopping..." : "Stop Engine"}
            </button>
          ) : (
            <button
              className="pixel-btn primary"
              disabled={engineBusy}
              onClick={async () => {
                setEngineBusy(true);
                try {
                  await onStartEngine();
                  refreshEngineStatus();
                } finally {
                  setEngineBusy(false);
                }
              }}
            >
              <Play size={14} /> {engineBusy ? "Starting..." : "Start Docker Engine"}
            </button>
          )}
          <button
            className="pixel-btn"
            onClick={() => {
              refreshEngineStatus();
              onRefresh();
            }}
          >
            <RefreshCw size={14} /> Refresh
          </button>
          <button
            className="pixel-btn danger"
            onClick={() => {
              onReclaimWsl();
              setTimeout(refreshEngineStatus, 1000);
            }}
          >
            <PowerOff size={14} /> wsl --shutdown
          </button>
        </div>
      </div>

      {dockerError && !engineStatus.running && (
        <div className="pixel-card" style={{ borderColor: "#ef4444", color: "#fca5a5", fontSize: 13 }}>
          <strong>Docker Daemon Offline:</strong> {dockerError}
        </div>
      )}

      {(wslMessage || composeMsg) && (
        <div className="badge accent" style={{ whiteSpace: "pre-wrap" }}>
          {composeMsg || wslMessage}
        </div>
      )}

      {/* Containers List */}
      <div className="pixel-card" style={{ overflowX: "auto" }}>
        <div className="font-pixel" style={{ fontSize: 12.5, color: "var(--accent)", marginBottom: 8 }}>
          CONTAINERS ({containers.length})
        </div>
        {containers.length === 0 ? (
          <div style={{ fontSize: 13, color: "var(--text-muted)", padding: 8 }}>
            {engineStatus.running
              ? "Docker Engine aktif, belum ada container di WSL2. Jalankan salah satu project Compose di bawah."
              : "Docker daemon belum berjalan. Klik 'Start Docker Engine' di atas."}
          </div>
        ) : (
          <table className="table-clean">
            <thead>
              <tr>
                <th>Container</th>
                <th>Image</th>
                <th>Ports</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {containers.map((c) => {
                const isRunning = c.state === "running";
                const isBusy = busyId === c.id;
                return (
                  <tr
                    key={c.id}
                    style={{
                      cursor: "pointer",
                      background: logTarget?.idOrPath === c.id ? "rgba(255, 138, 61, 0.1)" : undefined,
                    }}
                    title="Klik baris untuk melihat detail logs container"
                    onClick={() =>
                      openLogs({ type: "container", idOrPath: c.id, label: `Container: ${c.name}` })
                    }
                  >
                    <td style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 8 }}>
                      <Container size={15} color="var(--accent)" /> {c.name}
                    </td>
                    <td className="font-mono">{c.image}</td>
                    <td className="font-mono">{c.ports || "-"}</td>
                    <td>
                      <span className={`badge ${isRunning ? "ok" : "warn"}`}>
                        {c.status || c.state}
                      </span>
                    </td>
                    <td style={{ display: "flex", gap: 6 }} onClick={(e) => e.stopPropagation()}>
                      <button
                        className={`pixel-btn ${isRunning ? "danger" : "primary"}`}
                        style={{ padding: "5px 10px", fontSize: 12 }}
                        disabled={isBusy}
                        onClick={() => handleAction(c.id, isRunning)}
                      >
                        {isRunning ? <Square size={12} /> : <Play size={12} />}
                        {isBusy ? "Proses..." : isRunning ? "Stop" : "Start"}
                      </button>
                      <button
                        className="pixel-btn"
                        style={{ padding: "5px 10px", fontSize: 12 }}
                        onClick={() =>
                          openLogs({ type: "container", idOrPath: c.id, label: `Container: ${c.name}` })
                        }
                      >
                        <FileText size={12} /> Logs / Detail
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Live Terminal / Container Logs Panel */}
      {logTarget && (
        <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <div className="font-pixel" style={{ fontSize: 12.5, color: "var(--accent)" }}>
              {logTarget.label}
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={autoFollow}
                  onChange={(e) => setAutoFollow(e.target.checked)}
                />
                Auto-scroll / refresh
              </label>
              {logTarget.type !== "stream" && (
                <button
                  className="pixel-btn"
                  style={{ padding: "4px 9px", fontSize: 11.5 }}
                  disabled={logLoading}
                  onClick={() => fetchLogs(logTarget)}
                >
                  <RefreshCw size={12} /> {logLoading ? "Loading..." : "Refresh Logs"}
                </button>
              )}
              <button
                className="pixel-btn"
                style={{ padding: "4px 8px", fontSize: 11.5 }}
                onClick={() => setLogTarget(null)}
              >
                <X size={12} /> Tutup
              </button>
            </div>
          </div>
          <pre
            ref={logBoxRef}
            className="terminal-box font-mono"
            style={{
              maxHeight: 280,
              overflowY: "auto",
              margin: 0,
              fontSize: 11.5,
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {logText || "Menunggu output..."}
          </pre>
        </div>
      )}

      {/* Docker Compose Projects in WSL2 */}
      <div className="pixel-card" style={{ overflowX: "auto" }}>
        <div className="font-pixel" style={{ fontSize: 12.5, color: "var(--accent)", marginBottom: 8 }}>
          PROJECT DOCKER COMPOSE (JALANKAN TANPA DOCKER DESKTOP)
        </div>
        {composeProjects.length === 0 ? (
          <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
            Tidak ada `docker-compose.yml` ditemukan di folder project.
          </div>
        ) : (
          <table className="table-clean">
            <thead>
              <tr>
                <th>Project</th>
                <th>File</th>
                <th>Path</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {composeProjects.map((proj) => (
                <tr key={proj.path}>
                  <td style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                    <Layers size={14} color="var(--accent)" /> {proj.name}
                  </td>
                  <td className="font-mono">{proj.compose_file}</td>
                  <td className="font-mono" style={{ fontSize: 11.5 }}>{proj.path}</td>
                  <td style={{ display: "flex", gap: 6 }}>
                    <button
                      className="pixel-btn primary"
                      style={{ padding: "4px 9px", fontSize: 11.5 }}
                      disabled={busyCompose !== null}
                      onClick={() => handleCompose(proj, "up")}
                    >
                      <Play size={11} /> {busyCompose === `${proj.path}:up` ? "Starting..." : "Up -d"}
                    </button>
                    <button
                      className="pixel-btn"
                      style={{ padding: "4px 9px", fontSize: 11.5 }}
                      disabled={busyCompose !== null}
                      onClick={() => handleCompose(proj, "restart")}
                    >
                      <RotateCw size={11} /> Restart
                    </button>
                    <button
                      className="pixel-btn danger"
                      style={{ padding: "4px 9px", fontSize: 11.5 }}
                      disabled={busyCompose !== null}
                      onClick={() => handleCompose(proj, "down")}
                    >
                      <Square size={11} /> Down
                    </button>
                    <button
                      className="pixel-btn"
                      style={{ padding: "4px 9px", fontSize: 11.5 }}
                      onClick={() =>
                        openLogs({ type: "compose", idOrPath: proj.path, label: `Compose Logs: ${proj.name}` })
                      }
                    >
                      <FileText size={11} /> Logs
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
