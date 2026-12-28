import React, { useEffect, useMemo, useRef, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { EditorView, keymap } from "@codemirror/view";
import { javascript } from "@codemirror/lang-javascript";
import { php } from "@codemirror/lang-php";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { json } from "@codemirror/lang-json";
import { sql } from "@codemirror/lang-sql";
import { rust } from "@codemirror/lang-rust";
import { python } from "@codemirror/lang-python";
import { search, searchKeymap, selectNextOccurrence } from "@codemirror/search";
import prettier from "prettier/standalone";
import * as prettierBabel from "prettier/plugins/babel";
import * as prettierEstree from "prettier/plugins/estree";
import * as prettierTs from "prettier/plugins/typescript";
import * as prettierHtml from "prettier/plugins/html";
import * as prettierCss from "prettier/plugins/postcss";
import {
  Bot,
  Bug,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  Files,
  Folder,
  FolderOpen,
  GitBranch,
  GitCommitHorizontal,
  HelpCircle,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Plus,
  Puzzle,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import {
  GitBlameInfo,
  GitChangeItem,
  GitCommitItem,
  IdeFileEntry,
  IdeSearchMatch,
  ProjectItem,
  VsCodeExtension,
  tutudevApi,
} from "../../shared/api/tutudevApi";

interface Props {
  initialPath?: string;
  initialActivity?: string;
  projects: ProjectItem[];
  extensions: VsCodeExtension[];
  onLoadExtensions: () => void;
  onOpenExternalVscode: (path: string) => void;
}

interface BugTraceItem {
  id: number;
  title: string;
  status: string;
  author?: string;
  project_name?: string;
  description?: string;
}

interface NovaRunItem {
  id: string;
  project: string;
  status: string;
  sha: string;
  message: string;
  stage?: { current?: string };
  duration_secs?: number;
}

const BUG_STATUS_COLOR: Record<string, string> = {
  open: "#67A6FF",
  on_progress: "#FFBD59",
  reject: "#FF6B80",
  ready_test: "#B598FF",
  hold: "#858D9C",
  done: "#43D99A",
};

const NOVA_STATUS_COLOR: Record<string, string> = {
  success: "#43D99A",
  failed: "#FF6B80",
  running: "#67A6FF",
  cancelled: "#FFD24D",
};

interface EditorTab {
  path: string;
  name: string;
  content: string;
  dirty: boolean;
  isDiff?: boolean;
}

type AgentProvider = "gemini-cli" | "claude-cli" | "gemini" | "ollama" | "openrouter" | "openai";

const vscodeDarkModernTheme = EditorView.theme(
  {
    "&": {
      backgroundColor: "#0d1117",
      color: "#c9d1d9",
      fontFamily: "'Cascadia Code', 'JetBrains Mono', 'Fira Code', Consolas, monospace",
      fontSize: "13.5px",
    },
    ".cm-content": {
      caretColor: "#58a6ff",
      fontFamily: "'Cascadia Code', 'JetBrains Mono', 'Fira Code', Consolas, monospace",
    },
    ".cm-gutters": {
      backgroundColor: "#0d1117",
      color: "#6e7681",
      borderRight: "1px solid #21262d",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "#161b22",
      color: "#c9d1d9",
    },
    ".cm-activeLine": {
      backgroundColor: "rgba(56, 139, 253, 0.08)",
    },
    ".cm-selectionBackground, ::selection": {
      backgroundColor: "rgba(56, 139, 253, 0.28) !important",
    },
    ".cm-cursor": {
      borderLeftColor: "#58a6ff",
    },
  },
  { dark: true },
);

const vscodeDarkModernHighlight = syntaxHighlighting(
  HighlightStyle.define([
    { tag: [t.keyword, t.operatorKeyword, t.modifier, t.controlKeyword], color: "#ff7b72" },
    { tag: [t.function(t.variableName), t.function(t.propertyName), t.definition(t.function(t.variableName))], color: "#d2a8ff" },
    { tag: [t.className, t.typeName, t.namespace], color: "#ffa657" },
    { tag: [t.string, t.special(t.string)], color: "#a5d6ff" },
    { tag: [t.number, t.bool, t.null, t.atom], color: "#79c0ff" },
    { tag: [t.variableName, t.propertyName], color: "#c9d1d9" },
    { tag: [t.comment, t.lineComment, t.blockComment], color: "#8b949e", fontStyle: "italic" },
    { tag: [t.tagName], color: "#7ee787" },
    { tag: [t.attributeName], color: "#79c0ff" },
  ]),
);

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
}

const AGENT_OPTIONS: { id: AgentProvider; label: string; badge: string; icon: string; defaultModel: string }[] = [
  { id: "gemini-cli", label: "Gemini CLI", badge: "OAuth", icon: "✦", defaultModel: "Gemini CLI (OAuth)" },
  { id: "claude-cli", label: "Claude CLI", badge: "OAuth", icon: "◆", defaultModel: "Claude CLI (OAuth)" },
  { id: "gemini", label: "Google Gemini", badge: "API", icon: "🔑", defaultModel: "gemini-2.5-flash" },
  { id: "ollama", label: "Ollama Lokal", badge: "Local", icon: "⬡", defaultModel: "qwen2.5-coder:7b" },
  { id: "openrouter", label: "OpenRouter", badge: "API", icon: "🌐", defaultModel: "google/gemini-2.5-flash" },
  { id: "openai", label: "OpenAI", badge: "API", icon: "🤖", defaultModel: "gpt-4o-mini" },
];

function renderInlineMarkdown(text: string): React.ReactNode {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((p, i) => {
    if (p.startsWith("`") && p.endsWith("`") && p.length >= 2) {
      return (
        <code key={i} className="font-mono" style={{ background: "#161b22", color: "#79c0ff", padding: "1px 5px", borderRadius: 4, fontSize: 11 }}>
          {p.slice(1, -1)}
        </code>
      );
    }
    if (p.startsWith("**") && p.endsWith("**") && p.length >= 4) {
      return <strong key={i} style={{ color: "#f0f6fc" }}>{p.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={i}>{p}</React.Fragment>;
  });
}

function renderMarkdownMessage(
  raw: string,
  expanded: boolean,
  onToggleExpand: () => void,
  onCopy: (txt: string) => void,
  onInsert?: (txt: string) => void,
): React.ReactNode {
  const lines = raw.split("\n");
  const isLong = lines.length > 18;
  const displayRaw = isLong && !expanded ? lines.slice(0, 14).join("\n") : raw;
  const segments = displayRaw.split(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {segments.map((seg, idx) => {
        if (idx % 3 === 1) return null;
        if (idx % 3 === 2) {
          const lang = (segments[idx - 1] || "code").toUpperCase();
          const code = seg.trimEnd();
          return (
            <div key={idx} style={{ border: "1px solid #30363d", borderRadius: 6, overflow: "hidden", background: "#0d1117" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "3px 8px", background: "#161b22", borderBottom: "1px solid #30363d", fontSize: 10 }}>
                <span className="font-mono" style={{ color: "#79c0ff", fontWeight: 700 }}>{lang}</span>
                <div style={{ display: "flex", gap: 4 }}>
                  <button type="button" className="pixel-btn" style={{ padding: "1px 6px", fontSize: 10, border: "none" }} onClick={() => onCopy(code)}>Copy</button>
                  {onInsert && (
                    <button type="button" className="pixel-btn primary" style={{ padding: "1px 6px", fontSize: 10 }} onClick={() => onInsert(code)}>Insert</button>
                  )}
                </div>
              </div>
              <pre className="font-mono" style={{ margin: 0, padding: 8, fontSize: 11.5, overflowX: "auto", color: "#c9d1d9" }}>{code}</pre>
            </div>
          );
        }
        return seg.split("\n").map((line, lIdx) => {
          const tr = line.trim();
          if (!tr) return <div key={`${idx}-${lIdx}`} style={{ height: 4 }} />;
          if (tr.startsWith("### ")) return <div key={`${idx}-${lIdx}`} style={{ fontWeight: 700, fontSize: 12.5, color: "#58a6ff", marginTop: 4 }}>{renderInlineMarkdown(tr.slice(4))}</div>;
          if (tr.startsWith("## ")) return <div key={`${idx}-${lIdx}`} style={{ fontWeight: 700, fontSize: 13, color: "#79c0ff", marginTop: 4 }}>{renderInlineMarkdown(tr.slice(3))}</div>;
          if (tr.startsWith("- ") || tr.startsWith("* ")) {
            return <div key={`${idx}-${lIdx}`} style={{ paddingLeft: 10 }}>• {renderInlineMarkdown(tr.slice(2))}</div>;
          }
          return <div key={`${idx}-${lIdx}`}>{renderInlineMarkdown(line)}</div>;
        });
      })}
      {isLong && (
        <button type="button" className="pixel-btn" style={{ alignSelf: "flex-start", padding: "2px 8px", fontSize: 10.5 }} onClick={onToggleExpand}>
          {expanded ? "Collapse (Ctrl+O)" : `Expand +${lines.length - 14} baris (Ctrl+O)`}
        </button>
      )}
    </div>
  );
}

function getMaterialBadge(name: string): { tag: string; color: string } {
  const n = name.toLowerCase();
  if (n.endsWith(".php")) return { tag: "PHP", color: "#a78bfa" };
  if (n.endsWith(".tsx") || n.endsWith(".ts")) return { tag: "TS", color: "#38bdf8" };
  if (n.endsWith(".jsx") || n.endsWith(".js") || n.endsWith(".mjs")) return { tag: "JS", color: "#facc15" };
  if (n.endsWith(".html") || n.endsWith(".blade.php")) return { tag: "<>", color: "#fb923c" };
  if (n.endsWith(".css") || n.endsWith(".scss")) return { tag: "#", color: "#22d3ee" };
  if (n.endsWith(".json")) return { tag: "{}", color: "#fbbf24" };
  if (n.endsWith(".sql")) return { tag: "DB", color: "#4ade80" };
  if (n.endsWith(".rs")) return { tag: "RS", color: "#f97316" };
  if (n.endsWith(".py")) return { tag: "PY", color: "#60a5fa" };
  if (n.includes("dockerfile") || n.includes("compose")) return { tag: "DK", color: "#0ea5e9" };
  if (n.startsWith(".env")) return { tag: "KEY", color: "#eab308" };
  if (n.endsWith(".md")) return { tag: "MD", color: "#93c5fd" };
  if (n.endsWith(".yml") || n.endsWith(".yaml")) return { tag: "YML", color: "#f472b6" };
  return { tag: "•", color: "#94a3b8" };
}

function getFolderColor(name: string): string {
  const n = name.toLowerCase();
  if (n === "app" || n === "src") return "#38bdf8";
  if (n === "config" || n === "docker") return "#f59e0b";
  if (n === "database" || n === "migrations") return "#4ade80";
  if (n === "routes") return "#a78bfa";
  if (n === "resources" || n === "public") return "#fb923c";
  if (n === "tests") return "#2dd4bf";
  return "#eab308";
}

function getLangMeta(filename: string) {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".php")) return { label: "PHP", ext: () => php() };
  if (lower.endsWith(".tsx")) return { label: "TypeScript JSX", ext: () => javascript({ jsx: true, typescript: true }) };
  if (lower.endsWith(".ts")) return { label: "TypeScript", ext: () => javascript({ typescript: true }) };
  if (lower.endsWith(".jsx")) return { label: "JavaScript JSX", ext: () => javascript({ jsx: true }) };
  if (lower.endsWith(".js") || lower.endsWith(".mjs")) return { label: "JavaScript", ext: () => javascript() };
  if (lower.endsWith(".html") || lower.endsWith(".blade.php")) return { label: "HTML", ext: () => html() };
  if (lower.endsWith(".css") || lower.endsWith(".scss")) return { label: "CSS", ext: () => css() };
  if (lower.endsWith(".json")) return { label: "JSON", ext: () => json() };
  if (lower.endsWith(".sql")) return { label: "SQL", ext: () => sql() };
  if (lower.endsWith(".rs")) return { label: "Rust", ext: () => rust() };
  if (lower.endsWith(".py")) return { label: "Python", ext: () => python() };
  return { label: "Plain Text", ext: () => null };
}

async function formatWithPrettier(filename: string, code: string): Promise<string> {
  const lower = filename.toLowerCase();
  let parser: string | null = null;
  if (lower.endsWith(".ts") || lower.endsWith(".tsx")) parser = "typescript";
  else if (lower.endsWith(".js") || lower.endsWith(".jsx") || lower.endsWith(".mjs")) parser = "babel";
  else if (lower.endsWith(".json")) parser = "json";
  else if (lower.endsWith(".html")) parser = "html";
  else if (lower.endsWith(".css") || lower.endsWith(".scss")) parser = "css";

  if (!parser) {
    throw new Error(`Prettier mendukung JS/TS/JSX/TSX/JSON/HTML/CSS (belum ${filename}).`);
  }
  return prettier.format(code, {
    parser,
    plugins: [prettierBabel, prettierEstree, prettierTs, prettierHtml, prettierCss],
    semi: true,
    singleQuote: false,
    tabWidth: 2,
  });
}

const SHORTCUTS = [
  ["Ctrl+P", "Quick Open / Cari File Project"],
  ["Ctrl+Shift+P", "Command Palette (Semua Aksi)"],
  ["Ctrl+B", "Toggle Left Sidebar (Explorer / Git)"],
  ["Ctrl+Alt+B", "Toggle Right Panel (Gemini Agent)"],
  ["Ctrl+`", "Toggle Bottom Terminal"],
  ["Ctrl+W", "Tutup Tab Editor Aktif"],
  ["Ctrl+S", "Simpan File Aktif"],
  ["Shift+Alt+F", "Format Document (Prettier)"],
  ["Ctrl+D", "Multi-Cursor Select Next"],
  ["Ctrl+F / Ctrl+H", "Find / Replace di File"],
  ["Ctrl+Shift+F", "Search Teks di Semua File Project"],
  ["Ctrl+Shift+G", "Buka Source Control / Git"],
  ["Ctrl+Shift+C / V", "Copy / Paste di Terminal"],
];

export const TutuCodeView: React.FC<Props> = ({
  initialPath,
  initialActivity,
  projects,
  extensions,
  onLoadExtensions,
  onOpenExternalVscode,
}) => {
  const [rootPath, setRootPath] = useState(
    initialPath || projects[0]?.path || "C:\\laragon\\www",
  );
  const [activity, setActivity] = useState<"explorer" | "search" | "git" | "bugtrace" | "nova" | "extensions">("explorer");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [terminalOpen, setTerminalOpen] = useState(true);
  const [agentOpen, setAgentOpen] = useState(true);
  const [bottomTab, setBottomTab] = useState<"terminal" | "output" | "problems">("terminal");
  const [activeMenuDropdown, setActiveMenuDropdown] = useState<string | null>(null);

  const [dirMap, setDirMap] = useState<Record<string, IdeFileEntry[]>>({});
  const [expandedDirs, setExpandedDirs] = useState<Record<string, boolean>>({});
  const [tabs, setTabs] = useState<EditorTab[]>([]);
  const [activePath, setActivePath] = useState<string>("");
  const [toast, setToast] = useState<string>("");
  const [cursorInfo, setCursorInfo] = useState({ ln: 1, col: 1 });
  const [blameInfo, setBlameInfo] = useState<GitBlameInfo | null>(null);
  const [formatOnSave, setFormatOnSave] = useState(false);

  // Quick Open (Ctrl+P) & Command Palette (Ctrl+Shift+P) & CheatSheet
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState("");
  const [quickResults, setQuickResults] = useState<IdeFileEntry[]>([]);
  const [quickIdx, setQuickIdx] = useState(0);
  const [cmdPaletteOpen, setCmdPaletteOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [shortcutHelpOpen, setShortcutHelpOpen] = useState(false);

  // Global Search (Ctrl+Shift+F)
  const [grepQuery, setGrepQuery] = useState("");
  const [grepMatches, setGrepMatches] = useState<IdeSearchMatch[]>([]);

  // Git Source Control & Graph
  const [gitChanges, setGitChanges] = useState<GitChangeItem[]>([]);
  const [gitCommits, setGitCommits] = useState<GitCommitItem[]>([]);
  const [commitLimit, setCommitLimit] = useState(100);
  const [gitBranch, setGitBranch] = useState("main");
  const [commitMsg, setCommitMsg] = useState("");
  const [extSearch, setExtSearch] = useState("");

  // Integrated Terminal
  const [termLines, setTermLines] = useState<string[]>([
    "TutuCode Terminal (pwsh) — Ctrl+` toggle, Ctrl+Shift+C copy, Ctrl+Shift+V paste.",
  ]);
  const [termInput, setTermInput] = useState("");
  const [termHistory, setTermHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState(-1);
  const [termBusy, setTermBusy] = useState(false);

  // AI Agent (Gemini CLI OAuth + Claude CLI OAuth + Gemini API + Ollama + OpenRouter + OpenAI)
  const [agentProvider, setAgentProvider] = useState<AgentProvider>(
    () => (localStorage.getItem("tutucode_agent_provider") as AgentProvider) || "gemini-cli",
  );
  const [agentModel, setAgentModel] = useState(
    () => localStorage.getItem("tutucode_agent_model") || "gemini-2.5-flash",
  );
  const [agentApiKey, setAgentApiKey] = useState(
    () => localStorage.getItem("tutucode_agent_key") || "",
  );
  const [showAgentSettings, setShowAgentSettings] = useState(false);
  const [attachActiveFile, setAttachActiveFile] = useState(true);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatBusy, setChatBusy] = useState(false);
  const [chatElapsed, setChatElapsed] = useState(0);
  const [expandedMsgs, setExpandedMsgs] = useState<Record<number, boolean>>({});
  const [providerMenuOpen, setProviderMenuOpen] = useState(false);
  const [agentMode, setAgentMode] = useState<"Plan" | "Ask" | "Edit" | "Bypass">("Edit");
  const [agentEffort, setAgentEffort] = useState<"low" | "medium" | "high">("high");
  const [agentTicketTab, setAgentTicketTab] = useState<"Agent" | "Review" | "Commit">("Agent");
  const [activeTicket, setActiveTicket] = useState<BugTraceItem | null>(null);

  // Bug Trace state
  const [bugTab, setBugTab] = useState<"bug" | "action">("bug");
  const [bugSearch, setBugSearch] = useState("");
  const [bugStatusFilter, setBugStatusFilter] = useState("not_done");
  const [bugProjects, setBugProjects] = useState<{ id: number; name: string }[]>([]);
  const [selectedBugProjectId, setSelectedBugProjectId] = useState<number | null>(() => {
    const saved = localStorage.getItem("tutucode_bug_project_id");
    return saved ? Number(saved) || null : null;
  });
  const [bugsList, setBugsList] = useState<BugTraceItem[]>([]);
  const [actionsList, setActionsList] = useState<BugTraceItem[]>([]);
  const [bugTraceError, setBugTraceError] = useState("");
  const [bugLoading, setBugLoading] = useState(false);

  // Nova CI/CD state
  const [novaRuns, setNovaRuns] = useState<NovaRunItem[]>([]);
  const [novaError, setNovaError] = useState("");
  const [novaLoading, setNovaLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? "" : curr));
    }, 3500);
  };

  const loadDir = async (dir: string) => {
    try {
      const entries = await tutudevApi.ideListDir(dir);
      setDirMap((prev) => ({ ...prev, [dir]: entries }));
    } catch (err) {
      showToast(String(err));
    }
  };

  const refreshGit = async (dir: string, limitOverride?: number) => {
    if (!dir) return;
    const lim = limitOverride ?? commitLimit;
    try {
      const [st, changes, commits] = await Promise.all([
        tutudevApi.getGitStatus(dir),
        tutudevApi.ideGitChanges(dir),
        tutudevApi.ideGitCommits(dir, lim),
      ]);
      if (st.has_git) setGitBranch(st.branch);
      setGitChanges(changes);
      setGitCommits(commits);
    } catch {
      // ignore non-git dirs
    }
  };

  const openCommitTab = async (commit: GitCommitItem) => {
    const tabPath = `commit::${commit.hash}`;
    const existing = tabs.find((t) => t.path === tabPath);
    if (existing) {
      setActivePath(existing.path);
      return;
    }
    try {
      const detail = await tutudevApi.ideGitCommitDetail(rootPath, commit.hash);
      setTabs((prev) => [
        ...prev,
        { path: tabPath, name: `Commit ${commit.hash}`, content: detail, dirty: false, isDiff: true },
      ]);
      setActivePath(tabPath);
    } catch (err) {
      showToast(String(err));
    }
  };

  useEffect(() => {
    if (initialPath && initialPath !== rootPath) {
      setRootPath(initialPath);
    }
  }, [initialPath]);

  useEffect(() => {
    if (initialActivity === "bugtrace" || initialActivity === "nova") {
      setActivity(initialActivity);
      setSidebarOpen(true);
      if (initialActivity === "bugtrace") loadBugTrace();
      if (initialActivity === "nova") loadNovaRuns();
    }
  }, [initialActivity]);

  const loadBugTrace = async (overrideProjectId?: number) => {
    setBugLoading(true);
    setBugTraceError("");
    try {
      const projRes = await tutudevApi.mcpCallTool<
        { projects?: { project_id?: number; id?: number; project_name?: string; name?: string }[] } |
        { project_id?: number; id?: number; project_name?: string; name?: string }[]
      >("bug-trace", "list-projects", {});
      const rawList = Array.isArray(projRes) ? projRes : (projRes?.projects ?? []);
      const normalized = rawList
        .map((p) => ({
          id: Number(p.project_id ?? p.id ?? 0),
          name: String(p.project_name ?? p.name ?? `Project #${p.project_id ?? p.id}`),
        }))
        .filter((p) => p.id > 0);
      setBugProjects(normalized);

      let projId = overrideProjectId ?? selectedBugProjectId;
      if (projId === null || !normalized.some((p) => p.id === projId)) {
        const curName = (rootPath.split(/[\\/]/).pop() || "").toLowerCase();
        const matched = normalized.find((p) => p.name.toLowerCase().includes(curName));
        projId = matched?.id ?? normalized[0]?.id ?? null;
      }
      setSelectedBugProjectId(projId);
      if (projId !== null) {
        localStorage.setItem("tutucode_bug_project_id", String(projId));
      }

      if (projId === null) {
        setBugsList([]);
        setActionsList([]);
        setBugTraceError("Belum ada project terdaftar di Bug Trace MCP.");
        return;
      }

      const [bugsRes, actRes] = await Promise.all([
        tutudevApi.mcpCallTool<{ bugs?: BugTraceItem[] } | BugTraceItem[]>("bug-trace", "list-bugs", {
          project_id: projId,
          limit: 40,
        }),
        tutudevApi
          .mcpCallTool<{ action_items?: BugTraceItem[]; items?: BugTraceItem[] } | BugTraceItem[]>(
            "bug-trace",
            "list-action-items",
            { project_id: projId, limit: 40 },
          )
          .catch(() => []),
      ]);
      const parsedBugs = Array.isArray(bugsRes) ? bugsRes : (bugsRes?.bugs ?? []);
      const parsedActions = Array.isArray(actRes)
        ? actRes
        : (actRes?.action_items ?? actRes?.items ?? []);
      setBugsList(Array.isArray(parsedBugs) ? parsedBugs : []);
      setActionsList(Array.isArray(parsedActions) ? parsedActions : []);
    } catch (err) {
      setBugTraceError(String(err));
    } finally {
      setBugLoading(false);
    }
  };

  const loadNovaRuns = async () => {
    setNovaLoading(true);
    setNovaError("");
    try {
      const [activeRes, recentRes] = await Promise.all([
        tutudevApi.mcpCallTool<{ runs?: NovaRunItem[] }>("nova", "list_active_runs", {}),
        tutudevApi.mcpCallTool<{ runs?: NovaRunItem[] }>("nova", "list_recent_runs", { limit: 20 }),
      ]);
      setNovaRuns([...(activeRes?.runs ?? []), ...(recentRes?.runs ?? [])]);
    } catch (err) {
      setNovaError(String(err));
    } finally {
      setNovaLoading(false);
    }
  };

  // Load project + restore last open tabs
  useEffect(() => {
    if (!rootPath) return;
    setExpandedDirs({ [rootPath]: true });
    loadDir(rootPath);
    refreshGit(rootPath);
    // Warm up lightweight file index in background
    tutudevApi.ideSearchFiles(rootPath, "").catch(() => {});

    const savedKey = `tutucode_tabs::${rootPath}`;
    try {
      const raw = localStorage.getItem(savedKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { paths: string[]; active: string };
        if (Array.isArray(parsed.paths) && parsed.paths.length > 0) {
          Promise.all(
            parsed.paths.slice(0, 6).map(async (p) => {
              const content = await tutudevApi.ideReadFile(p);
              return { path: p, name: p.split(/[\\/]/).pop() || p, content, dirty: false };
            }),
          )
            .then((restored) => {
              if (restored.length > 0) {
                setTabs(restored);
                setActivePath(parsed.active || restored[0].path);
              }
            })
            .catch(() => {});
        }
      }
    } catch {
      // ignore
    }
  }, [rootPath]);

  // Persist open tab paths per project
  useEffect(() => {
    if (!rootPath) return;
    const paths = tabs.filter((t) => !t.isDiff).map((t) => t.path);
    localStorage.setItem(`tutucode_tabs::${rootPath}`, JSON.stringify({ paths, active: activePath }));
  }, [tabs, activePath, rootPath]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, chatBusy]);

  useEffect(() => {
    if (!chatBusy) {
      setChatElapsed(0);
      return;
    }
    const start = Date.now();
    const timer = setInterval(() => {
      setChatElapsed((Date.now() - start) / 1000);
    }, 100);
    return () => clearInterval(timer);
  }, [chatBusy]);

  const closeTab = (targetPath: string) => {
    setTabs((prev) => {
      const idx = prev.findIndex((t) => t.path === targetPath);
      const next = prev.filter((t) => t.path !== targetPath);
      if (activePath === targetPath) {
        const fallback = next[idx] ?? next[idx - 1];
        setActivePath(fallback?.path ?? "");
      }
      return next;
    });
  };

  const activeTab = tabs.find((t) => t.path === activePath);

  const handleFormatDocument = async () => {
    if (!activeTab || activeTab.isDiff) return;
    try {
      const formatted = await formatWithPrettier(activeTab.name, activeTab.content);
      setTabs((prev) =>
        prev.map((t) => (t.path === activeTab.path ? { ...t, content: formatted, dirty: true } : t)),
      );
      showToast(`Prettier: ${activeTab.name} diformat.`);
    } catch (err) {
      showToast(String(err));
    }
  };

  const saveActiveFile = async () => {
    const tab = tabs.find((t) => t.path === activePath);
    if (!tab || tab.isDiff) return;
    try {
      let contentToSave = tab.content;
      if (formatOnSave) {
        try {
          contentToSave = await formatWithPrettier(tab.name, contentToSave);
        } catch {
          // ignore unsupported prettier file types on save
        }
      }
      await tutudevApi.ideWriteFile(tab.path, contentToSave);
      setTabs((prev) =>
        prev.map((t) => (t.path === tab.path ? { ...t, content: contentToSave, dirty: false } : t)),
      );
      showToast(`Tersimpan: ${tab.name}`);
      refreshGit(rootPath);
    } catch (err) {
      showToast(String(err));
    }
  };

  // Global VS Code Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (ctrl && e.shiftKey && key === "p") {
        e.preventDefault();
        setCmdPaletteOpen(true);
        setCmdQuery("");
      } else if (ctrl && e.shiftKey && key === "f") {
        e.preventDefault();
        setSidebarOpen(true);
        setActivity("search");
      } else if (ctrl && e.shiftKey && key === "g") {
        e.preventDefault();
        setSidebarOpen(true);
        setActivity("git");
      } else if (ctrl && e.shiftKey && key === "e") {
        e.preventDefault();
        setSidebarOpen(true);
        setActivity("explorer");
      } else if (ctrl && e.altKey && key === "b") {
        e.preventDefault();
        setAgentOpen((v) => !v);
      } else if (ctrl && key === "o") {
        e.preventDefault();
        const lastIdx = chatMessages.length - 1;
        if (lastIdx >= 0) {
          setExpandedMsgs((prev) => ({ ...prev, [lastIdx]: !prev[lastIdx] }));
        }
      } else if (e.shiftKey && e.altKey && key === "f") {
        e.preventDefault();
        handleFormatDocument();
      } else if (ctrl && key === "p") {
        e.preventDefault();
        setQuickOpen(true);
        setQuickQuery("");
        setQuickIdx(0);
      } else if (ctrl && key === "w") {
        e.preventDefault();
        if (activePath) closeTab(activePath);
      } else if (ctrl && key === "b") {
        e.preventDefault();
        setSidebarOpen((v) => !v);
      } else if (ctrl && (e.key === "`" || e.code === "Backquote")) {
        e.preventDefault();
        setTerminalOpen((v) => !v);
      } else if (ctrl && key === "s") {
        e.preventDefault();
        saveActiveFile();
      } else if (e.key === "Escape") {
        setQuickOpen(false);
        setCmdPaletteOpen(false);
        setShortcutHelpOpen(false);
        setActiveMenuDropdown(null);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  });

  useEffect(() => {
    if (!quickOpen || !rootPath) return;
    let cancelled = false;
    const t = setTimeout(() => {
      tutudevApi.ideSearchFiles(rootPath, quickQuery).then((res) => {
        if (!cancelled) {
          setQuickResults(res);
          setQuickIdx(0);
        }
      });
    }, 60);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [quickOpen, quickQuery, rootPath]);

  useEffect(() => {
    if (!activePath || !rootPath || activePath.startsWith("diff::")) {
      setBlameInfo(null);
      return;
    }
    const t = setTimeout(() => {
      tutudevApi.ideGitBlameLine(rootPath, activePath, cursorInfo.ln).then(setBlameInfo).catch(() => setBlameInfo(null));
    }, 250);
    return () => clearTimeout(t);
  }, [activePath, cursorInfo.ln, rootPath]);

  const toggleDir = async (dir: string) => {
    const next = !expandedDirs[dir];
    setExpandedDirs((prev) => ({ ...prev, [dir]: next }));
    if (next && !dirMap[dir]) {
      await loadDir(dir);
    }
  };

  const openFile = async (entry: IdeFileEntry) => {
    setQuickOpen(false);
    const existing = tabs.find((t) => t.path === entry.path);
    if (existing) {
      setActivePath(existing.path);
      return;
    }
    try {
      const content = await tutudevApi.ideReadFile(entry.path);
      setTabs((prev) => [...prev, { path: entry.path, name: entry.name, content, dirty: false }]);
      setActivePath(entry.path);
    } catch (err) {
      showToast(String(err));
    }
  };

  const openDiffTab = async (relPath: string) => {
    const diffPath = `diff::${relPath}`;
    const existing = tabs.find((t) => t.path === diffPath);
    if (existing) {
      setActivePath(existing.path);
      return;
    }
    try {
      const diffText = await tutudevApi.ideGitDiff(rootPath, relPath);
      setTabs((prev) => [
        ...prev,
        {
          path: diffPath,
          name: `${relPath.split(/[\\/]/).pop()} (Diff)`,
          content: diffText || "Tidak ada perubahan diff.",
          dirty: false,
          isDiff: true,
        },
      ]);
      setActivePath(diffPath);
    } catch (err) {
      showToast(String(err));
    }
  };

  const runTerminal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = termInput.trim();
    if (!cmd || termBusy) return;
    setTermInput("");
    setTermHistory((prev) => [cmd, ...prev.slice(0, 30)]);
    setHistIdx(-1);
    setTermLines((prev) => [...prev.slice(-150), `PS ${rootPath}> ${cmd}`]);
    setTermBusy(true);
    try {
      const out = await tutudevApi.ideRunTerminal(rootPath, cmd);
      const outLines = [
        ...(out.stdout ? out.stdout.trimEnd().split("\n") : []),
        ...(out.stderr ? out.stderr.trimEnd().split("\n").map((l) => `[stderr] ${l}`) : []),
      ];
      setTermLines((prev) => [...prev.slice(-150), ...outLines]);
      refreshGit(rootPath);
    } catch (err) {
      setTermLines((prev) => [...prev.slice(-150), `[error] ${String(err)}`]);
    } finally {
      setTermBusy(false);
    }
  };

  const sendAgentPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = chatInput.trim();
    if (!q || chatBusy) return;
    setChatInput("");

    localStorage.setItem("tutucode_agent_provider", agentProvider);
    localStorage.setItem("tutucode_agent_model", agentModel);
    localStorage.setItem("tutucode_agent_key", agentApiKey);

    const projTag = selectedBugProjectId
      ? `[Saved BugTrace project_id=${selectedBugProjectId} (${bugProjects.find((p) => p.id === selectedBugProjectId)?.name ?? ""})]\n`
      : "";
    const ticketPart = activeTicket
      ? `\n\n[Bug Trace #${activeTicket.id}: ${activeTicket.title} (${String(activeTicket.status ?? "open")})]\n${activeTicket.description ?? ""}`
      : "";
    const contextPart =
      attachActiveFile && activeTab
        ? `\n\n[Active File: ${activeTab.name}]\n\`\`\`\n${activeTab.content.slice(0, 8000)}\n\`\`\``
        : "";
    const fullPrompt = `[Mode: ${agentMode} | Effort: ${agentEffort}] ${projTag}${q}${ticketPart}${contextPart}`;

    setChatMessages((prev) => [...prev, { role: "user", text: q }]);
    setChatBusy(true);

    try {
      let reply = "";
      if (agentProvider === "gemini-cli" || agentProvider === "claude-cli") {
        reply = await tutudevApi.ideRunCliAgent(agentProvider, rootPath, fullPrompt);
      } else if (agentProvider === "gemini") {
        if (!agentApiKey.trim()) {
          throw new Error("Masukkan Gemini API Key terlebih dahulu di tombol Settings (⚙).");
        }
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(agentModel)}:generateContent?key=${encodeURIComponent(agentApiKey.trim())}`;
        const resp = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: fullPrompt }] }],
          }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data?.error?.message || `Gemini HTTP ${resp.status}`);
        reply = data?.candidates?.[0]?.content?.parts?.[0]?.text || "(Tidak ada respon)";
      } else if (agentProvider === "ollama") {
        const resp = await fetch("http://127.0.0.1:11434/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: agentModel || "qwen2.5-coder:7b",
            stream: false,
            messages: [{ role: "user", content: fullPrompt }],
          }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data?.error || `Ollama HTTP ${resp.status}`);
        reply = data?.message?.content || "(Tidak ada respon)";
      } else {
        if (!agentApiKey.trim()) {
          throw new Error(`Masukkan API Key untuk ${agentProvider} di Settings (⚙).`);
        }
        const endpoint =
          agentProvider === "openrouter"
            ? "https://openrouter.ai/api/v1/chat/completions"
            : "https://api.openai.com/v1/chat/completions";
        const resp = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${agentApiKey.trim()}`,
          },
          body: JSON.stringify({
            model: agentModel,
            messages: [{ role: "user", content: fullPrompt }],
          }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data?.error?.message || `HTTP ${resp.status}`);
        reply = data?.choices?.[0]?.message?.content || "(Tidak ada respon)";
      }
      setChatMessages((prev) => [...prev, { role: "assistant", text: reply }]);
    } catch (err) {
      setChatMessages((prev) => [...prev, { role: "assistant", text: `[Error] ${String(err)}` }]);
    } finally {
      setChatBusy(false);
    }
  };

  const langMeta = useMemo(() => getLangMeta(activeTab?.name ?? ""), [activeTab?.name]);
  const cmExtensions = useMemo(() => {
    const exts = [
      vscodeDarkModernTheme,
      vscodeDarkModernHighlight,
      search({ top: true }),
      keymap.of([
        ...searchKeymap,
        { key: "Mod-d", run: selectNextOccurrence, preventDefault: true },
      ]),
    ];
    const langExt = langMeta.ext();
    if (langExt) exts.push(langExt);
    return exts;
  }, [langMeta]);

  const changeStatusMap = useMemo(() => {
    const map: Record<string, string> = {};
    gitChanges.forEach((c) => {
      map[c.path.replace(/\//g, "\\")] = c.status;
    });
    return map;
  }, [gitChanges]);

  const filteredExts = extensions.filter((e) =>
    e.id.toLowerCase().includes(extSearch.toLowerCase()),
  );

  const commandActions = [
    { label: "File: Quick Open (Ctrl+P)", run: () => setQuickOpen(true) },
    { label: "File: Save Active File (Ctrl+S)", run: saveActiveFile },
    { label: "File: Close Active Tab (Ctrl+W)", run: () => activePath && closeTab(activePath) },
    { label: "Format Document with Prettier (Shift+Alt+F)", run: handleFormatDocument },
    { label: "View: Toggle Left Sidebar (Ctrl+B)", run: () => setSidebarOpen((v) => !v) },
    { label: "View: Toggle Gemini Agent Panel (Ctrl+Alt+B)", run: () => setAgentOpen((v) => !v) },
    { label: "View: Toggle Bottom Terminal (Ctrl+`)", run: () => setTerminalOpen((v) => !v) },
    { label: "Search: Find in Project Files (Ctrl+Shift+F)", run: () => { setSidebarOpen(true); setActivity("search"); } },
    { label: "Git: Source Control (Ctrl+Shift+G)", run: () => { setSidebarOpen(true); setActivity("git"); refreshGit(rootPath); } },
    { label: "Index: Rebuild Lightweight File Index", run: () => tutudevApi.ideRefreshIndex(rootPath).then((n) => showToast(`Index diperbarui: ${n} file.`)) },
    { label: "Open Project in Full VS Code", run: () => onOpenExternalVscode(rootPath) },
  ].filter((a) => a.label.toLowerCase().includes(cmdQuery.toLowerCase()));

  const projName = rootPath.split(/[\\/]/).pop() || rootPath;

  const renderTree = (dir: string, depth = 0): React.ReactNode => {
    const entries = dirMap[dir] ?? [];
    return entries.map((entry) => {
      const isOpen = !!expandedDirs[entry.path];
      const badge = getMaterialBadge(entry.name);
      const rel = entry.path.replace(`${rootPath}\\`, "");
      const gitSt = changeStatusMap[rel];
      return (
        <div key={entry.path}>
          <button
            className={`pixel-btn ${activePath === entry.path ? "primary" : ""}`}
            style={{
              width: "100%",
              justifyContent: "space-between",
              padding: "3px 6px",
              paddingLeft: 8 + depth * 12,
              fontSize: 12,
              border: "none",
              background: activePath === entry.path ? "#37373d" : "transparent",
              color: "#cccccc",
            }}
            onClick={() => (entry.is_dir ? toggleDir(entry.path) : openFile(entry))}
          >
            <span style={{ display: "flex", alignItems: "center", gap: 5, overflow: "hidden" }}>
              {entry.is_dir ? (
                <>
                  {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  {isOpen ? (
                    <FolderOpen size={13} color={getFolderColor(entry.name)} />
                  ) : (
                    <Folder size={13} color={getFolderColor(entry.name)} />
                  )}
                </>
              ) : (
                <span className="font-mono" style={{ fontSize: 9.5, fontWeight: 700, color: badge.color, minWidth: 22, textAlign: "left" }}>
                  {badge.tag}
                </span>
              )}
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: gitSt ? (gitSt === "U" ? "#4ade80" : "#fbbf24") : undefined }}>
                {entry.name}
              </span>
            </span>
            {gitSt && (
              <span style={{ fontSize: 10, fontWeight: 700, color: gitSt === "U" ? "#4ade80" : "#fbbf24" }}>{gitSt}</span>
            )}
          </button>
          {entry.is_dir && isOpen && renderTree(entry.path, depth + 1)}
        </div>
      );
    });
  };

  const gridCols = [
    "42px",
    sidebarOpen ? "245px" : null,
    "1fr",
    agentOpen ? "300px" : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 0, position: "relative", border: "1px solid #2b2b2b", borderRadius: 8, overflow: "hidden", background: "#1e1e1e" }}>
      {/* Quick Open Modal (Ctrl+P) with Arrow Up/Down */}
      {quickOpen && (
        <div className="tutu-modal-backdrop" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", zIndex: 999, display: "flex", justifyContent: "center", alignItems: "flex-start", paddingTop: 56 }} onClick={() => setQuickOpen(false)}>
          <div className="pixel-card" style={{ width: 600, maxWidth: "92vw", display: "flex", flexDirection: "column", gap: 8, background: "#252526" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Search size={14} color="#38bdf8" />
              <input
                autoFocus
                className="pixel-input font-mono"
                style={{ flex: 1 }}
                placeholder="Cari file (Ctrl+P)... gunakan ↑ / ↓ dan Enter"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setQuickIdx((i) => Math.min(i + 1, Math.max(quickResults.length - 1, 0)));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setQuickIdx((i) => Math.max(i - 1, 0));
                  } else if (e.key === "Enter" && quickResults[quickIdx]) {
                    e.preventDefault();
                    openFile(quickResults[quickIdx]);
                  }
                }}
              />
              <button className="pixel-btn" style={{ padding: "4px 8px" }} onClick={() => setQuickOpen(false)}>Esc</button>
            </div>
            <div style={{ maxHeight: 340, overflowY: "auto", display: "flex", flexDirection: "column", gap: 2 }}>
              {quickResults.map((f, idx) => {
                const badge = getMaterialBadge(f.name);
                const selected = idx === quickIdx;
                return (
                  <button
                    key={f.path}
                    className="pixel-btn"
                    style={{
                      justifyContent: "space-between",
                      fontSize: 12,
                      padding: "5px 8px",
                      border: "none",
                      background: selected ? "#04395e" : "transparent",
                    }}
                    onClick={() => openFile(f)}
                  >
                    <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span className="font-mono" style={{ fontSize: 10, fontWeight: 700, color: badge.color }}>{badge.tag}</span>
                      <strong>{f.name}</strong>
                    </span>
                    <span className="font-mono" style={{ fontSize: 11, opacity: 0.7, overflow: "hidden", textOverflow: "ellipsis", maxWidth: 300 }}>
                      {f.path.replace(rootPath, "")}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Command Palette (Ctrl+Shift+P) */}
      {cmdPaletteOpen && (
        <div className="tutu-modal-backdrop" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", zIndex: 999, display: "flex", justifyContent: "center", alignItems: "flex-start", paddingTop: 56 }} onClick={() => setCmdPaletteOpen(false)}>
          <div className="pixel-card" style={{ width: 560, maxWidth: "92vw", display: "flex", flexDirection: "column", gap: 8, background: "#252526" }} onClick={(e) => e.stopPropagation()}>
            <input
              autoFocus
              className="pixel-input font-mono"
              placeholder="> Command Palette (Ctrl+Shift+P)..."
              value={cmdQuery}
              onChange={(e) => setCmdQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && commandActions[0]) {
                  setCmdPaletteOpen(false);
                  commandActions[0].run();
                }
              }}
            />
            <div style={{ maxHeight: 300, overflowY: "auto", display: "flex", flexDirection: "column", gap: 2 }}>
              {commandActions.map((act) => (
                <button
                  key={act.label}
                  className="pixel-btn"
                  style={{ justifyContent: "flex-start", fontSize: 12, padding: "6px 8px", border: "none" }}
                  onClick={() => {
                    setCmdPaletteOpen(false);
                    act.run();
                  }}
                >
                  {act.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Shortcut Cheat-Sheet Modal */}
      {shortcutHelpOpen && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", zIndex: 999, display: "flex", justifyContent: "center", alignItems: "center" }} onClick={() => setShortcutHelpOpen(false)}>
          <div className="pixel-card" style={{ width: 480, maxWidth: "92vw", background: "#252526", display: "flex", flexDirection: "column", gap: 8 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong style={{ fontSize: 13 }}>KEYBOARD SHORTCUTS (VS CODE)</strong>
              <button className="pixel-btn" style={{ padding: "2px 6px" }} onClick={() => setShortcutHelpOpen(false)}><X size={12} /></button>
            </div>
            {SHORTCUTS.map(([k, desc]) => (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, padding: "3px 0", borderBottom: "1px solid #333" }}>
                <span className="font-mono" style={{ color: "#38bdf8" }}>{k}</span>
                <span style={{ color: "#ccc" }}>{desc}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VS Code Top Menu Bar + Command Center Search */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#181818", padding: "4px 10px", borderBottom: "1px solid #2b2b2b", fontSize: 12, gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 2, position: "relative" }}>
          {[
            { name: "File", items: [{ label: "Quick Open (Ctrl+P)", fn: () => setQuickOpen(true) }, { label: "Save (Ctrl+S)", fn: saveActiveFile }, { label: "Close Tab (Ctrl+W)", fn: () => activePath && closeTab(activePath) }, { label: "Open in Full VS Code", fn: () => onOpenExternalVscode(rootPath) }] },
            { name: "Edit", items: [{ label: "Format Prettier (Shift+Alt+F)", fn: handleFormatDocument }, { label: `Format on Save: ${formatOnSave ? "ON" : "OFF"}`, fn: () => setFormatOnSave((v) => !v) }] },
            { name: "View", items: [{ label: "Toggle Left Sidebar (Ctrl+B)", fn: () => setSidebarOpen((v) => !v) }, { label: "Toggle Terminal (Ctrl+`)", fn: () => setTerminalOpen((v) => !v) }, { label: "Toggle Gemini Agent (Ctrl+Alt+B)", fn: () => setAgentOpen((v) => !v) }, { label: "Command Palette (Ctrl+Shift+P)", fn: () => setCmdPaletteOpen(true) }] },
            { name: "Go", items: [{ label: "Go to File... (Ctrl+P)", fn: () => setQuickOpen(true) }, { label: "Rebuild File Index", fn: () => tutudevApi.ideRefreshIndex(rootPath).then((n) => showToast(`Index: ${n} file`)) }] },
            { name: "Terminal", items: [{ label: "Toggle Terminal (Ctrl+`)", fn: () => setTerminalOpen((v) => !v) }] },
            { name: "Help", items: [{ label: "Keyboard Shortcuts (?)", fn: () => setShortcutHelpOpen(true) }] },
          ].map((menu) => (
            <div key={menu.name} style={{ position: "relative" }}>
              <button
                className="pixel-btn"
                style={{ padding: "3px 7px", fontSize: 11.5, border: "none", background: activeMenuDropdown === menu.name ? "#2a2d2e" : "transparent", color: "#ccc" }}
                onClick={() => setActiveMenuDropdown((curr) => (curr === menu.name ? null : menu.name))}
              >
                {menu.name}
              </button>
              {activeMenuDropdown === menu.name && (
                <div style={{ position: "absolute", top: "100%", left: 0, zIndex: 50, minWidth: 220, background: "#252526", border: "1px solid #3c3c3c", borderRadius: 4, padding: 4, display: "flex", flexDirection: "column", gap: 2 }}>
                  {menu.items.map((it) => (
                    <button
                      key={it.label}
                      className="pixel-btn"
                      style={{ justifyContent: "flex-start", fontSize: 11.5, padding: "4px 8px", border: "none" }}
                      onClick={() => {
                        setActiveMenuDropdown(null);
                        it.fn();
                      }}
                    >
                      {it.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Center Command Center Search + Project Selector */}
        <div style={{ display: "flex", alignItems: "center", gap: 6, flex: "1 1 280px", maxWidth: 460 }}>
          <button
            className="pixel-btn"
            style={{ flex: 1, justifyContent: "center", padding: "3px 10px", fontSize: 11.5, background: "#252526", borderColor: "#3c3c3c", color: "#ccc" }}
            onClick={() => setQuickOpen(true)}
            title="Cari file project (Ctrl+P)"
          >
            <Search size={12} color="#858585" /> {projName} (Ctrl+P)
          </button>
          <select
            className="pixel-select"
            style={{ maxWidth: 160, padding: "3px 6px", fontSize: 11.5 }}
            value={rootPath}
            onChange={(e) => setRootPath(e.target.value)}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.path}>{p.name}</option>
            ))}
            {!projects.some((p) => p.path === rootPath) && <option value={rootPath}>{rootPath}</option>}
          </select>
        </div>

        {/* Right Layout Toggles */}
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <button className="pixel-btn" style={{ padding: 4, border: "none" }} title="Prettier Format (Shift+Alt+F)" onClick={handleFormatDocument}><Wand2 size={14} color="#c084fc" /></button>
          <button className="pixel-btn" style={{ padding: 4, border: "none" }} title="Toggle Left Sidebar (Ctrl+B)" onClick={() => setSidebarOpen((v) => !v)}><PanelLeft size={14} color={sidebarOpen ? "#fff" : "#858585"} /></button>
          <button className="pixel-btn" style={{ padding: 4, border: "none" }} title="Toggle Terminal (Ctrl+`)" onClick={() => setTerminalOpen((v) => !v)}><PanelBottom size={14} color={terminalOpen ? "#fff" : "#858585"} /></button>
          <button className="pixel-btn" style={{ padding: 4, border: "none" }} title="Toggle Gemini Agent (Ctrl+Alt+B)" onClick={() => setAgentOpen((v) => !v)}><PanelRight size={14} color={agentOpen ? "#38bdf8" : "#858585"} /></button>
          <button className="pixel-btn" style={{ padding: 4, border: "none" }} title="Open in Full VS Code" onClick={() => onOpenExternalVscode(rootPath)}><ExternalLink size={14} color="#858585" /></button>
        </div>
      </div>

      {/* Main 4-region VS Code Workbench */}
      <div style={{ display: "grid", gridTemplateColumns: gridCols, minHeight: 590 }}>
        {/* Activity Bar */}
        <div style={{ background: "#181818", borderRight: "1px solid #2b2b2b", display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 8, gap: 6 }}>
          <button className="pixel-btn" style={{ padding: 7, border: "none", background: sidebarOpen && activity === "explorer" ? "#2a2d2e" : "transparent" }} title="Explorer (Ctrl+Shift+E)" onClick={() => { setActivity("explorer"); setSidebarOpen((v) => (activity === "explorer" ? !v : true)); }}>
            <Files size={17} color={activity === "explorer" ? "#fff" : "#858585"} />
          </button>
          <button className="pixel-btn" style={{ padding: 7, border: "none", background: sidebarOpen && activity === "search" ? "#2a2d2e" : "transparent" }} title="Search (Ctrl+Shift+F)" onClick={() => { setActivity("search"); setSidebarOpen(true); }}>
            <Search size={17} color={activity === "search" ? "#fff" : "#858585"} />
          </button>
          <button className="pixel-btn" style={{ padding: 7, border: "none", position: "relative", background: sidebarOpen && activity === "git" ? "#2a2d2e" : "transparent" }} title="Source Control (Ctrl+Shift+G)" onClick={() => { setActivity("git"); setSidebarOpen(true); refreshGit(rootPath); }}>
            <GitBranch size={17} color={activity === "git" ? "#fff" : "#858585"} />
            {gitChanges.length > 0 && (
              <span style={{ position: "absolute", bottom: 2, right: 2, fontSize: 9, background: "#007acc", color: "#fff", borderRadius: 8, padding: "0 4px" }}>{gitChanges.length}</span>
            )}
          </button>
          <button className="pixel-btn" style={{ padding: 7, border: "none", position: "relative", background: sidebarOpen && activity === "bugtrace" ? "#2a2d2e" : "transparent" }} title="Bug Trace" onClick={() => { setActivity("bugtrace"); setSidebarOpen(true); if (bugsList.length === 0) loadBugTrace(); }}>
            <Bug size={17} color={activity === "bugtrace" ? "#67A6FF" : "#858585"} />
            {bugsList.length > 0 && (
              <span style={{ position: "absolute", bottom: 2, right: 2, fontSize: 9, background: "#6e56cf", color: "#fff", borderRadius: 8, padding: "0 4px" }}>{bugsList.length}</span>
            )}
          </button>
          <button className="pixel-btn" style={{ padding: 7, border: "none", background: sidebarOpen && activity === "nova" ? "#2a2d2e" : "transparent" }} title="Nova CI/CD Deploys" onClick={() => { setActivity("nova"); setSidebarOpen(true); if (novaRuns.length === 0) loadNovaRuns(); }}>
            <Rocket size={17} color={activity === "nova" ? "#43D99A" : "#858585"} />
          </button>
          <button className="pixel-btn" style={{ padding: 7, border: "none", background: sidebarOpen && activity === "extensions" ? "#2a2d2e" : "transparent" }} title="Extensions" onClick={() => { if (extensions.length === 0) onLoadExtensions(); setActivity("extensions"); setSidebarOpen(true); }}>
            <Puzzle size={17} color={activity === "extensions" ? "#fff" : "#858585"} />
          </button>
        </div>

        {/* Left Sidebar */}
        {sidebarOpen && (
          <div style={{ background: "#252526", borderRight: "1px solid #2b2b2b", display: "flex", flexDirection: "column", maxHeight: 620, overflowY: "auto", padding: 8, gap: 10 }}>
            {activity === "explorer" && (
              <>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, fontWeight: 700, color: "#ccc", marginBottom: 4 }}>
                    <span>SOURCE CONTROL: CHANGES ({gitChanges.length})</span>
                    <button className="pixel-btn" style={{ padding: 2, border: "none" }} onClick={() => refreshGit(rootPath)}><RefreshCw size={11} /></button>
                  </div>
                  <div style={{ maxHeight: 110, overflowY: "auto", display: "flex", flexDirection: "column", gap: 2 }}>
                    {gitChanges.slice(0, 12).map((ch) => (
                      <div key={ch.path} style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, padding: "2px 4px", cursor: "pointer" }} onClick={() => openDiffTab(ch.path)}>
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: ch.status === "U" ? "#4ade80" : "#fbbf24" }}>{ch.path.split(/[\\/]/).pop()}</span>
                        <span style={{ fontSize: 10, fontWeight: 700, color: ch.status === "U" ? "#4ade80" : "#fbbf24" }}>{ch.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div style={{ borderTop: "1px solid #333", paddingTop: 6 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#ccc", marginBottom: 4 }}>EXPLORER</div>
                  {renderTree(rootPath)}
                </div>
                {gitCommits.length > 0 && (
                  <div style={{ borderTop: "1px solid #333", paddingTop: 6 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, fontWeight: 700, color: "#ccc", marginBottom: 4 }}>
                      <span>SOURCE CONTROL: GRAPH ({gitCommits.length})</span>
                      <button
                        className="pixel-btn"
                        style={{ padding: "1px 5px", fontSize: 10 }}
                        onClick={() => {
                          const next = Math.min(commitLimit + 50, 200);
                          setCommitLimit(next);
                          refreshGit(rootPath, next);
                        }}
                      >
                        +50
                      </button>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 200, overflowY: "auto" }}>
                      {gitCommits.map((c) => (
                        <div
                          key={c.hash}
                          style={{ fontSize: 11, color: "#bdbdbd", display: "flex", flexDirection: "column", gap: 2, padding: "3px 4px", borderRadius: 4, cursor: "pointer", background: "#1e1e1e" }}
                          onClick={() => openCommitTab(c)}
                          title={`${c.hash} · ${c.author} (${c.time_ago})\nKlik untuk lihat detail diff`}
                        >
                          <div style={{ display: "flex", gap: 5, alignItems: "center" }}>
                            <GitCommitHorizontal size={12} color="#38bdf8" />
                            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>{c.message}</span>
                          </div>
                          {c.refs && (
                            <span className="font-mono" style={{ fontSize: 9.5, color: "#79c0ff", paddingLeft: 17 }}>{c.refs}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {activity === "search" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#ccc" }}>SEARCH (CTRL+SHIFT+F)</div>
                <form onSubmit={(e) => { e.preventDefault(); tutudevApi.ideGrepFiles(rootPath, grepQuery).then(setGrepMatches); }} style={{ display: "flex", gap: 4 }}>
                  <input className="pixel-input font-mono" style={{ flex: 1 }} placeholder="Cari teks..." value={grepQuery} onChange={(e) => setGrepQuery(e.target.value)} />
                  <button type="submit" className="pixel-btn primary" style={{ padding: "4px 8px", fontSize: 11 }}>Go</button>
                </form>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {grepMatches.map((m, i) => (
                    <button key={`${m.path}:${m.line_number}:${i}`} className="pixel-btn" style={{ flexDirection: "column", alignItems: "flex-start", padding: 5, fontSize: 11, border: "none" }} onClick={() => openFile({ name: m.name, path: m.path, is_dir: false, size_bytes: 0 })}>
                      <span style={{ color: "#38bdf8", fontWeight: 600 }}>{m.name}:{m.line_number}</span>
                      <span className="font-mono" style={{ fontSize: 10.5, opacity: 0.8, overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{m.line_text}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activity === "git" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, fontWeight: 700, color: "#ccc" }}>
                  <span>SOURCE CONTROL ({gitBranch})</span>
                  <button className="pixel-btn" style={{ padding: 2, border: "none" }} onClick={() => refreshGit(rootPath)}><RefreshCw size={12} /></button>
                </div>
                <input className="pixel-input" placeholder="Commit message..." value={commitMsg} onChange={(e) => setCommitMsg(e.target.value)} />
                <div style={{ display: "flex", gap: 4 }}>
                  <button className="pixel-btn primary" style={{ flex: 1, fontSize: 11 }} onClick={() => tutudevApi.ideGitCommit(rootPath, commitMsg).then((m) => { setCommitMsg(""); showToast(m); refreshGit(rootPath); }).catch((e) => showToast(String(e)))}>Commit</button>
                  <button className="pixel-btn" style={{ fontSize: 11 }} onClick={() => tutudevApi.runGitAction(rootPath, "pull").then((m) => { showToast(m); refreshGit(rootPath); })}>Pull</button>
                </div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#aaa", marginTop: 4 }}>CHANGES ({gitChanges.length})</div>
                {gitChanges.map((ch) => (
                  <div key={ch.path} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 4, fontSize: 11.5 }}>
                    <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", cursor: "pointer", color: ch.status === "U" ? "#4ade80" : "#fbbf24" }} onClick={() => openDiffTab(ch.path)}>{ch.path}</span>
                    <button className="pixel-btn" style={{ padding: "2px 4px" }} onClick={() => tutudevApi.ideGitStage(rootPath, ch.path).then(() => refreshGit(rootPath))}><Plus size={11} /></button>
                    <button className="pixel-btn" style={{ padding: "2px 4px" }} onClick={() => tutudevApi.ideGitDiscard(rootPath, ch.path).then(() => refreshGit(rootPath))}><RotateCcw size={11} /></button>
                  </div>
                ))}
              </div>
            )}

            {activity === "bugtrace" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, fontWeight: 700, color: "#ccc" }}>
                  <span>BUG TRACE</span>
                  <button className="pixel-btn" style={{ padding: 2, border: "none" }} onClick={() => loadBugTrace()}><RefreshCw size={12} /></button>
                </div>
                {bugProjects.length > 0 && (
                  <select
                    className="pixel-select"
                    value={selectedBugProjectId ?? ""}
                    onChange={(e) => {
                      const nextId = Number(e.target.value);
                      setSelectedBugProjectId(nextId);
                      localStorage.setItem("tutucode_bug_project_id", String(nextId));
                      loadBugTrace(nextId);
                    }}
                  >
                    {bugProjects.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
                  <button className={`pixel-btn ${bugTab === "bug" ? "primary" : ""}`} style={{ fontSize: 11, padding: "4px 6px" }} onClick={() => setBugTab("bug")}>
                    Bug ({bugsList.length})
                  </button>
                  <button className={`pixel-btn ${bugTab === "action" ? "primary" : ""}`} style={{ fontSize: 11, padding: "4px 6px" }} onClick={() => setBugTab("action")}>
                    Action ({actionsList.length})
                  </button>
                </div>
                <input className="pixel-input" placeholder="Number, title, person..." value={bugSearch} onChange={(e) => setBugSearch(e.target.value)} />
                <select className="pixel-select" value={bugStatusFilter} onChange={(e) => setBugStatusFilter(e.target.value)}>
                  <option value="not_done">Not done</option>
                  <option value="all">All</option>
                  <option value="open">Open</option>
                  <option value="on_progress">On Progress</option>
                  <option value="hold">Hold</option>
                </select>
                {bugTraceError && <div style={{ fontSize: 11, color: "#fca5a5" }}>{bugTraceError}</div>}
                {bugLoading && <div style={{ fontSize: 11, color: "#79c0ff" }}>Memuat tiket...</div>}
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {(bugTab === "bug" ? bugsList : actionsList)
                    .filter((b) => {
                      if (!b || typeof b !== "object") return false;
                      const st = String(b.status ?? "open").toLowerCase();
                      if (bugStatusFilter === "not_done" && (st === "done" || st === "1")) return false;
                      if (bugStatusFilter !== "not_done" && bugStatusFilter !== "all" && st !== bugStatusFilter) return false;
                      if (bugSearch.trim()) {
                        const q = bugSearch.toLowerCase();
                        return `${b.id ?? ""} ${String(b.title ?? "")} ${String(b.author ?? "")}`.toLowerCase().includes(q);
                      }
                      return true;
                    })
                    .map((b) => {
                      const stStr = String(b.status ?? "open");
                      const color = BUG_STATUS_COLOR[stStr.toLowerCase()] ?? "#67A6FF";
                      const isSel = activeTicket?.id === b.id;
                      return (
                        <div
                          key={b.id}
                          style={{
                            padding: 8,
                            borderRadius: 6,
                            background: isSel ? "#2a2d3e" : "#1e1e1e",
                            border: `1px solid ${isSel ? "#6e56cf" : "#333"}`,
                            cursor: "pointer",
                            display: "flex",
                            flexDirection: "column",
                            gap: 4,
                          }}
                          onClick={() => {
                            setActiveTicket(b);
                            setAgentOpen(true);
                          }}
                        >
                          <div style={{ fontSize: 10.5, color: "#8b949e" }}>
                            #{b.id}{b.author ? `, ${b.author}` : ""}
                          </div>
                          <div style={{ fontSize: 11.5, fontWeight: 600, color: "#e2e8f0" }}>{String(b.title ?? "-")}</div>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 2 }}>
                            <span style={{ fontSize: 10, padding: "1px 6px", borderRadius: 4, background: `${color}22`, color }}>
                              {stStr}
                            </span>
                            <button
                              type="button"
                              className="pixel-btn primary"
                              style={{ padding: "2px 7px", fontSize: 10 }}
                              onClick={async (e) => {
                                e.stopPropagation();
                                setActiveTicket(b);
                                setAgentOpen(true);
                                const toolName = bugTab === "bug" ? "update-bug-status" : "update-action-item-status";
                                const idKey = bugTab === "bug" ? "bug_id" : "action_item_id";
                                tutudevApi
                                  .mcpCallTool("bug-trace", toolName, {
                                    [idKey]: b.id,
                                    status: "on_progress",
                                    note: "Sedang dianalisa & diperbaiki via TutuCode Agent (mengikuti BUG_FIX_WORKFLOW_RULE.md).",
                                  })
                                  .then(() => {
                                    showToast(`#${b.id} -> on_progress`);
                                    loadBugTrace();
                                  })
                                  .catch(() => {});
                                setChatInput(
                                  `Perbaiki tiket #${b.id} (${String(b.title ?? "")}) sesuai BUG_FIX_WORKFLOW_RULE.md: jangan ubah ke ready_test, cukup update status ke on_progress beserta penjelasan perbaikannya.`,
                                );
                              }}
                            >
                              🔧 Perbaiki
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {activity === "nova" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, fontWeight: 700, color: "#ccc" }}>
                  <span>NOVA CI/CD DEPLOYS</span>
                  <button className="pixel-btn" style={{ padding: 2, border: "none" }} onClick={loadNovaRuns}><RefreshCw size={12} /></button>
                </div>
                {novaError && <div style={{ fontSize: 11, color: "#fca5a5" }}>{novaError}</div>}
                {novaLoading && <div style={{ fontSize: 11, color: "#79c0ff" }}>Memuat deploys...</div>}
                {novaRuns.map((r) => {
                  const col = NOVA_STATUS_COLOR[r.status] ?? "#858585";
                  return (
                    <div key={r.id} style={{ padding: 8, borderRadius: 6, background: "#1e1e1e", border: "1px solid #333", display: "flex", flexDirection: "column", gap: 3 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, fontWeight: 700, color: "#e2e8f0" }}>
                          <span style={{ width: 7, height: 7, borderRadius: "50%", background: col, display: "inline-block" }} />
                          {r.project}
                        </span>
                        <span className="font-mono" style={{ fontSize: 10, color: col }}>{r.status}</span>
                      </div>
                      <div style={{ fontSize: 11, color: "#9da5b4", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.message}</div>
                      <div className="font-mono" style={{ fontSize: 10, color: "#6e7681" }}>
                        {r.sha?.slice(0, 7)} {r.stage?.current ? `· ${r.stage.current}` : ""} {r.duration_secs ? `· ${Math.round(r.duration_secs)}s` : ""}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {activity === "extensions" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#ccc" }}>INSTALLED EXTENSIONS ({extensions.length})</div>
                <input className="pixel-input" placeholder="Search Extensions..." value={extSearch} onChange={(e) => setExtSearch(e.target.value)} />
                {filteredExts.map((ext) => {
                  const [pub, name] = ext.id.split(".");
                  return (
                    <div key={ext.id} style={{ padding: "6px 8px", background: "#1e1e1e", borderRadius: 4, display: "flex", flexDirection: "column", gap: 2, border: "1px solid #333" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong style={{ fontSize: 11.5, color: "#e2e8f0" }}>{name || ext.id}</strong>
                        <span className="badge ok" style={{ fontSize: 9 }}>Installed</span>
                      </div>
                      <span className="font-mono" style={{ fontSize: 10, color: "#858585" }}>{pub}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Center Editor + Bottom Terminal */}
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          {/* Tabs */}
          <div style={{ display: "flex", gap: 2, flexWrap: "wrap", background: "#252526", padding: "4px 8px", borderBottom: "1px solid #181a1f" }}>
            {tabs.map((tab) => (
              <button key={tab.path} className={`pixel-btn ${tab.path === activePath ? "primary" : ""}`} style={{ padding: "4px 9px", fontSize: 12 }} onClick={() => setActivePath(tab.path)}>
                <span>{tab.name}{tab.dirty ? " *" : ""}</span>
                <span onClick={(e) => { e.stopPropagation(); closeTab(tab.path); }} style={{ marginLeft: 5, opacity: 0.75 }}><X size={11} /></span>
              </button>
            ))}
          </div>

          {/* Breadcrumbs + GitLens Inline Blame */}
          {activeTab && (
            <div className="font-mono" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "3px 12px", fontSize: 11, background: "#1e1e1e", color: "#9da5b4", borderBottom: "1px solid #2b2b2b" }}>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {activeTab.path.replace(`${rootPath}\\`, "").split(/[\\/]/).join(" › ")}
              </span>
              {blameInfo && (
                <span style={{ color: "#6b7280", fontSize: 10.5, whiteSpace: "nowrap", marginLeft: 12 }}>
                  GitLens: {blameInfo.author}, {blameInfo.time_ago} · {blameInfo.summary}
                </span>
              )}
            </div>
          )}

          {/* CodeMirror Editor */}
          <div style={{ flex: 1, overflow: "auto", minHeight: terminalOpen ? 310 : 500, maxHeight: terminalOpen ? 360 : 560 }}>
            {activeTab ? (
              <CodeMirror
                value={activeTab.content}
                height={terminalOpen ? "340px" : "540px"}
                theme="none"
                extensions={cmExtensions}
                readOnly={!!activeTab.isDiff}
                onChange={(val) => {
                  if (activeTab.isDiff) return;
                  setTabs((prev) => prev.map((t) => (t.path === activeTab.path ? { ...t, content: val, dirty: true } : t)));
                }}
                onUpdate={(update) => {
                  const pos = update.state.selection.main.head;
                  const line = update.state.doc.lineAt(pos);
                  setCursorInfo({ ln: line.number, col: pos - line.from + 1 });
                }}
                basicSetup={{ lineNumbers: true, highlightActiveLineGutter: true, highlightActiveLine: true, foldGutter: true, bracketMatching: true, closeBrackets: true, autocompletion: true, indentOnInput: true, tabSize: 2 }}
              />
            ) : (
              <div style={{ color: "#9da5b4", fontSize: 13, padding: 24 }}>
                Tekan <strong>Ctrl+P</strong> untuk Quick Open, <strong>Ctrl+Shift+P</strong> untuk Command Palette, atau <strong>Ctrl+Alt+B</strong> untuk panel Gemini Agent di kanan.
              </div>
            )}
          </div>

          {/* Bottom Integrated Terminal */}
          {terminalOpen && (
            <div style={{ borderTop: "1px solid #333", background: "#181818", display: "flex", flexDirection: "column", height: 190 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "3px 10px", background: "#212121", borderBottom: "1px solid #2b2b2b", fontSize: 11 }}>
                <div style={{ display: "flex", gap: 10 }}>
                  <button className="pixel-btn" style={{ padding: "2px 6px", fontSize: 11, border: "none", color: bottomTab === "problems" ? "#fff" : "#888" }} onClick={() => setBottomTab("problems")}>Problems</button>
                  <button className="pixel-btn" style={{ padding: "2px 6px", fontSize: 11, border: "none", color: bottomTab === "output" ? "#fff" : "#888" }} onClick={() => setBottomTab("output")}>Output</button>
                  <button className="pixel-btn" style={{ padding: "2px 6px", fontSize: 11, border: "none", color: bottomTab === "terminal" ? "#fff" : "#888", borderBottom: bottomTab === "terminal" ? "1px solid #007acc" : "none" }} onClick={() => setBottomTab("terminal")}>Terminal</button>
                </div>
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <span className="font-mono" style={{ fontSize: 10.5, color: "#4ade80" }}>pwsh</span>
                  <button className="pixel-btn" style={{ padding: "2px 6px", fontSize: 10 }} onClick={() => navigator.clipboard.writeText(termLines.join("\n"))}>Copy</button>
                  <button className="pixel-btn" style={{ padding: "2px 6px", fontSize: 10 }} onClick={() => setTermLines([])}>Clear</button>
                  <button className="pixel-btn" style={{ padding: "2px 4px", border: "none" }} onClick={() => setTerminalOpen(false)}><X size={12} /></button>
                </div>
              </div>
              <div className="font-mono" style={{ flex: 1, overflowY: "auto", padding: "6px 10px", fontSize: 11.5, color: "#d4d4d4", whiteSpace: "pre-wrap" }}>
                {bottomTab === "terminal"
                  ? termLines.map((l, i) => <div key={i}>{l}</div>)
                  : bottomTab === "problems"
                    ? <div style={{ color: "#858585" }}>0 errors, 0 warnings (Prettier ready via Shift+Alt+F).</div>
                    : <div>{toast || "Output ready."}</div>}
              </div>
              <form onSubmit={runTerminal} style={{ display: "flex", borderTop: "1px solid #2b2b2b", padding: "4px 8px", gap: 6 }}>
                <span className="font-mono" style={{ fontSize: 11.5, color: "#4ade80", alignSelf: "center" }}>&gt;</span>
                <input
                  className="pixel-input font-mono"
                  style={{ flex: 1, padding: "3px 6px", fontSize: 12, background: "transparent", border: "none" }}
                  placeholder="Jalankan perintah (php artisan, npm, git, composer)..."
                  value={termInput}
                  disabled={termBusy}
                  onChange={(e) => setTermInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "v") {
                      e.preventDefault();
                      navigator.clipboard.readText().then((txt) => setTermInput((prev) => prev + txt));
                    } else if (e.key === "ArrowUp" && termHistory.length > 0) {
                      e.preventDefault();
                      const next = Math.min(histIdx + 1, termHistory.length - 1);
                      setHistIdx(next);
                      setTermInput(termHistory[next]);
                    } else if (e.key === "ArrowDown") {
                      e.preventDefault();
                      const next = histIdx - 1;
                      setHistIdx(next);
                      setTermInput(next >= 0 ? termHistory[next] : "");
                    }
                  }}
                />
              </form>
            </div>
          )}
        </div>

        {/* Right AI Agent Chat Panel (Gemini / Ollama / OpenRouter / OpenAI) */}
        {agentOpen && (
          <div style={{ background: "#252526", borderLeft: "1px solid #2b2b2b", display: "flex", flexDirection: "column", maxHeight: 620 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 10px", borderBottom: "1px solid #333", fontSize: 12 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, color: "#38bdf8" }}>
                <Sparkles size={14} /> {agentProvider === "gemini" ? "Gemini Agent" : agentProvider.toUpperCase()}
              </span>
              <div style={{ display: "flex", gap: 4 }}>
                <button className="pixel-btn" style={{ padding: "2px 6px", fontSize: 11 }} onClick={() => setShowAgentSettings((v) => !v)}>⚙ Login/Key</button>
                <button className="pixel-btn" style={{ padding: "2px 4px", border: "none" }} onClick={() => setAgentOpen(false)}><X size={12} /></button>
              </div>
            </div>

            {showAgentSettings && (
              <div className="tutu-popover" style={{ padding: 8, background: "#1e1e1e", borderBottom: "1px solid #333", display: "flex", flexDirection: "column", gap: 6, position: "relative" }}>
                <button
                  type="button"
                  className="pixel-btn"
                  style={{ justifyContent: "space-between", fontSize: 11.5, padding: "6px 8px" }}
                  onClick={() => setProviderMenuOpen((v) => !v)}
                >
                  <span>
                    {AGENT_OPTIONS.find((o) => o.id === agentProvider)?.icon}{" "}
                    {AGENT_OPTIONS.find((o) => o.id === agentProvider)?.label}
                  </span>
                  <span className="badge ok" style={{ fontSize: 9.5 }}>
                    {AGENT_OPTIONS.find((o) => o.id === agentProvider)?.badge}
                  </span>
                </button>
                {providerMenuOpen && (
                  <div className="tutu-popover" style={{ position: "absolute", top: 42, left: 8, right: 8, zIndex: 40, background: "#252526", border: "1px solid #3c3c3c", borderRadius: 6, padding: 4, display: "flex", flexDirection: "column", gap: 2 }}>
                    {AGENT_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`pixel-btn ${agentProvider === opt.id ? "primary" : ""}`}
                        style={{ justifyContent: "space-between", fontSize: 11.5, padding: "5px 8px", border: "none" }}
                        onClick={() => {
                          setAgentProvider(opt.id);
                          setAgentModel(opt.defaultModel);
                          setProviderMenuOpen(false);
                        }}
                      >
                        <span>{opt.icon} {opt.label}</span>
                        <span className="badge" style={{ fontSize: 9 }}>{opt.badge}</span>
                      </button>
                    ))}
                  </div>
                )}
                {agentProvider !== "gemini-cli" && agentProvider !== "claude-cli" && (
                  <input className="pixel-input font-mono" placeholder="Model (mis. gemini-2.5-flash)" value={agentModel} onChange={(e) => setAgentModel(e.target.value)} />
                )}
                {agentProvider !== "ollama" && agentProvider !== "gemini-cli" && agentProvider !== "claude-cli" && (
                  <input className="pixel-input font-mono" type="password" placeholder="API Key (tersimpan lokal)" value={agentApiKey} onChange={(e) => setAgentApiKey(e.target.value)} />
                )}
                <button
                  className="pixel-btn primary"
                  style={{ fontSize: 11 }}
                  onClick={() => {
                    localStorage.setItem("tutucode_agent_provider", agentProvider);
                    localStorage.setItem("tutucode_agent_model", agentModel);
                    localStorage.setItem("tutucode_agent_key", agentApiKey);
                    setShowAgentSettings(false);
                    setProviderMenuOpen(false);
                    showToast(`Agent ${agentProvider} (${agentModel}) siap!`);
                  }}
                >
                  Simpan Konfigurasi
                </button>
              </div>
            )}

            <div style={{ flex: 1, overflowY: "auto", padding: 10, display: "flex", flexDirection: "column", gap: 8 }}>
              {chatMessages.length === 0 && !chatBusy ? (
                <div className="tutu-fade-in" style={{ textAlign: "center", color: "#9da5b4", fontSize: 12, marginTop: 30, display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                  <Bot size={28} color="#38bdf8" />
                  <strong style={{ color: "#e2e8f0", fontSize: 14 }}>TutuCode AI ({agentProvider})</strong>
                  <span>Tanya soal kode, refactor, atau debug. Mendukung <strong>Ctrl+O</strong> expand/collapse.</span>
                </div>
              ) : (
                chatMessages.map((m, i) => (
                  <div key={i} className="tutu-fade-in" style={{ padding: 9, borderRadius: 8, background: m.role === "user" ? "#6e56cf" : "#161b22", border: `1px solid ${m.role === "user" ? "#8973e8" : "#30363d"}`, color: m.role === "user" ? "#ffffff" : "#c9d1d9", fontSize: 12 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: m.role === "user" ? "#e9d5ff" : "#8b949e", marginBottom: 4 }}>
                      <span>{m.role === "user" ? "You" : `✦ ${agentModel}`}</span>
                      {m.role === "assistant" && (
                        <button className="pixel-btn" style={{ padding: "1px 4px", fontSize: 10, border: "none" }} onClick={() => { navigator.clipboard.writeText(m.text); showToast("Disalin!"); }}><Copy size={10} /></button>
                      )}
                    </div>
                    {m.role === "assistant"
                      ? renderMarkdownMessage(
                          m.text,
                          !!expandedMsgs[i],
                          () => setExpandedMsgs((prev) => ({ ...prev, [i]: !prev[i] })),
                          (txt) => { navigator.clipboard.writeText(txt); showToast("Kode disalin!"); },
                          activeTab && !activeTab.isDiff
                            ? (code) => {
                                setTabs((prev) =>
                                  prev.map((t) =>
                                    t.path === activeTab.path ? { ...t, content: `${t.content}\n${code}`, dirty: true } : t,
                                  ),
                                );
                                showToast(`Disisipkan ke ${activeTab.name}`);
                              }
                            : undefined,
                        )
                      : <div style={{ whiteSpace: "pre-wrap" }}>{m.text}</div>}
                  </div>
                ))
              )}
              {chatBusy && (
                <div className="tutu-fade-in" style={{ padding: 10, borderRadius: 6, background: "#161b22", border: "1px solid #30363d", display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11.5, color: "#79c0ff" }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span className="tutu-thinking-dots"><span /><span /><span /></span>
                      {agentProvider === "gemini-cli" ? "Gemini sedang berpikir..." : "Memproses..."}
                    </span>
                    <span className="font-mono" style={{ fontSize: 10.5, color: "#8b949e" }}>{chatElapsed.toFixed(1)}s</span>
                  </div>
                  <div className="tutu-shimmer-bar" />
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <form onSubmit={sendAgentPrompt} style={{ padding: 8, borderTop: "1px solid #333", display: "flex", flexDirection: "column", gap: 6, background: "#1e1e1e" }}>
              {activeTicket && (
                <div style={{ display: "flex", flexDirection: "column", gap: 4, padding: "5px 7px", background: "#252526", borderRadius: 6, border: "1px solid #3c3c3c" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11 }}>
                    <span style={{ fontWeight: 700, color: "#e2e8f0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      #{activeTicket.id} {activeTicket.title}
                    </span>
                    <button type="button" className="pixel-btn" style={{ padding: 1, border: "none" }} onClick={() => setActiveTicket(null)}><X size={11} /></button>
                  </div>
                  <div style={{ display: "flex", gap: 8, fontSize: 10.5 }}>
                    {(["Agent", "Review", "Commit"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        className="pixel-btn"
                        style={{ padding: "1px 6px", fontSize: 10.5, border: "none", color: agentTicketTab === t ? "#fff" : "#858585", borderBottom: agentTicketTab === t ? "1px solid #6e56cf" : "none" }}
                        onClick={() => setAgentTicketTab(t)}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeTab && (
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <label style={{ fontSize: 10.5, color: "#9da5b4", display: "flex", alignItems: "center", gap: 4, background: "#252526", padding: "2px 7px", borderRadius: 4, border: "1px solid #3c3c3c" }}>
                    <input type="checkbox" checked={attachActiveFile} onChange={(e) => setAttachActiveFile(e.target.checked)} />
                    <span>{activeTab.name}</span>
                  </label>
                </div>
              )}

              <div style={{ display: "flex", gap: 6 }}>
                <input
                  className="pixel-input"
                  style={{ flex: 1, fontSize: 12 }}
                  placeholder="Ctrl+Enter untuk kirim..."
                  value={chatInput}
                  disabled={chatBusy}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                      e.preventDefault();
                      sendAgentPrompt(e as unknown as React.FormEvent);
                    }
                  }}
                />
                <button type="submit" className="pixel-btn primary" style={{ padding: "4px 10px" }} disabled={chatBusy}><Send size={13} /></button>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 10.5, flexWrap: "wrap", gap: 4 }}>
                <div style={{ display: "flex", gap: 4 }}>
                  {(["Plan", "Ask", "Edit", "Bypass"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      className="pixel-btn"
                      style={{
                        padding: "1px 6px",
                        fontSize: 10,
                        border: "none",
                        background: agentMode === m ? (m === "Bypass" ? "#7f1d1d" : "#37373d") : "transparent",
                        color: agentMode === m ? (m === "Bypass" ? "#fca5a5" : "#fff") : "#858585",
                      }}
                      onClick={() => setAgentMode(m)}
                    >
                      {m}
                    </button>
                  ))}
                </div>
                <select
                  className="pixel-select font-mono"
                  style={{ padding: "1px 4px", fontSize: 10 }}
                  value={agentEffort}
                  onChange={(e) => setAgentEffort(e.target.value as "low" | "medium" | "high")}
                >
                  <option value="high">high</option>
                  <option value="medium">medium</option>
                  <option value="low">low</option>
                </select>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* VS Code Toast Notification */}
      {toast && (
        <div style={{ position: "fixed", bottom: 36, right: 20, zIndex: 998, background: "#252526", border: "1px solid #007acc", color: "#fff", padding: "8px 12px", borderRadius: 6, fontSize: 12, boxShadow: "0 4px 16px rgba(0,0,0,0.5)" }}>
          {toast}
        </div>
      )}

      {/* Bottom VS Code Status Bar */}
      <div className="font-mono" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "3px 10px", fontSize: 11, background: "#007acc", color: "#fff" }}>
        <div style={{ display: "flex", gap: 12 }}>
          <span>⎇ {gitBranch} · {gitChanges.length} changes</span>
          <span>Prettier: {formatOnSave ? "OnSave" : "Shift+Alt+F"}</span>
        </div>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <span>Ln {cursorInfo.ln}, Col {cursorInfo.col} · Spaces: 2 · UTF-8 · CRLF · {langMeta.label}</span>
          <button className="pixel-btn" style={{ padding: "0 4px", border: "none", background: "transparent", color: "#fff" }} onClick={() => setShortcutHelpOpen(true)} title="Keyboard Shortcuts">
            <HelpCircle size={12} />
          </button>
        </div>
      </div>
    </div>
  );
};
