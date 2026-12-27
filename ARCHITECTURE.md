# TutuDev — Arsitektur & Spesifikasi Sistem

> **TutuDev** adalah *All-in-One Dev Cockpit* ultra-ringan untuk Windows (Tauri v2 + Rust + React TypeScript) bergaya **Pixel Art** dengan maskot **Tutu si Kucing Oren**. Dirancang untuk memangkas konsumsi RAM harian fullstack developer (Laravel / PHP, React TS, Go, PostgreSQL, MySQL, Docker/WSL2, SSH, dan VS Code).

---

## 1. Prinsip Desain & Target Performa
- **Idle RAM Aplikasi:** ~45–95 MB (menggunakan WebView2 bawaan Windows, bukan Electron).
- **Ukuran Installer Windows:** ~5–12 MB (`.exe` NSIS & `.msi`).
- **Hemat RAM Sistem:** Menjalankan *hanya* runtime & database yang dibutuhkan project aktif, auto-sleep service idle, bounded log buffer (maks 300 baris/service), dan kontrol WSL2/Docker tanpa Docker Desktop GUI.
- **UI/UX Pixel yang Tidak Kaku:**
  - Sidebar memiliki micro-animation halus saat hover/active, collapsible rail, serta indikator status hidup (*purring dot*).
  - **Multi-Theme Switcher:** Bebas ganti tema langsung dari sidebar (*Oren Pixel*, *Calico Cream*, *Matcha Cat*, *Midnight Cyber*).

---

## 2. Arsitektur Codebase (Clean Modular + Feature-Sliced Design)

```text
tutudev/
├── ARCHITECTURE.md                     # Dokumen arsitektur tunggal (source of truth)
├── Cargo.toml                          # Cargo workspace root (profile.release opt-level="s", LTO)
├── package.json                        # React 18 + TypeScript + Vite + Tauri v2 CLI
├── .github/workflows/
│   └── build-windows.yml               # GitHub Actions build .exe (NSIS) & .msi Windows
│
├── crates/
│   ├── tutudev-domain/                 # Pure Domain Entities & Contracts (Zero I/O)
│   │   └── src/
│   │       ├── lib.rs
│   │       ├── project.rs              # ProjectItem, StackKind, ProjectRunPlan
│   │       ├── service.rs              # ServiceDefinition, ServiceStatus, ProfileDef
│   │       ├── php.rs                  # PhpInstallation, PhpExtensionToggle
│   │       ├── ssh.rs                  # SshHost, SshSnippet, SshSessionInfo
│   │       ├── vscode.rs               # VsCodeExtension, VsCodeProfile
│   │       ├── database.rs             # DbDriver, DbConnection, TableSummary, QueryResult
│   │       └── system.rs               # SystemSnapshot, ProcessMemoryInfo, OptimizerSettings
│   │
│   └── tutudev-core/                   # Application Services & OS Adapters
│       └── src/
│           ├── lib.rs
│           ├── config.rs               # Persistensi JSON, default services/profiles, .wslconfig/my.ini
│           ├── monitor.rs              # sysinfo RAM/CPU telemetry + wsl --shutdown
│           ├── scanner.rs              # Auto-detect Laravel/React/Go/Rust & .env DB
│           ├── runtime.rs              # Process orchestrator, ring-buffer logs, auto-sleep
│           ├── php_switcher.rs         # Scan versi PHP, switch aktif, toggle php.ini
│           ├── vscode_sync.rs          # Sync `code --list-extensions` & launch profile ringan
│           ├── ssh_vault.rs            # Vault host/snippet Termius-style + parse ~/.ssh/config
│           ├── db_client.rs            # SQLite explorer (native rusqlite) + Postgres/MySQL runner
│           └── docker_ctl.rs           # Wrapper Docker Engine WSL2 / Podman CLI
│
├── src-tauri/                          # Tauri v2 Desktop Shell (IPC tipis + System Tray)
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   └── src/
│       ├── main.rs
│       ├── state.rs                    # Thread-safe AppState (Arc<Mutex<...>>)
│       └── commands.rs                 # Tauri #[tauri::command] IPC bridge
│
└── src/                                # React + TypeScript (Feature-Sliced Design)
    ├── main.tsx
    ├── app/
    │   ├── App.tsx                     # Shell utama + ThemeProvider + Lazy tab loader
    │   └── Sidebar.tsx                 # Sidebar pixel luwes (collapsible + Theme Switcher)
    ├── shared/
    │   ├── theme/
    │   │   └── themes.css              # Token CSS untuk 4 tema (Oren Pixel, Calico, Matcha, Cyber)
    │   ├── api/
    │   │   └── tutudevApi.ts           # Typed IPC bridge + Browser preview fallback
    │   └── ui/
    │       └── PixelCatMascot.tsx      # Maskot SVG Pixel Tutu (Santai / Waspada / Panik)
    └── features/                       # Lazy-loaded per menu
        ├── markas/                     # 1. Markas Tutu (Dashboard, RAM Guard, Quick Profiles)
        ├── projects/                   # 2. Projects (Klik -> Run stack yang dibutuhkan saja)
        ├── services/                   # 3. Services & PHP (Switch versi PHP + php.ini + logs)
        ├── catdb/                      # 4. CatDB (SQLite / PostgreSQL / MySQL Explorer)
        ├── ssh-vault/                  # 5. SSH Vault (Termius-style Hosts, Snippets, Multi-Tab)
        ├── docker-wsl/                 # 6. Docker & WSL2 (Container control + wsl --shutdown)
        └── optimizer/                  # 7. VS Code & Optimizer (Extension Sync, .wslconfig, CSV/MD)
```

