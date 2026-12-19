//! Shared entity decoding for XML and HTML-like text.
//!
//! XML knows only the five predefined entities, while HTML, Office and EPUB
//! text additionally use common named HTML entities. Both formats share the
//! same numeric character reference rules.

const XML_NAMED: &[(&str, char)] = &[
    ("amp", '&'),
    ("lt", '<'),
    ("gt", '>'),
    ("quot", '"'),
    ("apos", '\''),
];

const HTML_NAMED: &[(&str, char)] = &[
    ("amp", '&'),
    ("lt", '<'),
    ("gt", '>'),
    ("quot", '"'),
    ("apos", '\''),
    ("nbsp", ' '),
    ("ndash", '–'),
    ("mdash", '—'),
    ("hellip", '…'),
    ("copy", '©'),
    ("reg", '®'),
    ("euro", '€'),
    ("auml", 'ä'),
    ("ouml", 'ö'),
    ("uuml", 'ü'),
    ("Auml", 'Ä'),
    ("Ouml", 'Ö'),
    ("Uuml", 'Ü'),
    ("szlig", 'ß'),
];

pub(crate) fn decode_xml(raw: &str) -> String {
    decode(raw, XML_NAMED)
}

pub(crate) fn decode_html(raw: &str) -> String {
    decode(raw, HTML_NAMED)
}

fn decode(raw: &str, named: &[(&str, char)]) -> String {
    let mut out = String::with_capacity(raw.len());
    let mut rest = raw;
    while let Some(index) = rest.find('&') {
        out.push_str(&rest[..index]);
        let after = &rest[index + 1..];
        if let Some(end) = after.find(';') {
            if let Some(decoded) = decode_entity(&after[..end], named) {
                out.push(decoded);
                rest = &after[end + 1..];
                continue;
            }
        }
        out.push('&');
        rest = after;
    }
    out.push_str(rest);
    out
}

fn decode_entity(entity: &str, named: &[(&str, char)]) -> Option<char> {
    if let Some(hex) = entity
        .strip_prefix("#x")
        .or_else(|| entity.strip_prefix("#X"))
    {
        if hex.is_empty() || !hex.bytes().all(|byte| byte.is_ascii_hexdigit()) {
            return None;
        }
        return u32::from_str_radix(hex, 16)
            .ok()
            .filter(|point| *point > 0)
            .and_then(char::from_u32);
    }
    if let Some(decimal) = entity.strip_prefix('#') {
        if decimal.is_empty() || !decimal.bytes().all(|byte| byte.is_ascii_digit()) {
            return None;
        }
        return decimal
            .parse::<u32>()
            .ok()
            .filter(|point| *point > 0)
            .and_then(char::from_u32);
    }
    named
        .iter()
        .find(|(name, _)| *name == entity)
        .map(|(_, value)| *value)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_xml_and_html_entities() {
        assert_eq!(
            decode_xml("<&lt;&gt;&quot;&apos;&amp; &#65;&#x42; &nbsp; &#0; &#xD800; &#xZZ; &#x+41; &amp"),
            "<<>\"'& AB &nbsp; &#0; &#xD800; &#xZZ; &#x+41; &amp"
        );
        assert_eq!(
            decode_html("A&nbsp;B &ndash; &mdash; &hellip; &copy; &reg; &euro; &auml;&ouml;&uuml;&Auml;&Ouml;&Uuml;&szlig; &#x42; &#x1F600; &bogus; &amp"),
            "A B – — … © ® € äöüÄÖÜß B 😀 &bogus; &amp"
        );
    }
}
