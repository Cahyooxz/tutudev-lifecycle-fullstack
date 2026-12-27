# TutuDev — Arsitektur & Spesifikasi Sistem

> **TutuDev** adalah *All-in-One Dev Cockpit* ultra-ringan untuk Windows (Tauri v2 + Rust + React TypeScript) bergaya **Pixel Art** dengan maskot **Tutu si Kucing Oren**. Dirancang untuk memangkas konsumsi RAM harian fullstack developer (Laravel / PHP, React TS, Go, PostgreSQL, MySQL, Docker/WSL2, SSH, dan VS Code).

---

## 1. Prinsip Desain & Target Performa
- **Idle RAM Aplikasi:** ~45–95 MB saat aktif; **~5–10 MB** dalam **Ghost Mode (System Tray)** saat UI WebView2 ditidurkan.
- **Ukuran Installer Windows:** ~5–12 MB (`.exe` NSIS & `.msi`).
- **Hemat RAM Sistem:** Menjalankan *hanya* runtime & database yang dibutuhkan project aktif, auto-sleep service idle, bounded log buffer (maks 300 baris/service), dan kontrol WSL2/Docker tanpa Docker Desktop GUI.
- **UI/UX Pixel yang Tidak Kaku:**
  - Sidebar memiliki micro-animation halus saat hover/active, collapsible rail, serta indikator status hidup (*purring dot*).
  - **Multi-Theme Switcher:** Bebas ganti tema langsung dari sidebar (*Oren Pixel*, *Calico Cream*, *Matcha Cat*, *Midnight Cyber*).

---

## 2. Arsitektur Codebase (Clean Modular + Feature-Sliced Design)

```text
tutudev/
├── ARCHITECTURE.md                     # Dokumen arsitektur & roadmap tunggal (source of truth)
├── Cargo.toml                          # Cargo workspace root (profile.release opt-level="s", LTO)
├── package.json                        # React 18 + TypeScript + Vite + Tauri v2 CLI
├── .github/workflows/
│   └── build-windows.yml               # GitHub Actions build .exe (NSIS) & .msi Windows
│
├── crates/
│   ├── tutudev-domain/                 # Pure Domain Entities & Contracts (Zero I/O)
│   │   └── src/
│   │       ├── lib.rs
│   │       ├── project.rs              # ProjectItem, StackKind, ProjectRunPlan, GitStatus
│   │       ├── service.rs              # ServiceDefinition, ServiceStatus, ProfileDef
│   │       ├── php.rs                  # PhpInstallation, PhpExtensionToggle
│   │       ├── ssh.rs                  # SshHost, SshSnippet, SshSessionInfo
│   │       ├── vscode.rs               # VsCodeExtension, VsCodeProfile
│   │       ├── database.rs             # DbDriver, DbConnection, TableSchema, QueryResult, ErdGraph
│   │       └── system.rs               # SystemSnapshot, ProcessMemoryInfo, OptimizerSettings
│   │
│   └── tutudev-core/                   # Application Services & Infrastructure Adapters
│       └── src/
│           ├── lib.rs
│           ├── config.rs               # Persistensi JSON, default services/profiles, .wslconfig/my.ini
│           ├── monitor.rs              # sysinfo RAM/CPU telemetry + wsl --shutdown + Port Sniper
│           ├── scanner.rs              # Auto-detect Laravel/React/Go/Rust & .env DB
│           ├── runtime.rs              # Process orchestrator, ring-buffer logs, auto-sleep
│           ├── php_switcher.rs         # Scan versi PHP, switch aktif, toggle php.ini
│           ├── vscode_sync.rs          # Sync `code --list-extensions` & launch profile ringan
│           ├── ssh_vault.rs            # Vault host/snippet Termius-style + parse ~/.ssh/config
│           ├── db_client.rs            # SQLite explorer (native rusqlite) + Postgres/MySQL runner
│           ├── erd_exporter.rs         # (Fase 2) Hybrid DB + Laravel Model parser + XLSX multi-sheet
│           ├── git_radar.rs            # (Fase 2) Branch status, uncommitted count, pull/stash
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
        ├── projects/                   # 2. Projects (Klik -> Run stack + Git Radar)
        ├── services/                   # 3. Services & PHP (Switch versi PHP + php.ini + logs)
        ├── catdb/                      # 4. CatDB (Postgres / MySQL / SQLite + CatERD & XLSX)
        ├── ssh-vault/                  # 5. SSH Vault (Termius-style Hosts, Snippets, Multi-Tab)
        ├── docker-wsl/                 # 6. Docker & WSL2 (Container control + wsl --shutdown)
        └── optimizer/                  # 7. VS Code, DevTools Offline & Optimizer
```

---

