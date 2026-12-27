import React, { useState } from "react";
import { Plus, Send, Server, Terminal } from "lucide-react";
import { SshHost, SshSnippet } from "../../shared/api/tutudevApi";

interface Props {
  hosts: SshHost[];
  snippets: SshSnippet[];
}

interface TerminalTab {
  id: string;
  host: SshHost;
  lines: string[];
}

export const SshVaultView: React.FC<Props> = ({ hosts, snippets }) => {
  const [search, setSearch] = useState("");
  const [tabs, setTabs] = useState<TerminalTab[]>(() =>
    hosts[0]
      ? [
          {
            id: `tab-${hosts[0].id}`,
            host: hosts[0],
            lines: [
              `tutu@${hosts[0].label}:~$ ssh ${hosts[0].username}@${hosts[0].host} -p ${hosts[0].port}`,
              `Welcome to ${hosts[0].label} (SSH Vault Termius-Mode)`,
              `Key: ${hosts[0].key_path ?? "agent"} · Connected`,
            ],
          },
        ]
      : [],
  );
  const [activeTabId, setActiveTabId] = useState<string>(tabs[0]?.id ?? "");
  const [cmdInput, setCmdInput] = useState("");

  const filteredHosts = hosts.filter(
    (h) =>
      h.label.toLowerCase().includes(search.toLowerCase()) ||
      h.host.toLowerCase().includes(search.toLowerCase()),
  );

  const openHostTab = (host: SshHost) => {
    const existing = tabs.find((t) => t.host.id === host.id);
    if (existing) {
      setActiveTabId(existing.id);
      return;
    }
    const newTab: TerminalTab = {
      id: `tab-${host.id}-${Date.now()}`,
      host,
      lines: [
        `tutu@${host.label}:~$ ssh ${host.username}@${host.host} -p ${host.port}`,
        `Connected via ${host.key_path ?? "ssh-agent"} · Ready.`,
      ],
    };
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.id);
  };

  const sendCommand = (commandText: string) => {
    const trimmed = commandText.trim();
    if (!trimmed || !activeTabId) return;
    setTabs((prev) =>
      prev.map((tab) =>
        tab.id === activeTabId
          ? {
              ...tab,
              lines: [
                ...tab.lines.slice(-120),
                `tutu@${tab.host.label}:~$ ${trimmed}`,
                `[exec -> ${tab.host.username}@${tab.host.host}] OK (0ms preview)`,
              ],
            }
          : tab,
      ),
    );
    setCmdInput("");
  };

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  return (
    <div style={{ display: "grid", gridTemplateColumns: "260px 1fr", gap: 16, minHeight: 500 }}>
      <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="font-pixel" style={{ fontSize: 13, color: "var(--accent)" }}>
          SSH VAULT (TERMIUS)
        </div>
        <input
          className="pixel-input"
          placeholder="Cari host / IP..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)" }}>HOSTS</div>
          {filteredHosts.map((h) => (
            <button
              key={h.id}
              className={`pixel-btn ${activeTab?.host.id === h.id ? "primary" : ""}`}
              style={{ justifyContent: "space-between", padding: "8px 10px" }}
              onClick={() => openHostTab(h)}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Server size={13} /> {h.label}
              </span>
              <span style={{ fontSize: 11, opacity: 0.8 }}>{h.group}</span>
            </button>
          ))}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)" }}>
            SNIPPETS 1-KLIK
          </div>
          {snippets.map((s) => (
            <button
              key={s.id}
              className="pixel-btn"
              style={{ justifyContent: "space-between", padding: "6px 9px", fontSize: 12 }}
              onClick={() => sendCommand(s.command)}
              title={s.command}
            >
              <span>{s.name}</span>
              <span className="badge">{s.category}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              className={`pixel-btn ${tab.id === activeTab?.id ? "primary" : ""}`}
              style={{ padding: "5px 10px", fontSize: 12 }}
              onClick={() => setActiveTabId(tab.id)}
            >
              <Terminal size={12} /> {tab.host.label} [ssh]
            </button>
          ))}
          {hosts[0] && (
            <button
              className="pixel-btn"
              style={{ padding: "5px 9px", fontSize: 12 }}
              onClick={() => openHostTab(hosts[0])}
              title="Buka tab baru"
            >
              <Plus size={13} />
            </button>
          )}
        </div>

        <div className="terminal-box" style={{ flex: 1, minHeight: 330 }}>
          {activeTab ? (
            activeTab.lines.map((line, i) => <div key={i}>{line}</div>)
          ) : (
            <div>Pilih host di panel kiri untuk memulai sesi SSH.</div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendCommand(cmdInput);
          }}
          style={{ display: "flex", gap: 8 }}
        >
          <input
            className="pixel-input font-mono"
            style={{ flex: 1 }}
            value={cmdInput}
            onChange={(e) => setCmdInput(e.target.value)}
            placeholder="Ketik perintah SSH lalu Enter (atau klik Snippet di kiri)..."
          />
          <button type="submit" className="pixel-btn primary">
            <Send size={14} /> Kirim
          </button>
        </form>
      </div>
    </div>
  );
};
