// Offidia desktop: 저장소 명령만 맡는다. 편집기 본체는 번들된 offidia.html(bridge.js 경유)이다.
//
// notes.json {doc, page, path} 를 앱 데이터 폴더에 원자적으로 쓴다(임시 파일 + rename).
// path 는 사용자가 파일 선택 대화상자로 연결한 HTML 파일로, 편집 내용을 그 파일에도 그대로 쓴다.

use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::{DialogExt, FilePath};

#[derive(Debug, Serialize, Deserialize)]
pub struct Notes {
    pub doc: serde_json::Value,
    pub page: Option<String>,
    pub path: Option<String>,
}

fn notes_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("앱 데이터 폴더를 찾을 수 없습니다: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("폴더를 만들 수 없습니다: {e}"))?;
    Ok(dir.join("notes.json"))
}

/// 저장된 문서 스냅샷. 없으면 null.
#[tauri::command]
fn load_notes(app: AppHandle) -> Result<Option<Notes>, String> {
    let path = notes_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    let text = std::fs::read_to_string(&path).map_err(|e| format!("문서를 읽을 수 없습니다: {e}"))?;
    serde_json::from_str(&text)
        .map(Some)
        .map_err(|e| format!("저장된 문서를 읽을 수 없습니다: {e}"))
}

/// 문서 스냅샷 쓰기(임시 파일 + rename이라 도중에 꺼져도 어제 파일이 남는다).
#[tauri::command]
fn save_notes(app: AppHandle, document: serde_json::Value, page: Option<String>, path: Option<String>) -> Result<(), String> {
    let target = notes_path(&app)?;
    let tmp = target.with_extension("json.tmp");
    let data = serde_json::to_string(&Notes { doc: document, page, path })
        .map_err(|e| format!("문서를 만들 수 없습니다: {e}"))?;
    std::fs::write(&tmp, data).map_err(|e| format!("문서를 저장할 수 없습니다: {e}"))?;
    std::fs::rename(&tmp, &target).map_err(|e| format!("문서를 저장할 수 없습니다: {e}"))
}

/// 사용자가 고른 파일 읽기(가져오기).
#[tauri::command]
fn read_text_file(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|e| format!("파일을 읽을 수 없습니다: {e}"))
}

/// 사용자가 고른 파일 쓰기(연결된 HTML 파일에 실시간 저장, 다른 이름으로 내보내기).
#[tauri::command]
fn write_text_file(path: String, contents: String) -> Result<(), String> {
    let target = PathBuf::from(&path);
    if let Some(parent) = target.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("폴더를 만들 수 없습니다: {e}"))?;
    }
    std::fs::write(&target, contents).map_err(|e| format!("파일을 쓸 수 없습니다: {e}"))
}

fn file_path_string(path: FilePath) -> Option<String> {
    path.into_path().ok().map(|p| p.to_string_lossy().into_owned())
}

/// 파일 고르기(가져오기용). 취소하면 null.
#[tauri::command]
fn pick_file(app: AppHandle) -> Option<String> {
    app.dialog()
        .file()
        .add_filter("Offidia", &["html", "htm", "json"])
        .blocking_pick_file()
        .and_then(file_path_string)
}

/// 저장 위치 고르기(내보내기용). 취소하면 null.
#[tauri::command]
fn save_file_path(app: AppHandle, default_name: String) -> Option<String> {
    app.dialog()
        .file()
        .set_file_name(&default_name)
        .add_filter("Offidia HTML", &["html"])
        .blocking_save_file()
        .and_then(file_path_string)
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![load_notes, save_notes, read_text_file, write_text_file, pick_file, save_file_path])
        .run(tauri::generate_context!())
        .expect("Offidia를 실행할 수 없습니다");
}
