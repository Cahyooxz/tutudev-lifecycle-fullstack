use std::collections::HashMap;
use std::path::PathBuf;
use std::process::Child;
use std::sync::{Arc, Mutex};
use tutudev_core::config::{default_config_path, load_config, AppConfig};
use tutudev_core::ide_fs::IdeFileEntry;
use tutudev_core::runtime::ServiceManager;

pub struct AppState {
    pub config_path: PathBuf,
    pub config: Arc<Mutex<AppConfig>>,
    pub services: Arc<Mutex<ServiceManager>>,
    pub dockerd_child: Arc<Mutex<Option<Child>>>,
    pub file_index_cache: Arc<Mutex<HashMap<String, Vec<IdeFileEntry>>>>,
}

impl Default for AppState {
    fn default() -> Self {
        let config_path = default_config_path();
        let config = load_config(&config_path);
        Self {
            config_path,
            config: Arc::new(Mutex::new(config)),
            services: Arc::new(Mutex::new(ServiceManager::new())),
            dockerd_child: Arc::new(Mutex::new(None)),
            file_index_cache: Arc::new(Mutex::new(HashMap::new())),
        }
    }
}
