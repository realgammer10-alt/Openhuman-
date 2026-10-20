use serde::de::DeserializeOwned;
use serde_json::{Map, Value};

use crate::core::all::{ControllerFuture, RegisteredController};
use crate::core::{ControllerSchema, FieldSchema, TypeSchema};
use crate::openhuman::config::rpc as config_rpc;
use crate::openhuman::workspace::projects as projects_rpc;
use crate::openhuman::workspace::rpc as workspace_rpc;
use crate::rpc::RpcOutcome;

pub fn all_controller_schemas() -> Vec<ControllerSchema> {
    vec![
        schemas("file_read"),
        schemas("file_write"),
        schemas("file_reset"),
        schemas("projects_list"),
        schemas("projects_create"),
    ]
}

pub fn all_registered_controllers() -> Vec<RegisteredController> {
    vec![
        RegisteredController {
            schema: schemas("file_read"),
            handler: handle_file_read,
        },
        RegisteredController {
            schema: schemas("file_write"),
            handler: handle_file_write,
        },
        RegisteredController {
            schema: schemas("file_reset"),
            handler: handle_file_reset,
        },
        RegisteredController {
            schema: schemas("projects_list"),
            handler: handle_projects_list,
        },
        RegisteredController {
            schema: schemas("projects_create"),
            handler: handle_projects_create,
        },
    ]
}

fn filename_input() -> FieldSchema {
    FieldSchema {
        name: "filename",
        ty: TypeSchema::String,
        comment: "Editable persona file name; must be SOUL.md or IDENTITY.md.",
        required: true,
    }
}

fn workspace_file_outputs() -> Vec<FieldSchema> {
    vec![
        FieldSchema {
            name: "filename",
            ty: TypeSchema::String,
            comment: "The resolved persona file name.",
            required: true,
        },
        FieldSchema {
            name: "contents",
            ty: TypeSchema::String,
            comment: "Current effective contents of the file.",
            required: true,
        },
        FieldSchema {
            name: "is_default",
            ty: TypeSchema::Bool,
            comment: "True when the contents are the bundled default (file missing on read, or just reset).",
            required: true,
        },
    ]
}

fn project_fields() -> Vec<FieldSchema> {
    vec![
        FieldSchema {
            name: "name",
            ty: TypeSchema::String,
            comment: "Project directory name.",
            required: true,
        },
        FieldSchema {
            name: "path",
            ty: TypeSchema::String,
            comment: "Canonical project directory path.",
            required: true,
        },
    ]
}

pub fn schemas(function: &str) -> ControllerSchema {
    match function {
        "file_read" => ControllerSchema {
            namespace: "workspace",
            function: "file_read",
            description: "Read an editable persona file (SOUL.md / IDENTITY.md), falling back to the bundled default when the workspace copy is missing.",
            inputs: vec![filename_input()],
            outputs: workspace_file_outputs(),
        },
        "file_write" => ControllerSchema {
            namespace: "workspace",
            function: "file_write",
            description: "Overwrite an editable persona file with new contents.",
            inputs: vec![
                filename_input(),
                FieldSchema {
                    name: "contents",
                    ty: TypeSchema::String,
                    comment: "New file contents (size-capped server-side).",
                    required: true,
                },
            ],
            outputs: workspace_file_outputs(),
        },
        "file_reset" => ControllerSchema {
            namespace: "workspace",
            function: "file_reset",
            description: "Restore an editable persona file to its bundled default.",
            inputs: vec![filename_input()],
            outputs: workspace_file_outputs(),
        },
        "projects_list" => ControllerSchema {
            namespace: "workspace",
            function: "projects_list",
            description: "List directories in the user's OpenHuman projects directory.",
            inputs: vec![],
            outputs: vec![FieldSchema {
                name: "projects",
                ty: TypeSchema::Array(Box::new(TypeSchema::Object {
                    fields: project_fields(),
                })),
                comment: "Project names and their canonical directory paths.",
                required: true,
            }],
        },
        "projects_create" => ControllerSchema {
            namespace: "workspace",
            function: "projects_create",
            description: "Create a project directory inside the user's OpenHuman projects directory.",
            inputs: vec![FieldSchema {
                name: "name",
                ty: TypeSchema::String,
                comment: "Project directory name.",
                required: true,
            }],
            outputs: project_fields(),
        },
        _other => ControllerSchema {
            namespace: "workspace",
            function: "unknown",
            description: "Unknown workspace controller function.",
            inputs: vec![FieldSchema {
                name: "function",
                ty: TypeSchema::String,
                comment: "Unknown function requested for schema lookup.",
                required: true,
            }],
            outputs: vec![FieldSchema {
                name: "error",
                ty: TypeSchema::String,
                comment: "Lookup error details.",
                required: true,
            }],
        },
    }
}

fn handle_file_read(params: Map<String, Value>) -> ControllerFuture {
    Box::pin(async move {
        let config = config_rpc::load_config_with_timeout().await?;
        let filename = read_required::<String>(&params, "filename")?;
        let filename = filename.trim();
        log::debug!("[workspace][rpc] handle_file_read filename='{filename}'");
        let result = workspace_rpc::read_workspace_file(&config.workspace_dir, filename);
        if let Err(ref e) = result {
            log::debug!("[workspace][rpc] handle_file_read error filename='{filename}': {e}");
        }
        to_json(result?)
    })
}

