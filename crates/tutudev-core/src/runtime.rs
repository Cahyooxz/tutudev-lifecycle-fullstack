use crate::monitor::process_memory_mb;
use chrono::Utc;
use std::collections::{HashMap, VecDeque};
use std::io::{BufRead, BufReader};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tutudev_domain::{
    LogLine, ProfileDefinition, ProjectItem, ProjectRunPlan, ServiceDefinition,
    ServiceRuntimeStatus,
};

const MAX_LOG_LINES: usize = 300;

struct ManagedProcess {
    child: Child,
    pid: u32,
    started_at: Instant,
    last_activity: Arc<Mutex<Instant>>,
    logs: Arc<Mutex<VecDeque<LogLine>>>,
}

pub struct ServiceManager {
    running: HashMap<String, ManagedProcess>,
    historical_logs: HashMap<String, Arc<Mutex<VecDeque<LogLine>>>>,
    last_exits: HashMap<String, String>,
}

impl Default for ServiceManager {
    fn default() -> Self {
        Self::new()
    }
}

impl ServiceManager {
    pub fn new() -> Self {
        Self {
            running: HashMap::new(),
            historical_logs: HashMap::new(),
            last_exits: HashMap::new(),
        }
    }

    fn append_log(
        logs: &Arc<Mutex<VecDeque<LogLine>>>,
        activity: &Arc<Mutex<Instant>>,
        stream: &str,
        line: String,
    ) {
        if let Ok(mut buf) = logs.lock() {
            if buf.len() >= MAX_LOG_LINES {
                buf.pop_front();
            }
            buf.push_back(LogLine {
                timestamp: Utc::now().format("%H:%M:%S").to_string(),
                stream: stream.to_string(),
                line,
            });
        }
        if let Ok(mut t) = activity.lock() {
            *t = Instant::now();
        }
    }

