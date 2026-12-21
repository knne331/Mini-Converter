//! Error type used by the converters and the user-facing error mapping.

use crate::i18n::tr;

#[derive(Debug)]
pub enum AppError {
    /// A message written for the user.
    User(String),
    /// An internal error that is mapped to a general message.
    Other(String),
}

impl AppError {
    pub fn user(message: impl Into<String>) -> Self {
        Self::User(message.into())
    }

    pub fn other(message: impl Into<String>) -> Self {
        Self::Other(message.into())
    }
}

impl From<std::io::Error> for AppError {
    fn from(error: std::io::Error) -> Self {
        Self::Other(error.to_string())
    }
}

/// Maps an error to the short message that the UI shows in the current language.
pub fn friendly_error(error: AppError) -> String {
    match error {
        AppError::User(message) => message,
        AppError::Other(message) => {
            let lower = message.to_lowercase();
            if lower.contains("password") {
                tr(
                    "Das PDF ist passwortgeschützt. Entferne den Schutz und versuche es erneut.",
                    "The PDF is password-protected. Remove the protection and try again.",
                )
                .to_string()
            } else if lower.contains("enoent") || lower.contains("no such file") {
                tr(
                    "Die Datei wurde nicht gefunden. Wurde sie verschoben oder umbenannt?",
                    "The file was not found. Was it moved or renamed?",
                )
                .to_string()
            } else if lower.contains("eacces")
                || lower.contains("eperm")
                || lower.contains("permission denied")
            {
                tr(
                    "Auf die Datei konnte nicht zugegriffen werden. Prüfe, ob sie in einem anderen Programm geöffnet ist.",
                    "The file could not be accessed. Check whether it is open in another program.",
                )
                .to_string()
            } else {
                tr(
                    "Die Datei konnte nicht umgewandelt werden. Möglicherweise ist sie beschädigt oder hat ein nicht unterstütztes Profil.",
                    "The file could not be converted. It may be damaged or have an unsupported profile.",
                )
                .to_string()
            }
        }
    }
}
