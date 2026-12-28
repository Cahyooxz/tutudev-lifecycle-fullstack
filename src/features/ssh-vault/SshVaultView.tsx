import React, { useState } from "react";
import { Download, Plus, Send, Server, Terminal, Trash2 } from "lucide-react";
import { SshHost, SshSnippet, tutudevApi } from "../../shared/api/tutudevApi";

interface Props {
  hosts: SshHost[];
  snippets: SshSnippet[];
  onSaveHosts: (hosts: SshHost[]) => void;
}

interface TerminalTab {
  id: string;
  host: SshHost;
  lines: string[];
}

export const SshVaultView: React.FC<Props> = ({ hosts, snippets, onSaveHosts }) => {
  const [search, setSearch] = useState("");
  const [tabs, setTabs] = useState<TerminalTab[]>(() =>
    hosts[0]
      ? [
          {
            id: `tab-${hosts[0].id}`,
            host: hosts[0],
            lines: [
              `tutu@${hosts[0].label}:~$ ssh ${hosts[0].username}@${hosts[0].host} -p ${hosts[0].port}`,
              `Key: ${hosts[0].key_path ?? "ssh-agent"} · Siap eksekusi perintah remote.`,
            ],
          },
        ]
      : [],
  );
  const [activeTabId, setActiveTabId] = useState<string>(tabs[0]?.id ?? "");
  const [cmdInput, setCmdInput] = useState("");
  const [running, setRunning] = useState(false);

  const [showAddForm, setShowAddForm] = useState(false);
  const [label, setLabel] = useState("");
  const [group, setGroup] = useState("Production");
  const [hostAddr, setHostAddr] = useState("");
  const [port, setPort] = useState("22");
  const [username, setUsername] = useState("root");
  const [keyPath, setKeyPath] = useState("~/.ssh/id_ed25519");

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
        `Key: ${host.key_path ?? "ssh-agent"} · Siap eksekusi perintah remote.`,
      ],
    };
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.id);
  };

  const handleAddHost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || !hostAddr.trim()) return;
    const newHost: SshHost = {
      id: `ssh-${Date.now()}`,
      label: label.trim(),
      group: group.trim() || "Custom",
      host: hostAddr.trim(),
      port: Number(port) || 22,
      username: username.trim() || "root",
      key_path: keyPath.trim() || undefined,
      tags: ["custom"],
      notes: "",
    };
    onSaveHosts([...hosts, newHost]);
    openHostTab(newHost);
    setShowAddForm(false);
    setLabel("");
    setHostAddr("");
  };

  const handleDeleteHost = (id: string) => {
    onSaveHosts(hosts.filter((h) => h.id !== id));
    setTabs((prev) => prev.filter((t) => t.host.id !== id));
  };

  const handleImportConfig = async () => {
    const imported = await tutudevApi.importSshConfigHosts();
    if (imported.length === 0) return;
    const existingIds = new Set(hosts.map((h) => h.id));
    const merged = [...hosts, ...imported.filter((h) => !existingIds.has(h.id))];
    onSaveHosts(merged);
  };

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  const sendCommand = async (commandText: string) => {
    const trimmed = commandText.trim();
    if (!trimmed || !activeTab || running) return;
    setCmdInput("");
    setRunning(true);
    setTabs((prev) =>
      prev.map((tab) =>
        tab.id === activeTab.id
          ? { ...tab, lines: [...tab.lines.slice(-120), `tutu@${tab.host.label}:~$ ${trimmed}`] }
          : tab,
      ),
    );

    try {
      const out = await tutudevApi.executeSsh(activeTab.host, trimmed);
      const outputLines = [
        ...(out.stdout ? out.stdout.trimEnd().split("\n") : []),
        ...(out.stderr ? out.stderr.trimEnd().split("\n").map((l) => `[stderr] ${l}`) : []),
        `[exit ${out.exit_code} · ${out.elapsed_ms} ms]`,
      ];
      setTabs((prev) =>
        prev.map((tab) =>
          tab.id === activeTab.id
            ? { ...tab, lines: [...tab.lines.slice(-120), ...outputLines] }
            : tab,
        ),
      );
    } catch (err) {
      setTabs((prev) =>
        prev.map((tab) =>
          tab.id === activeTab.id
            ? { ...tab, lines: [...tab.lines.slice(-120), `[error] ${String(err)}`] }
            : tab,
        ),
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "280px 1fr", gap: 16, minHeight: 500 }}>
      <div className="pixel-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div className="font-pixel" style={{ fontSize: 13, color: "var(--accent)" }}>
            SSH VAULT
          </div>
          <div style={{ display: "flex", gap: 4 }}>
            <button
              className="pixel-btn"
              style={{ padding: "4px 7px", fontSize: 11 }}
              onClick={handleImportConfig}
              title="Import dari ~/.ssh/config"
            >
              <Download size={12} />
            </button>
            <button
              className="pixel-btn primary"
              style={{ padding: "4px 8px", fontSize: 11 }}
              onClick={() => setShowAddForm((v) => !v)}
            >
              <Plus size={12} /> Add Host
            </button>
          </div>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleAddHost}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              padding: 8,
              borderRadius: 6,
              background: "var(--bg-elevated)",
              border: "1px solid var(--border-pixel)",
            }}
          >
            <input
              className="pixel-input"
              placeholder="Label (mis. vps-prod)"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              required
            />
            <input
              className="pixel-input font-mono"
              placeholder="Host / IP (mis. 103.10.x.x)"
              value={hostAddr}
              onChange={(e) => setHostAddr(e.target.value)}
              required
            />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 70px", gap: 6 }}>
              <input
                className="pixel-input font-mono"
                placeholder="User"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
              <input
                className="pixel-input font-mono"
                placeholder="Port"
                value={port}
                onChange={(e) => setPort(e.target.value)}
              />
            </div>
            <input
              className="pixel-input"
              placeholder="Group (Production / Staging)"
              value={group}
              onChange={(e) => setGroup(e.target.value)}
            />
            <input
              className="pixel-input font-mono"
              placeholder="Key path (opsional)"
              value={keyPath}
              onChange={(e) => setKeyPath(e.target.value)}
            />
            <div style={{ display: "flex", gap: 6 }}>
              <button type="submit" className="pixel-btn primary" style={{ flex: 1, fontSize: 11 }}>
                Simpan
              </button>
              <button
                type="button"
                className="pixel-btn"
                style={{ fontSize: 11 }}
                onClick={() => setShowAddForm(false)}
              >
                Batal
              </button>
            </div>
          </form>
        )}

        <input
          className="pixel-input"
          placeholder="Cari host / IP..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)" }}>HOSTS</div>
          {filteredHosts.map((h) => (
            <div key={h.id} style={{ display: "flex", gap: 4 }}>
              <button
                className={`pixel-btn ${activeTab?.host.id === h.id ? "primary" : ""}`}
                style={{ flex: 1, justifyContent: "space-between", padding: "8px 10px" }}
                onClick={() => openHostTab(h)}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Server size={13} /> {h.label}
                </span>
                <span style={{ fontSize: 11, opacity: 0.8 }}>{h.group}</span>
              </button>
              <button
                className="pixel-btn"
                style={{ padding: "0 8px" }}
                title="Hapus host"
                onClick={() => handleDeleteHost(h.id)}
              >
                <Trash2 size={12} />
              </button>
            </div>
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
        </div>

        <div className="terminal-box" style={{ flex: 1, minHeight: 330 }}>
          {activeTab ? (
            activeTab.lines.map((line, i) => <div key={i}>{line}</div>)
          ) : (
            <div>Pilih atau tambah host di panel kiri untuk memulai sesi SSH.</div>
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
            disabled={running}
          />
          <button type="submit" className="pixel-btn primary" disabled={running}>
            <Send size={14} /> {running ? "Running..." : "Kirim"}
          </button>
        </form>
      </div>
    </div>
  );
};
