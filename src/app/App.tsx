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
const ServicesView = React.lazy(() =>
  import("../features/services/ServicesView").then((m) => ({ default: m.ServicesView })),
);
const CatDbView = React.lazy(() =>
  import("../features/catdb/CatDbView").then((m) => ({ default: m.CatDbView })),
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
  services: "Services & PHP Switcher",
  catdb: "CatDB / Postgres · MySQL · SQLite",
  ssh: "SSH Vault / Termius Mode",
  docker: "Docker & WSL2 Controller",
  optimizer: "VS Code Sync & Optimizer",
};

export const App: React.FC = () => {
  const [activeMenu, setActiveMenu] = useState<MenuKey>("markas");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [theme, setTheme] = useState<ThemeId>("oren-pixel");
  const [config, setConfig] = useState<AppConfig>(DEMO_CONFIG);
  const [snapshot, setSnapshot] = useState<SystemSnapshot>(DEMO_SNAPSHOT);
  const [statuses, setStatuses] = useState<ServiceRuntimeStatus[]>([]);
  const [phpVersions, setPhpVersions] = useState<PhpInstallation[]>([]);
  const [containers, setContainers] = useState<DockerContainerInfo[]>([]);
  const [vscodeExts, setVscodeExts] = useState<VsCodeExtension[]>([]);
  const [vscodePresets, setVscodePresets] = useState<VsCodeProfilePreset[]>([]);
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
    tutudevApi.listPhpVersions().then(setPhpVersions);
    tutudevApi.listContainers().then(setContainers).catch(() => {});
    tutudevApi.getVscodeSync().then(([exts, presets]) => {
      setVscodeExts(exts);
      setVscodePresets(presets);
    });

    const timer = setInterval(() => {
      tutudevApi.getSnapshot().then(setSnapshot);
      tutudevApi.getServiceStatuses().then((st) => {
        if (st.length > 0) setStatuses(st);
      });
    }, 3000);
    return () => clearInterval(timer);
  }, []);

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
        onSelectMenu={setActiveMenu}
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
            <span className="badge accent">Theme: {theme}</span>
            <span className="badge ok">
              <span className="purr-dot" /> Online
            </span>
          </div>
        </header>

        <div className="content-scroll">
          <Suspense fallback={<div className="pixel-card">Memuat modul TutuDev...</div>}>
            {activeMenu === "markas" && (
              <MarkasView
                snapshot={snapshot}
                profiles={config.profiles}
                activeProfile={config.active_profile}
                onApplyProfile={handleApplyProfile}
                onFreeRam={handleFreeRam}
                statusMsg={statusMsg}
              />
            )}
            {activeMenu === "projects" && (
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
                onOpenVscode={async (path, profile) => {
                  const msg = await tutudevApi.openVscode(path, profile);
                  setStatusMsg(msg);
                }}
                lastAction={statusMsg}
              />
            )}
            {activeMenu === "services" && (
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
            )}
            {activeMenu === "catdb" && <CatDbView connections={config.db_connections} />}
            {activeMenu === "ssh" && (
              <SshVaultView hosts={config.ssh_hosts} snippets={config.ssh_snippets} />
            )}
            {activeMenu === "docker" && (
              <DockerWslView
                containers={containers}
                onRefresh={() => tutudevApi.listContainers().then(setContainers).catch(() => {})}
                onReclaimWsl={handleFreeRam}
                wslMessage={statusMsg}
              />
            )}
            {activeMenu === "optimizer" && (
              <OptimizerView
                settings={config.optimizer}
                extensions={vscodeExts}
                presets={vscodePresets}
              />
            )}
          </Suspense>
        </div>
      </main>
    </div>
  );
};
