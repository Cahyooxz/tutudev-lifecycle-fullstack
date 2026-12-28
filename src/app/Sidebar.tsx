import React from "react";
import {
  Cat,
  Code2,
  Container,
  Database,
  FolderKanban,
  Globe,
  PanelLeftClose,
  PanelLeftOpen,
  ServerCog,
  Sliders,
  TerminalSquare,
} from "lucide-react";
import { ThemeId } from "../shared/api/tutudevApi";

export type MenuKey =
  | "markas"
  | "projects"
  | "ide"
  | "services"
  | "catdb"
  | "catapi"
  | "ssh"
  | "docker"
  | "optimizer";

interface SidebarProps {
  activeMenu: MenuKey;
  onSelectMenu: (menu: MenuKey) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  theme: ThemeId;
  onChangeTheme: (theme: ThemeId) => void;
}

const MENUS: { key: MenuKey; label: string; icon: React.ReactNode }[] = [
  { key: "markas", label: "Markas Tutu", icon: <Cat size={18} /> },
  { key: "projects", label: "Projects", icon: <FolderKanban size={18} /> },
  { key: "ide", label: "TutuCode", icon: <Code2 size={18} /> },
  { key: "services", label: "Services & PHP", icon: <ServerCog size={18} /> },
  { key: "catdb", label: "CatDB", icon: <Database size={18} /> },
  { key: "catapi", label: "CatAPI (HTTP)", icon: <Globe size={18} /> },
  { key: "ssh", label: "SSH Vault", icon: <TerminalSquare size={18} /> },
  { key: "docker", label: "Docker & WSL2", icon: <Container size={18} /> },
  { key: "optimizer", label: "VS Code & Opt", icon: <Sliders size={18} /> },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeMenu,
  onSelectMenu,
  collapsed,
  onToggleCollapse,
  theme,
  onChangeTheme,
}) => {
  return (
    <aside className={`sidebar ${collapsed ? "collapsed" : ""}`}>
      <div className="brand-row">
        <div className="brand-left">
          <svg width="28" height="28" viewBox="0 0 16 16" shapeRendering="crispEdges">
            <rect x="2" y="2" width="2" height="2" fill="#FF8A3D" />
            <rect x="12" y="2" width="2" height="2" fill="#FF8A3D" />
            <rect x="2" y="4" width="12" height="9" fill="#FF8A3D" />
            <rect x="5" y="9" width="6" height="4" fill="#FAF3EB" />
            <rect x="4" y="7" width="2" height="1" fill="#1A1614" />
            <rect x="10" y="7" width="2" height="1" fill="#1A1614" />
            <rect x="7" y="9" width="2" height="1" fill="#FB7185" />
          </svg>
          <div className="brand-text">
            <div className="font-pixel" style={{ fontSize: 15, color: "var(--accent)" }}>
              TutuDev
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>v0.1 · Pixel</div>
          </div>
        </div>
        <button
          className="pixel-btn"
          style={{ padding: "5px 6px" }}
          onClick={onToggleCollapse}
          title={collapsed ? "Buka Sidebar" : "Ciutkan Sidebar"}
        >
          {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
        </button>
      </div>

      <nav className="nav-list">
        {MENUS.map((m) => (
          <button
            key={m.key}
            className={`nav-item ${activeMenu === m.key ? "active" : ""}`}
            onClick={() => onSelectMenu(m.key)}
            title={m.label}
          >
            {m.icon}
            <span className="nav-label">{m.label}</span>
          </button>
        ))}
      </nav>

      <div
        style={{
          borderTop: "2px solid var(--border-pixel)",
          paddingTop: 10,
          display: "flex",
          flexDirection: "column",
          gap: 6,
        }}
      >
        <label className="theme-label" style={{ fontSize: 11, color: "var(--text-muted)" }}>
          Tema TutuDev
        </label>
        <select
          className="pixel-select"
          value={theme}
          onChange={(e) => onChangeTheme(e.target.value as ThemeId)}
          style={{ width: "100%", fontSize: 12 }}
          aria-label="Pilih Tema"
        >
          <option value="oren-pixel">Oren Pixel</option>
          <option value="calico-cream">Calico Cream</option>
          <option value="matcha-cat">Matcha Cat</option>
          <option value="midnight-cyber">Midnight Cyber</option>
        </select>
        <div
          className="theme-label"
          style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--text-muted)" }}
        >
          <span className="purr-dot" />
          <span>Tutu Purring · Hemat RAM</span>
        </div>
      </div>
    </aside>
  );
};
