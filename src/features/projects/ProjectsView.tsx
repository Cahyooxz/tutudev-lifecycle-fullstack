import React, { useEffect, useState } from "react";
import { Code2, FolderSearch, GitBranch, GitPullRequest, Play } from "lucide-react";
import { GitRepoStatus, ProjectItem, tutudevApi } from "../../shared/api/tutudevApi";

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
  const [gitMap, setGitMap] = useState<Record<string, GitRepoStatus>>({});
  const [gitMsg, setGitMsg] = useState("");

  useEffect(() => {
    let cancelled = false;
    const loadGitBatch = async () => {
      const queue = [...projects];
      const worker = async () => {
        while (queue.length > 0 && !cancelled) {
          const proj = queue.shift();
          if (!proj) break;
          try {
            const st = await tutudevApi.getGitStatus(proj.path);
            if (!cancelled) {
              setGitMap((prev) => ({ ...prev, [proj.id]: st }));
            }
          } catch {
            // ignore individual git status errors
          }
        }
      };
      await Promise.all([worker(), worker(), worker()]);
    };
    loadGitBatch();
    return () => {
      cancelled = true;
    };
  }, [projects]);

  const handleGitAction = async (proj: ProjectItem, action: "pull" | "stash") => {
    const res = await tutudevApi.runGitAction(proj.path, action);
    setGitMsg(`${proj.name}: ${res}`);
    const updated = await tutudevApi.getGitStatus(proj.path);
    setGitMap((prev) => ({ ...prev, [proj.id]: updated }));
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="pixel-card" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div className="font-pixel" style={{ fontSize: 14, color: "var(--accent)" }}>
            SMART PROJECT LAUNCHER + GIT RADAR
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

      {(gitMsg || lastAction) && <div className="badge accent">{gitMsg || lastAction}</div>}

      <div className="grid-2">
        {projects.map((proj) => {
          const git = gitMap[proj.id];
          return (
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

              {git && git.has_git && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "6px 9px",
                    borderRadius: 6,
                    background: "var(--bg-elevated)",
                    border: "1px solid var(--border-pixel)",
                    fontSize: 12,
                  }}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <GitBranch size={13} color="var(--accent)" />
                    <span className="font-mono">{git.summary}</span>
                  </span>
                  <div style={{ display: "flex", gap: 5 }}>
                    <button
                      className="pixel-btn"
                      style={{ padding: "3px 7px", fontSize: 11 }}
                      onClick={() => handleGitAction(proj, "pull")}
                    >
                      <GitPullRequest size={11} /> Pull
                    </button>
                    <button
                      className="pixel-btn"
                      style={{ padding: "3px 7px", fontSize: 11 }}
                      onClick={() => handleGitAction(proj, "stash")}
                    >
                      Stash
                    </button>
                  </div>
                </div>
              )}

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
                  <Code2 size={14} /> Open TutuCode
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
