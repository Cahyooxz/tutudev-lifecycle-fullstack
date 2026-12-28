import React, { Suspense, useEffect, useState } from "react";
import {
  AppConfig,
  DEMO_CONFIG,
  DEMO_SNAPSHOT,
  DockerContainerInfo,
  PhpInstallation,
  ServiceRuntimeStatus,
  SystemSnapshot,
  ThemeId,
  VsCodeExtension,
  VsCodeProfilePreset,
  tutudevApi,
} from "../shared/api/tutudevApi";
import { MenuKey, Sidebar } from "./Sidebar";
import { MarkasView } from "../features/markas/MarkasView";

const ProjectsView = React.lazy(() =>
  import("../features/projects/ProjectsView").then((m) => ({ default: m.ProjectsView })),
);
const TutuCodeView = React.lazy(() =>
  import("../features/ide/TutuCodeView").then((m) => ({ default: m.TutuCodeView })),
);
const ServicesView = React.lazy(() =>
  import("../features/services/ServicesView").then((m) => ({ default: m.ServicesView })),
);
const CatDbView = React.lazy(() =>
  import("../features/catdb/CatDbView").then((m) => ({ default: m.CatDbView })),
);
const CatApiView = React.lazy(() =>
  import("../features/catapi/CatApiView").then((m) => ({ default: m.CatApiView })),
);
const SshVaultView = React.lazy(() =>
  import("../features/ssh-vault/SshVaultView").then((m) => ({ default: m.SshVaultView })),
);
const DockerWslView = React.lazy(() =>
  import("../features/docker-wsl/DockerWslView").then((m) => ({ default: m.DockerWslView })),
);
const OptimizerView = React.lazy(() =>
  import("../features/optimizer/OptimizerView").then((m) => ({ default: m.OptimizerView })),
);

const MENU_TITLES: Record<MenuKey, string> = {
  markas: "Markas Tutu / RAM Guard",
  projects: "Projects / Klik & Run Pintar",
  ide: "TutuCode / Built-in IDE",
  services: "Services & PHP Switcher",
  catdb: "CatDB / Navicat-Style Explorer",
  catapi: "CatAPI / HTTP & HTTPS Client (Postman Mode)",
  ssh: "SSH Vault / Termius Mode",
  docker: "Docker & WSL2 Controller",
  optimizer: "VS Code Sync & Optimizer",
};

