import React from "react";
import { Cpu, Flame, Sparkles, Zap } from "lucide-react";
import { ProfileDefinition, SystemSnapshot } from "../../shared/api/tutudevApi";
import { PixelCatMascot } from "../../shared/ui/PixelCatMascot";

interface Props {
  snapshot: SystemSnapshot;
  profiles: ProfileDefinition[];
  activeProfile?: string;
  onApplyProfile: (id: string) => void;
  onFreeRam: () => void;
  statusMsg: string;
}

export const MarkasView: React.FC<Props> = ({
  snapshot,
  profiles,
  activeProfile,
  onApplyProfile,
  onFreeRam,
  statusMsg,
}) => {
  const usedGb = (snapshot.used_ram_mb / 1024).toFixed(1);
  const totalGb = (snapshot.total_ram_mb / 1024).toFixed(1);
  const devGb = (snapshot.heavy_dev_ram_mb / 1024).toFixed(2);
  const barColor =
    snapshot.ram_usage_percent >= 85
      ? "var(--danger)"
      : snapshot.ram_usage_percent >= 62
        ? "var(--warning)"
        : "var(--accent)";

  const moodLabel =
    snapshot.ram_usage_percent >= 85
      ? "Meong!! RAM hampir penuh, tepuk Tutu sekarang!"
      : snapshot.ram_usage_percent >= 62
        ? "Tutu mulai waspada — matikan service yang nganggur."
        : "Tutu santai & purring — RAM masih lega banget.";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="grid-2">
        <div className="pixel-card" style={{ display: "flex", gap: 16, alignItems: "center" }}>
          <PixelCatMascot ramPercent={snapshot.ram_usage_percent} size={84} />
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="font-pixel" style={{ fontSize: 14, color: "var(--accent)" }}>
                RAM GUARD · {snapshot.ram_usage_percent}%
              </span>
              <span className="badge">{usedGb} / {totalGb} GB</span>
            </div>
            <div className="pixel-bar-track">
              <div
                className="pixel-bar-fill"
                style={{ width: `${Math.min(100, snapshot.ram_usage_percent)}%`, background: barColor }}
              />
            </div>
            <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>{moodLabel}</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 2 }}>
              <button className="pixel-btn primary" onClick={onFreeRam}>
                <Sparkles size={15} />
                Tepuk Tutu (Free Up RAM)
              </button>
              <span className="badge">
                <Cpu size={13} /> CPU {snapshot.cpu_usage_percent}%
              </span>
              <span className="badge warn">Dev Stack: {devGb} GB</span>
            </div>
          </div>
        </div>

        <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="font-pixel" style={{ fontSize: 13 }}>QUICK PROFILES</span>
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              Nyalakan yang dipakai saja
            </span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: 8 }}>
            {profiles.map((p) => {
              const active = activeProfile === p.id;
              return (
                <button
                  key={p.id}
                  className={`pixel-btn ${active ? "primary" : ""}`}
                  style={{ flexDirection: "column", alignItems: "flex-start", padding: "10px 12px" }}
                  onClick={() => onApplyProfile(p.id)}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                    <Zap size={13} /> {p.name}
                  </span>
                  <span style={{ fontSize: 11, opacity: 0.8, fontWeight: 400, textAlign: "left" }}>
                    {p.service_ids.length} service aktif
                  </span>
                </button>
              );
            })}
          </div>
          {statusMsg && (
            <div className="badge accent" style={{ alignSelf: "flex-start" }}>
              {statusMsg}
            </div>
          )}
        </div>
      </div>

      <div className="pixel-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <span className="font-pixel" style={{ fontSize: 13, display: "flex", alignItems: "center", gap: 8 }}>
            <Flame size={15} color="var(--accent)" /> TOP MEMORY PROCESSES
          </span>
          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
            {snapshot.os_name} · {snapshot.host_name}
          </span>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="table-clean">
            <thead>
              <tr>
                <th>Process</th>
                <th>Kategori</th>
                <th>PID</th>
                <th>CPU</th>
                <th>RAM</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.top_processes.map((proc) => (
                <tr key={proc.pid}>
                  <td style={{ fontWeight: 600 }}>{proc.name}</td>
                  <td><span className="badge">{proc.category}</span></td>
                  <td className="font-mono">{proc.pid}</td>
                  <td className="font-mono">{proc.cpu_percent}%</td>
                  <td className="font-mono" style={{ color: proc.memory_mb > 800 ? "var(--warning)" : "var(--text-main)" }}>
                    {proc.memory_mb >= 1024
                      ? `${(proc.memory_mb / 1024).toFixed(2)} GB`
                      : `${proc.memory_mb.toFixed(0)} MB`}
                  </td>
                  <td>
                    <button
                      className="pixel-btn danger"
                      style={{ padding: "3px 8px", fontSize: 11.5 }}
                      onClick={async () => {
                        const { tutudevApi } = await import("../../shared/api/tutudevApi");
                        await tutudevApi.killProcessPid(proc.pid);
                      }}
                    >
                      Kill
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
