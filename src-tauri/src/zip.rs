//! Minimal ZIP reader for DOCX, ODT, EPUB, PPTX and XLSX files.
//! Reads the central directory and supports stored and deflated entries.

use flate2::read::DeflateDecoder;
use std::collections::HashMap;
use std::io::Read;

fn u16_le(bytes: &[u8], offset: usize) -> Result<u16, String> {
    let slice = bytes
        .get(offset..offset + 2)
        .ok_or_else(|| "ZIP-Datei ist unvollständig.".to_string())?;
    Ok(u16::from_le_bytes([slice[0], slice[1]]))
}

fn u32_le(bytes: &[u8], offset: usize) -> Result<u32, String> {
    let slice = bytes
        .get(offset..offset + 4)
        .ok_or_else(|| "ZIP-Datei ist unvollständig.".to_string())?;
    Ok(u32::from_le_bytes([slice[0], slice[1], slice[2], slice[3]]))
}

/// Read every file entry of a ZIP archive into memory.
pub fn read_zip(bytes: &[u8]) -> Result<HashMap<String, Vec<u8>>, String> {
    if bytes.len() < 22 {
        return Err("ZIP-Datei ist zu kurz.".to_string());
    }
    let min = bytes.len().saturating_sub(65_557);
    let mut eocd: Option<usize> = None;
    let mut cursor = bytes.len() - 22;
    loop {
        if bytes.get(cursor..cursor + 4) == Some(&[0x50, 0x4b, 0x05, 0x06]) {
            eocd = Some(cursor);
            break;
        }
        if cursor == min {
            break;
        }
        cursor -= 1;
    }
    let eocd = eocd.ok_or_else(|| "ZIP-Verzeichnis nicht gefunden.".to_string())?;
    let count = u16_le(bytes, eocd + 10)? as usize;
    let cd_offset = u32_le(bytes, eocd + 16)? as usize;

    let mut files = HashMap::new();
    let mut pos = cd_offset;
    for _ in 0..count {
        if bytes.get(pos..pos + 4) != Some(&[0x50, 0x4b, 0x01, 0x02]) {
            return Err("ZIP-Verzeichniseintrag ist ungültig.".to_string());
        }
        let method = u16_le(bytes, pos + 10)?;
        let compressed_size = u32_le(bytes, pos + 20)? as usize;
        let name_len = u16_le(bytes, pos + 28)? as usize;
        let extra_len = u16_le(bytes, pos + 30)? as usize;
        let comment_len = u16_le(bytes, pos + 32)? as usize;
        let local_offset = u32_le(bytes, pos + 42)? as usize;
        let name_start = pos + 46;
        let name_end = name_start + name_len;
        let name_bytes = bytes
            .get(name_start..name_end)
            .ok_or_else(|| "ZIP-Dateiname ist unvollständig.".to_string())?;
        let name = String::from_utf8_lossy(name_bytes).to_string();
        pos = name_end
            .checked_add(extra_len)
            .and_then(|value| value.checked_add(comment_len))
            .ok_or_else(|| "ZIP-Verzeichnis ist ungültig.".to_string())?;

        if bytes.get(local_offset..local_offset + 4) != Some(&[0x50, 0x4b, 0x03, 0x04]) {
            return Err("ZIP-Dateikopf ist ungültig.".to_string());
        }
        let local_name_len = u16_le(bytes, local_offset + 26)? as usize;
        let local_extra_len = u16_le(bytes, local_offset + 28)? as usize;
        let data_start = local_offset
            .checked_add(30)
            .and_then(|value| value.checked_add(local_name_len))
            .and_then(|value| value.checked_add(local_extra_len))
            .ok_or_else(|| "ZIP-Dateikopf ist ungültig.".to_string())?;
        let data_end = data_start
            .checked_add(compressed_size)
            .ok_or_else(|| "ZIP-Datei ist unvollständig.".to_string())?;
        let data = bytes
            .get(data_start..data_end)
            .ok_or_else(|| "ZIP-Datei ist unvollständig.".to_string())?;

        let content = match method {
            0 => data.to_vec(),
            8 => {
                let mut decoder = DeflateDecoder::new(data);
                let mut out = Vec::new();
                decoder
                    .read_to_end(&mut out)
                    .map_err(|error| format!("ZIP-Datei konnte nicht entpackt werden: {error}"))?;
                out
            }
            other => return Err(format!("ZIP-Kompression {other} wird nicht unterstützt.")),
        };
        files.insert(name, content);
    }
    Ok(files)
}