export const App: React.FC = () => {
  const [activeMenu, setActiveMenu] = useState<MenuKey>("markas");
  const [visitedMenus, setVisitedMenus] = useState<Record<MenuKey, boolean>>({
    markas: true,
    projects: false,
    ide: false,
    services: false,
    catdb: false,
    catapi: false,
    ssh: false,
    docker: false,
    optimizer: false,
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [theme, setTheme] = useState<ThemeId>("oren-pixel");
  const [config, setConfig] = useState<AppConfig>(DEMO_CONFIG);
  const [snapshot, setSnapshot] = useState<SystemSnapshot>(DEMO_SNAPSHOT);
  const [statuses, setStatuses] = useState<ServiceRuntimeStatus[]>([]);
  const [phpVersions, setPhpVersions] = useState<PhpInstallation[]>([]);
  const [containers, setContainers] = useState<DockerContainerInfo[]>([]);
  const [dockerError, setDockerError] = useState("");
  const [vscodeExts, setVscodeExts] = useState<VsCodeExtension[]>([]);
  const [vscodePresets, setVscodePresets] = useState<VsCodeProfilePreset[]>([]);
  const [ideProjectPath, setIdeProjectPath] = useState<string>("");
  const [ideInitialActivity, setIdeInitialActivity] = useState<string>("");
  const [openBugCount, setOpenBugCount] = useState<number>(0);
  const [novaActiveCount, setNovaActiveCount] = useState<number>(0);
  const [alertBanner, setAlertBanner] = useState<string>("");
  const [statusMsg, setStatusMsg] = useState("");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    tutudevApi.getConfig().then((cfg) => {
      setConfig(cfg);
      if (cfg.theme) setTheme(cfg.theme);
    });
    tutudevApi.getSnapshot().then(setSnapshot);

    const timer = setInterval(() => {
      tutudevApi.getSnapshot().then(setSnapshot);
    }, 5000);

    const checkMcpNotifications = async (isInitial: boolean) => {
      try {
        const projRes = await tutudevApi.mcpCallTool<{ projects?: { project_id?: number; id?: number; project_name?: string; name?: string }[] } | { project_id?: number; id?: number; project_name?: string; name?: string }[]>(
          "bug-trace",
          "list-projects",
          {},
        );
        const projList = Array.isArray(projRes) ? projRes : (projRes?.projects ?? []);
        const firstProjId = projList[0]?.project_id ?? projList[0]?.id;
        if (firstProjId !== undefined) {
          const bugsRes = await tutudevApi.mcpCallTool<{ bugs?: { id: number; title: string }[]; total?: number }>(
            "bug-trace",
            "list-bugs",
            { project_id: firstProjId, status: "open", limit: 10 },
          );
          const bugs = bugsRes?.bugs ?? [];
          const count = bugsRes?.total ?? bugs.length;
          setOpenBugCount(count);
          if (isInitial && count > 0) {
            setAlertBanner(`🐛 Bug Trace: ${count} bug Open (${bugs[0]?.title ?? ""})`);
          }
        }
      } catch {
        // bug-trace MCP optional
      }

      try {
        const novaRes = await tutudevApi.mcpCallTool<{ runs?: { id: string; project: string; status: string }[] }>(
          "nova",
          "list_active_runs",
          {},
        );
        const activeRuns = novaRes?.runs ?? [];
        setNovaActiveCount(activeRuns.length);
        if (activeRuns.length > 0) {
          setAlertBanner(`🚀 Nova CI/CD: ${activeRuns.length} deploy berjalan (${activeRuns[0]?.project})`);
        }
      } catch {
        // nova MCP optional
      }
    };

    const mcpInit = setTimeout(() => checkMcpNotifications(true), 1200);
    const mcpTimer = setInterval(() => checkMcpNotifications(false), 60000);

    return () => {
      clearInterval(timer);
      clearTimeout(mcpInit);
      clearInterval(mcpTimer);
    };
  }, []);

  const refreshDocker = () => {
    setDockerError("");
    tutudevApi
      .listContainers()
      .then((list) => {
        setContainers(list);
      })
      .catch((err) => {
        setContainers([]);
        setDockerError(String(err));
      });
  };

  useEffect(() => {
    if (activeMenu === "services") {
      if (phpVersions.length === 0) {
        tutudevApi.listPhpVersions().then(setPhpVersions);
      }
      tutudevApi.getServiceStatuses().then(setStatuses);
    } else if (activeMenu === "docker") {
      refreshDocker();
    } else if (activeMenu === "optimizer" && vscodeExts.length === 0) {
      tutudevApi.getVscodeSync().then(([exts, presets]) => {
        setVscodeExts(exts);
        setVscodePresets(presets);
      });
    }
  }, [activeMenu]);

  const handleApplyProfile = async (profileId: string) => {
    await tutudevApi.applyProfile(profileId);
    const prof = config.profiles.find((p) => p.id === profileId);
    setConfig((prev) => ({ ...prev, active_profile: profileId }));
    setStatuses(
      config.services.map((s) => ({
        id: s.id,
        running: prof?.service_ids.includes(s.id) ?? false,
        pid: prof?.service_ids.includes(s.id) ? 4200 : undefined,
        memory_mb: prof?.service_ids.includes(s.id) ? 64 : 0,
        uptime_seconds: 5,
        idle_seconds: 0,
        log_count: 1,
      })),
    );
    setStatusMsg(`Profil '${prof?.name ?? profileId}' aktif!`);
  };

  const handleFreeRam = async () => {
    await handleApplyProfile("minimal");
    const res = await tutudevApi.reclaimWsl();
    setStatusMsg(`Meong! Semua service idle dimatikan. ${res.freed_hint}`);
  };

  return (
    <div className="app-shell">
      <Sidebar
        activeMenu={activeMenu}
        onSelectMenu={(menu) => {
          setActiveMenu(menu);
          setVisitedMenus((prev) => (prev[menu] ? prev : { ...prev, [menu]: true }));
          if (menu === "ide") setSidebarCollapsed(true);
        }}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        theme={theme}
        onChangeTheme={(t) => {
          setTheme(t);
          tutudevApi.saveConfig({ ...config, theme: t });
        }}
      />

      <main className="main-area">
        <header className="topbar">
          <div>
            <h1 className="font-pixel" style={{ margin: 0, fontSize: 16 }}>
              {MENU_TITLES[activeMenu]}
            </h1>
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              TutuDev · PHP {config.active_php_version ?? "8.3"} · RAM {snapshot.ram_usage_percent}%
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {openBugCount > 0 && (
              <button
                className="badge warn"
                style={{ cursor: "pointer", border: "none" }}
                onClick={() => {
                  setIdeInitialActivity("bugtrace");
                  setVisitedMenus((prev) => ({ ...prev, ide: true }));
                  setSidebarCollapsed(true);
                  setActiveMenu("ide");
                }}
              >
                🐛 {openBugCount} Bug Open
              </button>
            )}
            <button
              className={`badge ${novaActiveCount > 0 ? "accent" : ""}`}
              style={{ cursor: "pointer", border: "none" }}
              onClick={() => {
                setIdeInitialActivity("nova");
                setVisitedMenus((prev) => ({ ...prev, ide: true }));
                setSidebarCollapsed(true);
                setActiveMenu("ide");
              }}
            >
              🚀 Nova: {novaActiveCount > 0 ? `${novaActiveCount} Running` : "CI/CD"}
            </button>
            <span className="badge accent">Theme: {theme}</span>
            <span className="badge ok">
              <span className="purr-dot" /> Online
            </span>
          </div>
        </header>

        <div className="content-scroll">
          <Suspense fallback={<div className="pixel-card">Memuat modul TutuDev...</div>}>
            <div style={{ display: activeMenu === "markas" ? "block" : "none" }}>
              <MarkasView
                snapshot={snapshot}
                profiles={config.profiles}
                activeProfile={config.active_profile}
                onApplyProfile={handleApplyProfile}
                onFreeRam={handleFreeRam}
                statusMsg={statusMsg}
              />
            </div>
            {visitedMenus.projects && (
              <div style={{ display: activeMenu === "projects" ? "block" : "none" }}>
                <ProjectsView
                  projectsRoot={config.projects_root}
                  projects={config.projects}
                  onScan={async (root) => {
                    const list = await tutudevApi.scanProjects(root);
                    setConfig((prev) => ({ ...prev, projects_root: root, projects: list }));
                    setStatusMsg(`Ditemukan ${list.length} project di ${root}`);
                  }}
                  onRunStack={async (id) => {
                    await tutudevApi.runProjectStack(id);
                    const proj = config.projects.find((p) => p.id === id);
                    setStatusMsg(
                      `Running stack '${proj?.name}': ${proj?.required_services.join(", ")} (service lain dimatikan).`,
                    );
                  }}
                  onOpenVscode={async (path) => {
                    setIdeProjectPath(path);
                    setVisitedMenus((prev) => ({ ...prev, ide: true }));
                    setSidebarCollapsed(true);
                    setActiveMenu("ide");
                  }}
                  lastAction={statusMsg}
                />
              </div>
            )}
            {visitedMenus.ide && (
              <div style={{ display: activeMenu === "ide" ? "block" : "none" }}>
                <TutuCodeView
                  initialPath={ideProjectPath}
                  initialActivity={ideInitialActivity}
                  projects={config.projects}
                  extensions={vscodeExts}
                  onLoadExtensions={() => {
                    tutudevApi.getVscodeSync().then(([exts, presets]) => {
                      setVscodeExts(exts);
                      setVscodePresets(presets);
                    });
                  }}
                  onOpenExternalVscode={async (path) => {
                    const msg = await tutudevApi.openVscode(path, "Default");
                    setStatusMsg(msg);
                  }}
                />
              </div>
            )}
            {visitedMenus.services && (
              <div style={{ display: activeMenu === "services" ? "block" : "none" }}>
                <ServicesView
                  services={config.services}
                  statuses={statuses}
                  phpVersions={phpVersions}
                  onSwitchPhp={async (v) => {
                    await tutudevApi.switchPhpVersion(v);
                    setConfig((prev) => ({ ...prev, active_php_version: v }));
                  }}
                  onStartService={async (id) => {
                    const st = await tutudevApi.startService(id);
                    setStatuses((prev) => [...prev.filter((s) => s.id !== id), st]);
                  }}
                  onStopService={async (id) => {
                    const st = await tutudevApi.stopService(id);
                    setStatuses((prev) => [...prev.filter((s) => s.id !== id), st]);
                  }}
                />
              </div>
            )}
            {visitedMenus.catdb && (
              <div style={{ display: activeMenu === "catdb" ? "block" : "none" }}>
                <CatDbView
                  connections={config.db_connections}
                  projects={config.projects}
                  onSaveConnections={(db_connections) => {
                    const next = { ...config, db_connections };
                    setConfig(next);
                    tutudevApi.saveConfig(next);
                  }}
                />
              </div>
            )}
            {visitedMenus.catapi && (
              <div style={{ display: activeMenu === "catapi" ? "block" : "none" }}>
                <CatApiView />
              </div>
            )}
            {visitedMenus.ssh && (
              <div style={{ display: activeMenu === "ssh" ? "block" : "none" }}>
                <SshVaultView
                  hosts={config.ssh_hosts}
                  snippets={config.ssh_snippets}
                  onSaveHosts={(ssh_hosts) => {
                    const next = { ...config, ssh_hosts };
                    setConfig(next);
                    tutudevApi.saveConfig(next);
                  }}
                />
              </div>
            )}
            {visitedMenus.docker && (
              <div style={{ display: activeMenu === "docker" ? "block" : "none" }}>
                <DockerWslView
                  containers={containers}
                  dockerError={dockerError}
                  onRefresh={refreshDocker}
                  onStartEngine={async () => {
                    try {
                      const msg = await tutudevApi.dockerStartEngine();
                      setStatusMsg(msg);
                      setDockerError("");
                      refreshDocker();
                    } catch (err) {
                      setDockerError(String(err));
                    }
                  }}
                  onContainerAction={async (containerId, action) => {
                    try {
                      const msg = await tutudevApi.dockerAction(containerId, action);
                      setStatusMsg(msg);
                      refreshDocker();
                    } catch (err) {
                      setDockerError(String(err));
                    }
                  }}
                  onReclaimWsl={handleFreeRam}
                  wslMessage={statusMsg}
                />
              </div>
            )}
            {visitedMenus.optimizer && (
              <div style={{ display: activeMenu === "optimizer" ? "block" : "none" }}>
                <OptimizerView
                  settings={config.optimizer}
                  extensions={vscodeExts}
                  presets={vscodePresets}
                />
              </div>
            )}
          </Suspense>
        </div>
      </main>
      {alertBanner && (
        <div
          className="tutu-fade-in"
          style={{
            position: "fixed",
            bottom: 18,
            right: 20,
            zIndex: 999,
            background: "#161b22",
            border: "1px solid #ff8a3d",
            color: "#f0f6fc",
            padding: "10px 14px",
            borderRadius: 8,
            fontSize: 12.5,
            display: "flex",
            alignItems: "center",
            gap: 10,
            boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
          }}
        >
          <span>{alertBanner}</span>
          <button
            className="pixel-btn primary"
            style={{ padding: "3px 8px", fontSize: 11 }}
            onClick={() => {
              setIdeInitialActivity(alertBanner.includes("Nova") ? "nova" : "bugtrace");
              setVisitedMenus((prev) => ({ ...prev, ide: true }));
              setSidebarCollapsed(true);
              setActiveMenu("ide");
              setAlertBanner("");
            }}
          >
            Buka
          </button>
          <button
            className="pixel-btn"
            style={{ padding: "2px 6px", fontSize: 11 }}
            onClick={() => setAlertBanner("")}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
};
