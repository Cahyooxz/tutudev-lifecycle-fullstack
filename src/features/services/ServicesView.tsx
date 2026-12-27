import React, { useState } from "react";
import { Play, Square, Terminal } from "lucide-react";
import {
  PhpExtensionToggle,
  PhpInstallation,
  ServiceDefinition,
  ServiceRuntimeStatus,
} from "../../shared/api/tutudevApi";

interface Props {
  services: ServiceDefinition[];
  statuses: ServiceRuntimeStatus[];
  phpVersions: PhpInstallation[];
  onSwitchPhp: (version: string) => void;
  onStartService: (id: string) => void;
  onStopService: (id: string) => void;
}

const DEFAULT_EXTS: PhpExtensionToggle[] = [
  { name: "pdo_pgsql", enabled: true, description: "Driver PostgreSQL" },
  { name: "pdo_mysql", enabled: true, description: "Driver MySQL" },
  { name: "redis", enabled: true, description: "Redis client" },
  { name: "gd", enabled: true, description: "Image GD" },
  { name: "opcache", enabled: true, description: "OPcache" },
  { name: "xdebug", enabled: false, description: "Debugger (berat)" },
];

export const ServicesView: React.FC<Props> = ({
  services,
  statuses,
  phpVersions,
  onSwitchPhp,
  onStartService,
  onStopService,
}) => {
  const activePhp = phpVersions.find((p) => p.active)?.version ?? phpVersions[0]?.version ?? "8.3.14";
  const [exts, setExts] = useState<PhpExtensionToggle[]>(DEFAULT_EXTS);
  const [logs, setLogs] = useState<string[]>([
    "[TutuDev] Service orchestrator siap. Maks 300 baris log per service.",
    `[PHP] Versi aktif: PHP ${activePhp}`,
  ]);

  const toggleExt = (name: string) => {
    setExts((prev) =>
      prev.map((e) => (e.name === name ? { ...e, enabled: !e.enabled } : e)),
    );
    setLogs((prev) => [...prev.slice(-40), `[php.ini] Toggle extension=${name}`]);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div>
            <div className="font-pixel" style={{ fontSize: 14, color: "var(--accent)" }}>
              PHP VERSION SWITCHER (LARAGON STYLE)
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              Ganti versi PHP &amp; toggle ekstensi php.ini tanpa restart Windows.
            </div>
          </div>
          <select
            className="pixel-select"
            value={activePhp}
            onChange={(e) => {
              onSwitchPhp(e.target.value);
              setLogs((prev) => [...prev, `[PHP] Switched active runtime -> PHP ${e.target.value}`]);
            }}
          >
            {phpVersions.map((p) => (
              <option key={p.version} value={p.version}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {exts.map((ext) => (
            <button
              key={ext.name}
              className={`pixel-btn ${ext.enabled ? "success" : ""}`}
              style={{ padding: "5px 10px", fontSize: 12 }}
              onClick={() => toggleExt(ext.name)}
              title={ext.description}
            >
              {ext.enabled ? "✓" : "○"} {ext.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid-2">
        <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="font-pixel" style={{ fontSize: 13 }}>RUNTIME &amp; DATABASE SERVICES</div>
          {services.map((svc) => {
            const st = statuses.find((s) => s.id === svc.id);
            const running = st?.running ?? false;
            return (
              <div
                key={svc.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "9px 10px",
                  borderRadius: 6,
                  background: "var(--bg-elevated)",
                  border: "1.5px solid var(--border-pixel)",
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>{svc.name}</div>
                  <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                    Port {svc.port ?? "-"} · {running ? `PID ${st?.pid} (${st?.memory_mb ?? 0} MB)` : "Stopped (0 MB)"}
                  </div>
                </div>
                {running ? (
                  <button
                    className="pixel-btn danger"
                    onClick={() => {
                      onStopService(svc.id);
                      setLogs((prev) => [...prev, `[STOP] ${svc.name} dimatikan (0 MB RAM)`]);
                    }}
                  >
                    <Square size={13} /> Stop
                  </button>
                ) : (
                  <button
                    className="pixel-btn primary"
                    onClick={() => {
                      onStartService(svc.id);
                      setLogs((prev) => [...prev, `[START] ${svc.name} dijalankan...`]);
                    }}
                  >
                    <Play size={13} /> Start
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="font-pixel" style={{ fontSize: 13, display: "flex", alignItems: "center", gap: 6 }}>
              <Terminal size={14} color="var(--accent)" /> BOUNDED LIVE LOGS
            </span>
            <button className="pixel-btn" style={{ padding: "4px 9px", fontSize: 11.5 }} onClick={() => setLogs([])}>
              Clear
            </button>
          </div>
          <div className="terminal-box" style={{ flex: 1, minHeight: 260 }}>
            {logs.length === 0 ? (
              <span style={{ color: "#64748b" }}>Belum ada log...</span>
            ) : (
              logs.map((l, idx) => <div key={idx}>{l}</div>)
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
