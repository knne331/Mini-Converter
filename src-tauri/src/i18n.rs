//! Runtime language for user-facing backend messages.

use std::sync::atomic::{AtomicU8, Ordering};

const GERMAN: u8 = 0;
const ENGLISH: u8 = 1;
static LANGUAGE: AtomicU8 = AtomicU8::new(GERMAN);

/// Set the UI language from the frontend (`"de"` or `"en"`).
pub fn set_language(value: &str) {
    let code = if value.eq_ignore_ascii_case("en") {
        ENGLISH
    } else {
        GERMAN
    };
    LANGUAGE.store(code, Ordering::SeqCst);
}

pub fn is_english() -> bool {
    LANGUAGE.load(Ordering::SeqCst) == ENGLISH
}

/// Pick the German or English text for the current UI language.
pub fn tr<'a>(german: &'a str, english: &'a str) -> &'a str {
    if is_english() {
        english
    } else {
        german
    }
}
