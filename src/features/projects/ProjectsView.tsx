import React, { useState } from "react";
import { Code2, FolderSearch, Play } from "lucide-react";
import { ProjectItem } from "../../shared/api/tutudevApi";

interface Props {
  projectsRoot: string;
  projects: ProjectItem[];
  onScan: (root: string) => void;
  onRunStack: (projectId: string) => void;
  onOpenVscode: (path: string, profile: string) => void;
  lastAction: string;
}

export const ProjectsView: React.FC<Props> = ({
  projectsRoot,
  projects,
  onScan,
  onRunStack,
  onOpenVscode,
  lastAction,
}) => {
  const [rootInput, setRootInput] = useState(projectsRoot);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="pixel-card" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div className="font-pixel" style={{ fontSize: 14, color: "var(--accent)" }}>
            SMART PROJECT LAUNCHER
          </div>
          <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 2 }}>
            Klik Run Stack → TutuDev hanya menyalakan runtime &amp; DB yang dipakai project itu saja.
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flex: "1 1 320px", maxWidth: 480 }}>
          <input
            className="pixel-input"
            style={{ flex: 1 }}
            value={rootInput}
            onChange={(e) => setRootInput(e.target.value)}
            placeholder="C:\laragon\www atau D:\Projects"
          />
          <button className="pixel-btn primary" onClick={() => onScan(rootInput)}>
            <FolderSearch size={15} /> Scan Folder
          </button>
        </div>
      </div>

      {lastAction && <div className="badge accent">{lastAction}</div>}

      <div className="grid-2">
        {projects.map((proj) => (
          <div key={proj.id} className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{proj.name}</div>
                <div className="font-mono" style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 2 }}>
                  {proj.path}
                </div>
              </div>
              {proj.php_hint && <span className="badge accent">PHP {proj.php_hint}</span>}
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {proj.stacks.map((s) => (
                <span key={s} className="badge ok">{s}</span>
              ))}
              {proj.required_services.map((svc) => (
                <span key={svc} className="badge">{svc}</span>
              ))}
            </div>

            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              VS Code Profile: <strong style={{ color: "var(--text-main)" }}>{proj.vscode_profile}</strong>
              {proj.local_url ? ` · ${proj.local_url}` : ""}
            </div>

            <div style={{ display: "flex", gap: 8, marginTop: "auto", paddingTop: 4 }}>
              <button className="pixel-btn primary" style={{ flex: 1 }} onClick={() => onRunStack(proj.id)}>
                <Play size={14} /> Run Stack
              </button>
              <button
                className="pixel-btn"
                style={{ flex: 1 }}
                onClick={() => onOpenVscode(proj.path, proj.vscode_profile)}
              >
                <Code2 size={14} /> Open VS Code Lite
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
