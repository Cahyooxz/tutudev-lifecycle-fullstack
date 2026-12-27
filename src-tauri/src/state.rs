use std::path::PathBuf;
use std::sync::Mutex;
use tutudev_core::config::{default_config_path, load_config, AppConfig};
use tutudev_core::runtime::ServiceManager;

pub struct AppState {
    pub config_path: PathBuf,
    pub config: Mutex<AppConfig>,
    pub services: Mutex<ServiceManager>,
}

impl Default for AppState {
    fn default() -> Self {
        let config_path = default_config_path();
        let config = load_config(&config_path);
        Self {
            config_path,
            config: Mutex::new(config),
            services: Mutex::new(ServiceManager::new()),
        }
    }
}
