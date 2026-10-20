use std::path::Path;

use serde::Serialize;

use crate::rpc::RpcOutcome;

const MAX_PROJECT_NAME_CHARS: usize = 100;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Project {
    pub name: String,
    pub path: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ProjectList {
    pub projects: Vec<Project>,
}

pub fn list_projects(projects_dir: &Path) -> Result<RpcOutcome<ProjectList>, String> {
    std::fs::create_dir_all(projects_dir)
        .map_err(|e| format!("failed to prepare projects directory: {e}"))?;
    let canonical_root = projects_dir
        .canonicalize()
        .map_err(|e| format!("failed to resolve projects directory: {e}"))?;

    let mut projects = Vec::new();
    for entry in std::fs::read_dir(&canonical_root)
        .map_err(|e| format!("failed to list projects directory: {e}"))?
    {
        let entry = entry.map_err(|e| format!("failed to read projects directory entry: {e}"))?;
        let file_type = entry
            .file_type()
            .map_err(|e| format!("failed to inspect project entry: {e}"))?;
        if !file_type.is_dir() {
            continue;
        }

        let path = entry.path();
        let canonical_path = path
            .canonicalize()
            .map_err(|e| format!("failed to resolve project directory: {e}"))?;
        if canonical_path.parent() != Some(canonical_root.as_path()) {
            return Err("project directory escaped the projects directory".to_string());
        }
        projects.push(Project {
            name: entry.file_name().to_string_lossy().into_owned(),
            path: canonical_path.to_string_lossy().into_owned(),
        });
    }
    projects.sort_by(|a, b| {
        a.name
            .to_lowercase()
            .cmp(&b.name.to_lowercase())
            .then_with(|| a.name.cmp(&b.name))
    });
    Ok(RpcOutcome::new(ProjectList { projects }, Vec::new()))
}

pub fn create_project(projects_dir: &Path, name: &str) -> Result<RpcOutcome<Project>, String> {
    let name = validate_project_name(name)?;
    std::fs::create_dir_all(projects_dir)
        .map_err(|e| format!("failed to prepare projects directory: {e}"))?;

    let canonical_root = projects_dir
        .canonicalize()
        .map_err(|e| format!("failed to resolve projects directory: {e}"))?;
    let project_path = canonical_root.join(&name);
    std::fs::create_dir(&project_path).map_err(|e| {
        if e.kind() == std::io::ErrorKind::AlreadyExists {
            format!("a project named '{name}' already exists")
        } else {
            format!("failed to create project directory: {e}")
        }
    })?;

    let canonical_path = project_path
        .canonicalize()
        .map_err(|e| format!("failed to resolve created project directory: {e}"))?;
    if canonical_path.parent() != Some(canonical_root.as_path()) {
        return Err("created project directory escaped the projects directory".to_string());
    }

    Ok(RpcOutcome::new(
        Project {
            name,
            path: canonical_path.to_string_lossy().into_owned(),
        },
        Vec::new(),
    ))
}

fn normalize_windows_device_name(name: &str) -> &str {
    name.trim()
        .trim_start_matches(|ch| ch == ' ' || ch == '.')
        .trim_end_matches(|ch| ch == ' ' || ch == '.')
        .split('.')
        .next()
        .unwrap_or(name)
        .trim()
}

fn is_reserved_windows_device_name(name: &str) -> bool {
    let device_name = normalize_windows_device_name(name);
    let uppercase = device_name.to_ascii_uppercase();
    let is_reserved_device_suffix = |suffix: &str| {
        !suffix.is_empty()
            && suffix
                .chars()
                .all(|ch| ch.is_ascii_digit() || matches!(ch, '¹' | '²' | '³'))
    };

    matches!(
        uppercase.as_str(),
        "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$"
    ) || ["COM", "LPT"].iter().any(|prefix| {
        uppercase
            .strip_prefix(prefix)
            .is_some_and(|suffix| is_reserved_device_suffix(suffix))
    })
}

fn validate_project_name(name: &str) -> Result<String, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("project name cannot be empty".to_string());
    }
    if name.chars().count() > MAX_PROJECT_NAME_CHARS {
        return Err(format!(
            "project name cannot exceed {MAX_PROJECT_NAME_CHARS} characters"
        ));
    }
    if is_reserved_windows_device_name(name) {
        return Err("project name is reserved by the operating system".to_string());
    }
    if name == "." || name == ".." || name.ends_with('.') {
        return Err("project name is not a valid directory name".to_string());
    }
    if name.chars().any(|ch| {
        ch.is_control() || matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*')
    }) {
        return Err(
            "project name contains characters that are not allowed in directory names".to_string(),
        );
    }
    Ok(name.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn creates_and_lists_projects_in_name_order() {
        let temp = tempdir().unwrap();
        let root = temp.path().join("projects");
        std::fs::create_dir_all(root.join("zeta")).unwrap();
        std::fs::create_dir_all(root.join("Alpha")).unwrap();
        std::fs::create_dir_all(root.join("alpha")).unwrap();
        std::fs::write(root.join("readme.md"), "not a project").unwrap();

        let created = create_project(&root, "My Project").unwrap().value;
        assert_eq!(created.name, "My Project");
        let canonical_root = root.canonicalize().unwrap();
        assert_eq!(
            Path::new(&created.path).parent(),
            Some(canonical_root.as_path())
        );

        let projects = list_projects(&root).unwrap().value;
        assert_eq!(
            projects
                .projects
                .iter()
                .map(|project| project.name.as_str())
                .collect::<Vec<_>>(),
            vec!["Alpha", "alpha", "My Project", "zeta"]
        );
        assert!(!projects
            .projects
            .iter()
            .any(|project| project.name == "readme.md"));
    }

    #[test]
    fn rejects_invalid_names_without_creating_paths() {
        let temp = tempdir().unwrap();
        let root = temp.path().join("projects");
        for name in [
            "",
            ".",
            "..",
            "../escape",
            "folder/name",
            "CON",
            "CON.txt",
            "CON .txt",
            "  CON .txt  ",
            ".CON",
            "..CON",
            "CONIN$",
            "CONOUT$.log",
            "COM0",
            "COM0.txt",
            "  COM0 .txt  ",
            ".COM1",
            "..COM1",
            "COM1",
            "COM10",
            "COM100",
            "COM²",
            "LPT0",
            "LPT0.txt",
            "LPT9.txt",
            "LPT99",
            "LPT256",
            "LPT³",
            "COM¹",
            "project?",
        ] {
            assert!(create_project(&root, name).is_err(), "accepted {name:?}");
        }
        assert!(!root.exists(), "invalid names should not create the projects root");
        assert!(!temp.path().join("escape").exists());
    }

    #[test]
    fn enforces_the_project_name_character_limit() {
        let temp = tempdir().unwrap();
        let root = temp.path().join("projects");
        let valid_name = "x".repeat(MAX_PROJECT_NAME_CHARS);
        let invalid_name = "x".repeat(MAX_PROJECT_NAME_CHARS + 1);

        assert_eq!(
            create_project(&root, &valid_name).unwrap().value.name,
            valid_name
        );
        assert!(create_project(&root, &invalid_name)
            .unwrap_err()
            .contains("cannot exceed"));
        assert!(!root.join(invalid_name).exists());
    }

    #[test]
    fn refuses_to_overwrite_an_existing_project() {
        let temp = tempdir().unwrap();
        create_project(temp.path(), "existing").unwrap();
        let error = create_project(temp.path(), "existing").unwrap_err();
        assert!(error.contains("already exists"));
    }
}