## 3. Daftar Menu & Kemampuan Inti
1. **Markas Tutu** — Maskot pixel Tutu (ekspresi berubah sesuai % RAM), meteran RAM/CPU, Top Memory Processes, tombol *Tepuk Tutu (Free Up RAM)*, dan Quick Profiles.
2. **Projects** — Scan folder project, deteksi stack otomatis (`composer.json`, `package.json`, `go.mod`, `.env`), tombol **Run Stack** (nyalakan *hanya* runtime/DB project itu), **Open VS Code Lite**, serta **Git Radar** (branch, dirty files, quick `pull`/`stash`).
3. **Services & PHP** — Pengganti Laragon: switch versi PHP (`7.4 / 8.1 / 8.2 / 8.3 / 8.4`), toggle ekstensi `php.ini`, Start/Stop PostgreSQL, MySQL, Redis, Nginx, plus bounded live logs.
4. **CatDB (+ CatERD & Excel Export)** — Pengganti Navicat & bikin dokumentasi database:
   - Koneksi SQLite, PostgreSQL, & MySQL, browse tabel & schema, SQL runner (row-capped), dan Export CSV.
   - **CatERD (Hybrid Schema + Laravel Model Parser):** Menggabungkan struktur tabel asli dari DB dengan static parser `app/Models/*.php` (`belongsTo`, `hasMany`, `hasOne`, `belongsToMany`, `morphMany`) + `database/migrations/` — sehingga relasi tetap terdeteksi meski DB tidak memakai `FOREIGN KEY` fisik.
   - **Export Excel (`.xlsx`) Multi-Sheet (`rust_xlsxwriter`):**
     - Sheet 1: `Overview & Relations` (ringkasan semua tabel, jumlah kolom, dan peta relasi DB + `[Eloquent]`).
     - Per-Table Sheets: **1 sheet per tabel** dengan nama sheet = nama tabel (auto-sanitize & batas 31 karakter Excel), berisi daftar kolom, tipe data, `PK/FK/Nullable/Default`, serta relasi masuk/keluarnya.
   - **Export Tambahan:** Diagram visual SVG/PNG, Markdown + Mermaid `erDiagram`, dan Data Dictionary HTML Print-to-PDF.
5. **SSH Vault** — Terminal SSH ala Termius: daftar Hosts (group, tag, key `.pem`/`id_ed25519`), import `~/.ssh/config`, Snippets 1-klik, dan multi-tab terminal.
6. **Docker & WSL2** — Pengganti Docker Desktop GUI: list container, Start/Stop/Logs/Prune, dan tombol `wsl --shutdown`.
7. **VS Code, DevTools & Optimizer** — Sync ekstensi VS Code ke profile hemat RAM (*Tutu-Laravel*, *Tutu-Frontend*, *Tutu-Go*), generator `.wslconfig` & `my.ini`/`postgresql.conf`, Quick CSV/Markdown Viewer, serta **DevTools Offline** (JWT Decoder, JSON Formatter, Base64, UUID/Bcrypt).

---

## 4. Roadmap Pengembangan (Fase 1 → Fase 3)

### Fase 1 — MVP Inti *(Selesai & Ter-push)*
- Rust workspace (`tutudev-domain` + `tutudev-core` + `src-tauri`) dengan 5 unit test lulus.
- Pixel UI React TS dengan 4 tema + collapsible sidebar + 7 menu utama + Windows CI workflow.

### Fase 2 — Produktivitas Harian & Dokumentasi DB *(Prioritas Berikutnya)*
- **CatERD & Multi-Sheet `.xlsx` Exporter:** Static parser `app/Models/*.php` + schema DB → generate `.xlsx` (1 sheet per tabel + `Overview & Relations`) dan Mermaid/SVG ERD.
- **Git Radar:** Status branch, jumlah perubahan belum ter-commit, dan quick `pull`/`stash`/`checkout` langsung di kartu Project.
- **DevTools Offline:** JWT Decoder, JSON Formatter/Validator, Base64, UUID/Hash generator (mengurangi buka tab browser).
- **Ghost Mode (System Tray) & Port Sniper:** Minimize ke tray (~5–10 MB RAM) + cek/kill proses yang mengunci port (`8000`, `5173`, `3306`, `5432`).
- **Laravel Quick Toolbox:** Editor visual `.env` + 1-klik `migrate`, `optimize:clear`, `queue:work` (auto-stop saat project dimatikan).

### Fase 3 — Pengganti Tools Berat Lanjutan
- **Command Palette (`Ctrl + K` / `Alt + Space`):** Launcher kilat ala Raycast/Spotlight.
- **CatMan (API Tester Ringan):** Pengganti Postman/Insomnia untuk test endpoint REST API per project.
- **CatDB Snapshot & Restore:** 1-klik dump & restore cepat sebelum eksperimen migration.
- **SFTP Quick Browser & SSH Port Forwarding:** Melengkapi SSH Vault ala Termius.
- **Pretty Domain (`.test`) + Auto-SSL:** Mapping domain lokal otomatis ala Laragon.
- **Cache & Disk Sweeper + Encrypted `.tutu` Vault Backup + Tutu RAM Diet Gamification.**

---

## 5. Sistem Tema (Theme Switcher)
| Tema | Background | Surface | Accent | Nuansa |
|---|---|---|---|---|
| **Oren Pixel (Default)** | `#1A1614` | `#241E1B` | `#FF8A3D` | Hangat, lucu, nyaman untuk malam |
| **Calico Cream (Light)** | `#FFF9F2` | `#FFFFFF` | `#EA6D1F` | Terang lembut ala susu & biskuit |
| **Matcha Cat** | `#131B16` | `#1C2720` | `#5EEAD4` | Hijau teh sejuk, anti-silau |
| **Midnight Cyber** | `#0F121D` | `#181C2E` | `#38BDF8` | Retro terminal biru-sian |
