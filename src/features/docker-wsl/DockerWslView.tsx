import React, { useState } from "react";
import { Container, Play, PowerOff, RefreshCw, Square } from "lucide-react";
import { DockerContainerInfo } from "../../shared/api/tutudevApi";

interface Props {
  containers: DockerContainerInfo[];
  onRefresh: () => void;
  onReclaimWsl: () => void;
  wslMessage: string;
}

export const DockerWslView: React.FC<Props> = ({
  containers,
  onRefresh,
  onReclaimWsl,
  wslMessage,
}) => {
  const [localStates, setLocalStates] = useState<Record<string, string>>({});

  const toggleState = (id: string, current: string) => {
    setLocalStates((prev) => ({
      ...prev,
      [id]: current === "running" ? "exited" : "running",
    }));
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="pixel-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <div className="font-pixel" style={{ fontSize: 14, color: "var(--accent)" }}>
            DOCKER ENGINE &amp; WSL2 MEMORY CONTROLLER
          </div>
          <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
            Kelola container langsung tanpa Docker Desktop GUI (hemat 2–4 GB RAM).
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="pixel-btn" onClick={onRefresh}>
            <RefreshCw size={14} /> Refresh
          </button>
          <button className="pixel-btn danger" onClick={onReclaimWsl}>
            <PowerOff size={14} /> wsl --shutdown
          </button>
        </div>
      </div>

      {wslMessage && <div className="badge accent">{wslMessage}</div>}

      <div className="pixel-card" style={{ overflowX: "auto" }}>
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
              const state = localStates[c.id] ?? c.state;
              const isRunning = state === "running";
              return (
                <tr key={c.id}>
                  <td style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 8 }}>
                    <Container size={15} color="var(--accent)" /> {c.name}
                  </td>
                  <td className="font-mono">{c.image}</td>
                  <td className="font-mono">{c.ports || "-"}</td>
                  <td>
                    <span className={`badge ${isRunning ? "ok" : "warn"}`}>
                      {isRunning ? "running" : "stopped"}
                    </span>
                  </td>
                  <td>
                    <button
                      className={`pixel-btn ${isRunning ? "danger" : "primary"}`}
                      style={{ padding: "5px 10px", fontSize: 12 }}
                      onClick={() => toggleState(c.id, state)}
                    >
                      {isRunning ? <Square size={12} /> : <Play size={12} />}
                      {isRunning ? "Stop" : "Start"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