    pub fn start_service(
        &mut self,
        def: &ServiceDefinition,
        override_cwd: Option<&str>,
    ) -> Result<ServiceRuntimeStatus, String> {
        self.reap_finished();

        if self.running.contains_key(&def.id) {
            return Ok(self.status_for(&def.id));
        }

        let mut cmd = Command::new(&def.command);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x0800_0000);
        }
        cmd.args(&def.args)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        let cwd = override_cwd.unwrap_or(&def.cwd);
        if !cwd.trim().is_empty() {
            cmd.current_dir(cwd);
        }

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("Gagal menjalankan '{} {}': {e}", def.command, def.args.join(" ")))?;

        let pid = child.id();
        let logs = self
            .historical_logs
            .entry(def.id.clone())
            .or_insert_with(|| Arc::new(Mutex::new(VecDeque::with_capacity(MAX_LOG_LINES))))
            .clone();
        let last_activity = Arc::new(Mutex::new(Instant::now()));

        Self::append_log(
            &logs,
            &last_activity,
            "system",
            format!("Started {} (PID {pid})", def.name),
        );

        if let Some(stdout) = child.stdout.take() {
            let logs_clone = logs.clone();
            let act_clone = last_activity.clone();
            thread::spawn(move || {
                for line in BufReader::new(stdout).lines().map_while(Result::ok) {
                    Self::append_log(&logs_clone, &act_clone, "stdout", line);
                }
            });
        }

        if let Some(stderr) = child.stderr.take() {
            let logs_clone = logs.clone();
            let act_clone = last_activity.clone();
            thread::spawn(move || {
                for line in BufReader::new(stderr).lines().map_while(Result::ok) {
                    Self::append_log(&logs_clone, &act_clone, "stderr", line);
                }
            });
        }

        self.running.insert(
            def.id.clone(),
            ManagedProcess {
                child,
                pid,
                started_at: Instant::now(),
                last_activity,
                logs,
            },
        );
        self.last_exits.remove(&def.id);

        Ok(self.status_for(&def.id))
    }

    pub fn stop_service(&mut self, id: &str) -> Result<ServiceRuntimeStatus, String> {
        if let Some(mut entry) = self.running.remove(id) {
            let _ = entry.child.kill();
            let _ = entry.child.wait();
            Self::append_log(
                &entry.logs,
                &entry.last_activity,
                "system",
                "Service stopped to reclaim RAM.".into(),
            );
            self.last_exits
                .insert(id.to_string(), "Stopped manually".into());
        }
        Ok(self.status_for(id))
    }

    pub fn stop_all(&mut self) -> usize {
        let ids: Vec<String> = self.running.keys().cloned().collect();
        let count = ids.len();
        for id in ids {
            let _ = self.stop_service(&id);
        }
        count
    }

    pub fn reap_finished(&mut self) {
        let mut finished = Vec::new();
        for (id, entry) in self.running.iter_mut() {
            if let Ok(Some(status)) = entry.child.try_wait() {
                finished.push((id.clone(), status.to_string()));
            }
        }
        for (id, reason) in finished {
            if let Some(entry) = self.running.remove(&id) {
                Self::append_log(
                    &entry.logs,
                    &entry.last_activity,
                    "system",
                    format!("Process exited: {reason}"),
                );
                self.last_exits.insert(id, reason);
            }
        }
    }

    pub fn stop_idle_services(&mut self, defs: &[ServiceDefinition]) -> Vec<String> {
        self.reap_finished();
        let mut to_stop = Vec::new();

        for def in defs {
            let Some(limit_mins) = def.auto_sleep_minutes else {
                continue;
            };
            if limit_mins == 0 {
                continue;
            }
            if let Some(entry) = self.running.get(&def.id) {
                let idle = entry
                    .last_activity
                    .lock()
                    .map(|t| t.elapsed())
                    .unwrap_or_default();
                if idle >= Duration::from_secs((limit_mins as u64) * 60) {
                    to_stop.push(def.id.clone());
                }
            }
        }

        for id in &to_stop {
            let _ = self.stop_service(id);
            self.last_exits
                .insert(id.clone(), "Auto-slept (idle timeout)".into());
        }
        to_stop
    }

    pub fn apply_profile(
        &mut self,
        defs: &[ServiceDefinition],
        profile: &ProfileDefinition,
    ) -> (Vec<String>, Vec<String>) {
        let mut stopped = Vec::new();
        let mut errors = Vec::new();

        let running_ids: Vec<String> = self.running.keys().cloned().collect();
        for id in running_ids {
            if !profile.service_ids.contains(&id) {
                let _ = self.stop_service(&id);
                stopped.push(id);
            }
        }

        for target_id in &profile.service_ids {
            if !self.running.contains_key(target_id) {
                if let Some(def) = defs.iter().find(|d| &d.id == target_id) {
                    if let Err(err) = self.start_service(def, None) {
                        errors.push(format!("{}: {err}", def.name));
                    }
                }
            }
        }

        (stopped, errors)
    }

    pub fn run_project_stack(
        &mut self,
        defs: &[ServiceDefinition],
        project: &ProjectItem,
    ) -> ProjectRunPlan {
        let mut stopped = Vec::new();
        let mut started = Vec::new();
        let mut errors = Vec::new();

        let running_ids: Vec<String> = self.running.keys().cloned().collect();
        for id in running_ids {
            if !project.required_services.contains(&id) {
                let _ = self.stop_service(&id);
                stopped.push(id);
            }
        }

        for req_id in &project.required_services {
            if let Some(def) = defs.iter().find(|d| &d.id == req_id) {
                let use_project_cwd = matches!(
                    def.category,
                    tutudev_domain::ServiceCategory::Runtime
                        | tutudev_domain::ServiceCategory::Frontend
                );
                let cwd_override = if use_project_cwd {
                    Some(project.path.as_str())
                } else {
                    None
                };

                match self.start_service(def, cwd_override) {
                    Ok(_) => started.push(def.id.clone()),
                    Err(err) => errors.push(format!("{}: {err}", def.name)),
                }
            }
        }

        ProjectRunPlan {
            project_id: project.id.clone(),
            started_services: started,
            stopped_idle_services: stopped,
            errors,
            active_php: project.php_hint.clone(),
        }
    }

    pub fn status_for(&self, id: &str) -> ServiceRuntimeStatus {
        let log_count = self
            .historical_logs
            .get(id)
            .and_then(|b| b.lock().ok().map(|q| q.len()))
            .unwrap_or(0);

        if let Some(entry) = self.running.get(id) {
            let idle_seconds = entry
                .last_activity
                .lock()
                .map(|t| t.elapsed().as_secs())
                .unwrap_or(0);
            ServiceRuntimeStatus {
                id: id.to_string(),
                running: true,
                pid: Some(entry.pid),
                memory_mb: process_memory_mb(entry.pid),
                uptime_seconds: entry.started_at.elapsed().as_secs(),
                idle_seconds,
                last_exit: None,
                log_count,
            }
        } else {
            ServiceRuntimeStatus {
                id: id.to_string(),
                running: false,
                pid: None,
                memory_mb: 0.0,
                uptime_seconds: 0,
                idle_seconds: 0,
                last_exit: self.last_exits.get(id).cloned(),
                log_count,
            }
        }
    }

    pub fn statuses(&mut self, defs: &[ServiceDefinition]) -> Vec<ServiceRuntimeStatus> {
        self.reap_finished();
        defs.iter()
            .map(|d| {
                let mut st = self.status_for(&d.id);
                if !st.running {
                    if let Some(port) = d.port {
                        let addr = std::net::SocketAddr::from(([127, 0, 0, 1], port));
                        if std::net::TcpStream::connect_timeout(&addr, Duration::from_millis(35))
                            .is_ok()
                        {
                            st.running = true;
                        }
                    }
                }
                st
            })
            .collect()
    }

    pub fn get_logs(&self, id: &str) -> Vec<LogLine> {
        self.historical_logs
            .get(id)
            .and_then(|b| b.lock().ok().map(|q| q.iter().cloned().collect()))
            .unwrap_or_default()
    }

    pub fn clear_logs(&self, id: &str) {
        if let Some(buf) = self.historical_logs.get(id) {
            if let Ok(mut q) = buf.lock() {
                q.clear();
            }
        }
    }
}

impl Drop for ServiceManager {
    fn drop(&mut self) {
        self.stop_all();
    }
}
