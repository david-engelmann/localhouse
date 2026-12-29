use pipesql_core::{
    check, compile, format_sql, parse, rewrite_sql, CompileOptions, Dialect, PipeDialect,
};
use serde::Serialize;
use wasm_bindgen::prelude::*;

#[derive(Serialize)]
struct StageInfo {
    index: usize,
    op: String,
    summary: String,
}

#[derive(Serialize)]
struct CompileResponse {
    ok: bool,
    sql: Option<String>,
    formatted: Option<String>,
    ast_json: Option<String>,
    error: Option<String>,
    stage_count: usize,
    base_summary: String,
    stages: Vec<StageInfo>,
    can_autofix: bool,
}

#[derive(Serialize)]
struct FormatResponse {
    ok: bool,
    formatted: Option<String>,
    error: Option<String>,
}

#[derive(Serialize)]
struct RewriteResponse {
    ok: bool,
    rewritten: Option<String>,
    rewrite_count: usize,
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

fn compact_slice(input: &str, start: usize, end: usize, max_chars: usize) -> String {
    let s = input.get(start..end).unwrap_or("");
    let normalized = s
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    let trimmed = normalized
        .strip_prefix("|>")
        .map(str::trim_start)
        .unwrap_or(&normalized);
    if trimmed.chars().count() <= max_chars {
        trimmed.to_string()
    } else {
        let mut out: String = trimmed.chars().take(max_chars.saturating_sub(1)).collect();
        out.push('…');
        out
    }
}

fn fallback_err(msg: &str) -> String {
    format!("{{\"ok\":false,\"error\":\"{}\",\"stage_count\":0,\"base_summary\":\"\",\"stages\":[],\"can_autofix\":false}}", msg)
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
                base_summary: String::new(),
                stages: Vec::new(),
                can_autofix: false,
            })
            .unwrap_or_else(|_| fallback_err("serialization error"));
        }
    };

    let base_span = query.base.span();
    let base_summary = compact_slice(input, base_span.start, base_span.end, 44);
    let stages: Vec<StageInfo> = query
        .stages
        .iter()
        .enumerate()
        .map(|(i, st)| {
            let raw = compact_slice(input, st.span.start, st.span.end, 52);
            let op_name = st.op.name().to_string();
            let stripped = raw
                .strip_prefix(&op_name)
                .map(str::trim_start)
                .unwrap_or(&raw)
                .to_string();
            StageInfo {
                index: i + 1,
                op: op_name,
                summary: if stripped.is_empty() { raw } else { stripped },
            }
        })
        .collect();

    let stage_count = query.stages.len();
    let ast_json = serde_json::to_string_pretty(&query).ok();
    let formatted = format_sql(input).ok();

    if let Err(e) = check(input, src) {
        let can_autofix = src == PipeDialect::Databricks
            && matches!(rewrite_sql(input, PipeDialect::Databricks), Ok((_, c)) if c > 0);
        return serde_json::to_string(&CompileResponse {
            ok: false,
            sql: None,
            formatted,
            ast_json,
            error: Some(e.to_string()),
            stage_count,
            base_summary,
            stages,
            can_autofix,
        })
        .unwrap_or_else(|_| fallback_err("serialization error"));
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
            base_summary,
            stages,
            can_autofix: false,
        }),
        Err(e) => serde_json::to_string(&CompileResponse {
            ok: false,
            sql: None,
            formatted,
            ast_json,
            error: Some(e.to_string()),
            stage_count,
            base_summary,
            stages,
            can_autofix: false,
        }),
    }
    .unwrap_or_else(|_| fallback_err("serialization error"))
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

#[wasm_bindgen]
pub fn rewrite_pipe_sql(input: &str, source_dialect: &str) -> String {
    let src = parse_source_dialect(source_dialect);
    match rewrite_sql(input, src) {
        Ok((rewritten, rewrite_count)) => serde_json::to_string(&RewriteResponse {
            ok: true,
            rewritten: Some(rewritten),
            rewrite_count,
            error: None,
        }),
        Err(e) => serde_json::to_string(&RewriteResponse {
            ok: false,
            rewritten: None,
            rewrite_count: 0,
            error: Some(e.to_string()),
        }),
    }
    .unwrap_or_else(|_| "{\"ok\":false,\"rewrite_count\":0,\"error\":\"serialization error\"}".to_string())
}
