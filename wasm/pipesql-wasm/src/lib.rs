use pipesql_core::{
    check, compile, format_sql, parse, CompileOptions, Dialect, PipeDialect,
};
use serde::Serialize;
use wasm_bindgen::prelude::*;

#[derive(Serialize)]
struct CompileResponse {
    ok: bool,
    sql: Option<String>,
    formatted: Option<String>,
    ast_json: Option<String>,
    error: Option<String>,
    stage_count: usize,
}

#[derive(Serialize)]
struct FormatResponse {
    ok: bool,
    formatted: Option<String>,
    error: Option<String>,
}

fn parse_source_dialect(s: &str) -> PipeDialect {
    match s.trim().to_ascii_lowercase().as_str() {
        "googlesql" | "google" | "bigquery" => PipeDialect::GoogleSql,
        _ => PipeDialect::Databricks,
    }
}

fn parse_target_dialect(s: &str) -> Dialect {
    match s.trim().to_ascii_lowercase().as_str() {
        "duckdb" => Dialect::DuckDb,
        "ansi" => Dialect::Ansi,
        _ => Dialect::DataFusion,
    }
}

#[wasm_bindgen]
pub fn compile_pipe_sql(
    input: &str,
    source_dialect: &str,
    target_dialect: &str,
    pretty: bool,
) -> String {
    let src = parse_source_dialect(source_dialect);
    let tgt = parse_target_dialect(target_dialect);

    let query = match parse(input) {
        Ok(q) => q,
        Err(e) => {
            return serde_json::to_string(&CompileResponse {
                ok: false,
                sql: None,
                formatted: None,
                ast_json: None,
                error: Some(e.to_string()),
                stage_count: 0,
            })
            .unwrap_or_else(|_| "{\"ok\":false,\"error\":\"serialization error\"}".to_string());
        }
    };

    let stage_count = query.stages.len();
    let ast_json = serde_json::to_string_pretty(&query).ok();
    let formatted = format_sql(input).ok();

    if let Err(e) = check(input, src) {
        return serde_json::to_string(&CompileResponse {
            ok: false,
            sql: None,
            formatted,
            ast_json,
            error: Some(e.to_string()),
            stage_count,
        })
        .unwrap_or_else(|_| "{\"ok\":false,\"error\":\"serialization error\"}".to_string());
    }

    let opts = CompileOptions {
        dialect: tgt,
        source_dialect: src,
        pretty,
    };

    match compile(input, &opts) {
        Ok(sql) => serde_json::to_string(&CompileResponse {
            ok: true,
            sql: Some(sql),
            formatted,
            ast_json,
            error: None,
            stage_count,
        }),
        Err(e) => serde_json::to_string(&CompileResponse {
            ok: false,
            sql: None,
            formatted,
            ast_json,
            error: Some(e.to_string()),
            stage_count,
        }),
    }
    .unwrap_or_else(|_| "{\"ok\":false,\"error\":\"serialization error\"}".to_string())
}

#[wasm_bindgen]
pub fn format_pipe_sql(input: &str) -> String {
    match format_sql(input) {
        Ok(formatted) => serde_json::to_string(&FormatResponse {
            ok: true,
            formatted: Some(formatted),
            error: None,
        }),
        Err(e) => serde_json::to_string(&FormatResponse {
            ok: false,
            formatted: None,
            error: Some(e.to_string()),
        }),
    }
    .unwrap_or_else(|_| "{\"ok\":false,\"error\":\"serialization error\"}".to_string())
}