---

## 3. Daftar 7 Menu Utama
1. **Markas Tutu** — Maskot pixel Tutu (ekspresi berubah sesuai % RAM), meteran RAM/CPU, Top Memory Processes, tombol *Tepuk Tutu (Free Up RAM)*, dan Quick Profiles.
2. **Projects** — Scan folder project, deteksi stack otomatis (`composer.json`, `package.json`, `go.mod`, `.env`), tombol **Run Stack** (nyalakan *hanya* runtime/DB project itu), dan **Open VS Code Lite**.
3. **Services & PHP** — Pengganti Laragon: switch versi PHP (`7.4 / 8.1 / 8.2 / 8.3 / 8.4`), toggle ekstensi `php.ini`, Start/Stop PostgreSQL, MySQL, Redis, Nginx, plus bounded live logs.
4. **CatDB** — Pengganti Navicat: koneksi SQLite, PostgreSQL, & MySQL, browse tabel & schema, SQL runner (row-capped), dan Export CSV.
5. **SSH Vault** — Terminal SSH ala Termius: daftar Hosts (group, tag, key `.pem`/`id_ed25519`), import `~/.ssh/config`, Snippets 1-klik, dan multi-tab terminal.
6. **Docker & WSL2** — Pengganti Docker Desktop GUI: list container, Start/Stop/Logs/Prune, dan tombol `wsl --shutdown`.
7. **VS Code & Optimizer** — Sync ekstensi VS Code ke profile hemat RAM (*Tutu-Laravel*, *Tutu-Frontend*, *Tutu-Go*), generator `.wslconfig` & `my.ini`, plus Quick CSV/Markdown Viewer.

---

## 4. Sistem Tema (Theme Switcher)
| Tema | Background | Surface | Accent | Nuansa |
|---|---|---|---|---|
| **Oren Pixel (Default)** | `#1A1614` | `#241E1B` | `#FF8A3D` | Hangat, lucu, nyaman untuk malam |
| **Calico Cream (Light)** | `#FFF9F2` | `#FFFFFF` | `#EA6D1F` | Terang lembut ala susu & biskuit |
| **Matcha Cat** | `#131B16` | `#1C2720` | `#5EEAD4` | Hijau teh sejuk, anti-silau |
| **Midnight Cyber** | `#0F121D` | `#181C2E` | `#38BDF8` | Retro terminal biru-sian |