fn handle_file_write(params: Map<String, Value>) -> ControllerFuture {
    Box::pin(async move {
        let config = config_rpc::load_config_with_timeout().await?;
        let filename = read_required::<String>(&params, "filename")?;
        let contents = read_required::<String>(&params, "contents")?;
        let filename = filename.trim();
        log::debug!(
            "[workspace][rpc] handle_file_write filename='{filename}' bytes={}",
            contents.len()
        );
        let result =
            workspace_rpc::write_workspace_file(&config.workspace_dir, filename, &contents);
        if let Err(ref e) = result {
            log::debug!("[workspace][rpc] handle_file_write error filename='{filename}': {e}");
        }
        to_json(result?)
    })
}

fn handle_file_reset(params: Map<String, Value>) -> ControllerFuture {
    Box::pin(async move {
        let config = config_rpc::load_config_with_timeout().await?;
        let filename = read_required::<String>(&params, "filename")?;
        let filename = filename.trim();
        log::debug!("[workspace][rpc] handle_file_reset filename='{filename}'");
        let result = workspace_rpc::reset_workspace_file(&config.workspace_dir, filename);
        if let Err(ref e) = result {
            log::debug!("[workspace][rpc] handle_file_reset error filename='{filename}': {e}");
        }
        to_json(result?)
    })
}

fn handle_projects_list(_params: Map<String, Value>) -> ControllerFuture {
    Box::pin(async move {
        let projects_dir = crate::openhuman::config::default_projects_dir();
        let result = projects_rpc::list_projects(&projects_dir);
        if let Err(ref error) = result {
            log::warn!("[workspace][projects] list failed: {error}");
        }
        to_json(result?)
    })
}

fn handle_projects_create(params: Map<String, Value>) -> ControllerFuture {
    Box::pin(async move {
        let name = read_required::<String>(&params, "name")?;
        let projects_dir = crate::openhuman::config::default_projects_dir();
        let result = projects_rpc::create_project(&projects_dir, &name);
        if let Err(ref error) = result {
            log::warn!("[workspace][projects] create failed: {error}");
        }
        to_json(result?)
    })
}

fn read_required<T: DeserializeOwned>(params: &Map<String, Value>, key: &str) -> Result<T, String> {
    let value = params
        .get(key)
        .cloned()
        .ok_or_else(|| format!("missing required param '{key}'"))?;
    serde_json::from_value(value).map_err(|e| format!("invalid '{key}': {e}"))
}

fn to_json<T: serde::Serialize>(outcome: RpcOutcome<T>) -> Result<Value, String> {
    outcome.into_cli_compatible_json()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn all_schemas_use_workspace_namespace() {
        let all = all_controller_schemas();
        assert_eq!(all.len(), 5);
        for schema in &all {
            assert_eq!(schema.namespace, "workspace");
        }
    }

    #[test]
    fn controller_schemas_match_registered_controllers() {
        let schemas = all_controller_schemas();
        let controllers = all_registered_controllers();
        assert_eq!(schemas.len(), controllers.len());
        for schema in schemas {
            assert!(controllers
                .iter()
                .any(|controller| controller.schema == schema));
        }
    }

    #[test]
    fn registered_controllers_expose_expected_rpc_methods() {
        let methods: Vec<String> = all_registered_controllers()
            .iter()
            .map(|c| c.rpc_method_name())
            .collect();
        assert!(methods.contains(&"openhuman.workspace_file_read".to_string()));
        assert!(methods.contains(&"openhuman.workspace_file_write".to_string()));
        assert!(methods.contains(&"openhuman.workspace_file_reset".to_string()));
        assert!(methods.contains(&"openhuman.workspace_projects_list".to_string()));
        assert!(methods.contains(&"openhuman.workspace_projects_create".to_string()));
    }

    #[test]
    fn project_schemas_match_the_frontend_wire_contract() {
        let list = schemas("projects_list");
        assert!(list.inputs.is_empty());
        assert_eq!(
            list.outputs.iter().map(|field| field.name).collect::<Vec<_>>(),
            vec!["projects"]
        );
        assert!(list.outputs[0].required);
        assert_eq!(
            list.outputs[0].ty,
            TypeSchema::Array(Box::new(TypeSchema::Object {
                fields: project_fields()
            }))
        );

        let create = schemas("projects_create");
        assert_eq!(
            create.inputs.iter().map(|field| field.name).collect::<Vec<_>>(),
            vec!["name"]
        );
        assert!(create.inputs[0].required);
        assert_eq!(
            create
                .outputs
                .iter()
                .map(|field| field.name)
                .collect::<Vec<_>>(),
            vec!["name", "path"]
        );
        assert!(create.outputs.iter().all(|field| field.required));
        assert!(create
            .inputs
            .iter()
            .all(|field| field.ty == TypeSchema::String));
        assert_eq!(create.outputs, project_fields());
    }

    #[test]
    fn file_write_schema_requires_filename_and_contents() {
        let schema = schemas("file_write");
        let input_names: Vec<&str> = schema.inputs.iter().map(|f| f.name).collect();
        assert!(input_names.contains(&"filename"));
        assert!(input_names.contains(&"contents"));
    }

    #[test]
    fn unknown_function_yields_unknown_schema() {
        let schema = schemas("nope");
        assert_eq!(schema.function, "unknown");
    }
}
