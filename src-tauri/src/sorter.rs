// sorter.rs: sorts a note into the five drawers with simple rules. No AI, no internet, no key.
//
// It reads the note a piece at a time (a sentence, or a part between commas) and looks for telltale
// words, the way you would skim:
//   Money     an amount: €800, $1,200, USD 1,200, 800 euros, ₹5,000
//   Decided   "agreed", "decided", "approved", "going with" ...
//   To do     "need to", "will send", "follow up", a deadline like "by Friday", or a piece that starts with
//             a doing word ("Send the logo")
//   Feelings  "felt rushed", "worried", "stuck", "relieved" ...
//   People    the other guests of the meeting, and names that follow "with", "told", "ask" ...
// A piece that matches nothing is simply not shown (it is still saved word for word in the notes file).
// When an API key is set, the AI sorts better and replaces these lines later.

use crate::notes::Drawers;

const MAX_PER_DRAWER: usize = 6;
const MAX_LINE_CHARS: usize = 90;

const DECIDED: &[&str] = &[
    "decided", "agreed", "agree on", "approved", "confirmed", "settled", "signed off", "sign off", "going with",
    "go with", "we chose", "chose", "picked", "final decision", "locked in", "green light", "greenlit", "is a go",
    "no longer", "dropped the", "cancelled", "canceled",
];

const TODO_PHRASES: &[&str] = &[
    "need to", "needs to", "needed to", "have to", "has to", "must", "should", "will send", "will do", "i'll",
    "i will", "we'll", "we will", "to send", "follow up", "follow-up", "remind", "todo", "to-do", "to do",
    "action item", "asked me to", "wants me to", "want me to", "please", "don't forget", "make sure", "next step",
    "wants the", "wants a", "wants an", "waiting for", "deadline", "due on", "due by", "due ",
];

// If a piece STARTS with one of these, it is an instruction ("Send the logo").
const TODO_STARTS: &[&str] = &[
    "send", "call", "email", "share", "prepare", "schedule", "book", "draft", "finish", "submit", "fix", "update",
    "review", "check", "ask", "tell", "ping", "write", "plan", "confirm", "reply", "book", "follow", "remember",
];

const FEELING_WORDS: &[&str] = &[
    "felt", "feel", "feeling", "feels", "worried", "worry", "anxious", "stressed", "stress", "rushed", "pressured",
    "happy", "glad", "tired", "exhausted", "drained", "frustrated", "annoyed", "stuck", "excited", "relieved",
    "nervous", "confused", "overwhelmed", "calm", "proud", "upset", "uneasy", "hopeful", "bored", "energised",
    "energized", "fired", "motivated", "discouraged",
];

const DEADLINE_WORDS: &[&str] = &[
    "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "tomorrow", "today", "tonight",
    "eod", "end", "next", "noon", "morning", "evening", "january", "february", "march", "april", "may", "june",
    "july", "august", "september", "october", "november", "december", "mon", "tue", "wed", "thu", "fri",
];

const NAME_CUES: &[&str] = &[
    "with", "from", "told", "tell", "ask", "asked", "call", "email", "ping", "met", "meet", "thanks", "thank",
    "to", "cc", "for",
];

const NOT_NAMES: &[&str] = &[
    "I", "The", "A", "An", "We", "They", "He", "She", "It", "This", "That", "My", "Our", "Monday", "Tuesday",
    "Wednesday", "Thursday", "Friday", "Saturday", "Sunday", "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December", "Today", "Tomorrow", "Tonight",
];

const CURRENCY_SYMBOLS: [char; 5] = ['€', '$', '£', '¥', '₹'];
const CURRENCY_CODES: &[&str] = &["usd", "eur", "inr", "gbp", "jpy", "aud", "cad", "chf", "rs", "aed", "sgd"];
const CURRENCY_AFTER: &[&str] = &[
    "euro", "euros", "dollar", "dollars", "usd", "eur", "inr", "rupee", "rupees", "rs", "pound", "pounds", "yen",
    "bucks", "lakh", "lakhs", "crore", "crores",
];

/// Sort a note with simple rules. `people` are the other guests of the meeting.
pub fn rule_sort(text: &str, people: &[String]) -> Drawers {
    let mut d = Drawers::default();
    // for each guest: the first piece that mentions them, and whether it landed in another drawer
    let mut mentions: Vec<Option<(String, bool)>> = vec![None; people.len()];

    for piece in pieces(text) {
        let lower = piece.to_lowercase();
        let (amounts, other_words) = money_in(&piece);
        for a in &amounts {
            push_unique(&mut d.money, a.clone());
        }
        let money_only = !amounts.is_empty() && other_words < 2;

        let mut placed = money_only;
        if !money_only {
            if has_any(&lower, DECIDED) {
                push_unique(&mut d.decided, line(&piece));
                placed = true;
            } else if is_todo(&lower) {
                push_unique(&mut d.todo, line(&piece));
                placed = true;
            } else if is_feeling(&lower) {
                push_unique(&mut d.feelings, line(&piece));
                placed = true;
            }
        }
        for (i, person) in people.iter().enumerate() {
            if mentions_person(&lower, person) && mentions[i].is_none() {
                mentions[i] = Some((piece.clone(), placed));
            }
        }
        // names after "with", "told", "ask" ...: just the name
        for name in cued_names(&piece) {
            let known = people.iter().any(|p| mentions_person(&name.to_lowercase(), p));
            if !known {
                push_unique(&mut d.people, name);
            }
        }
    }

    // People: a guest who is mentioned. Show what was said about them only if it went nowhere else.
    let mut named: Vec<String> = Vec::new();
    for (person, found) in people.iter().zip(mentions) {
        if let Some((piece, placed)) = found {
            let text = if placed { person.clone() } else { about(&piece, person) };
            named.push(text);
        }
    }
    named.append(&mut d.people);
    d.people = named;

    for drawer in [&mut d.decided, &mut d.todo, &mut d.people, &mut d.money, &mut d.feelings] {
        drawer.truncate(MAX_PER_DRAWER);
    }
    d
}

// ---------------------------------------------------------------- reading the note
/// The note cut into small pieces: at line ends, full stops, ! ? ; and commas (but not the comma in 1,200).
fn pieces(text: &str) -> Vec<String> {
    let chars: Vec<char> = text.chars().collect();
    let mut out = Vec::new();
    let mut current = String::new();
    for (i, &c) in chars.iter().enumerate() {
        let between_digits = i > 0
            && chars[i - 1].is_ascii_digit()
            && chars.get(i + 1).is_some_and(|n| n.is_ascii_digit());
        let cut = match c {
            '\n' | '\r' | '!' | '?' | ';' | '•' => true,
            '.' | ',' => !between_digits,
            _ => false,
        };
        if cut {
            out.push(std::mem::take(&mut current));
        } else {
            current.push(c);
        }
    }
    out.push(current);
    out.into_iter().filter_map(|p| clean_piece(&p)).collect()
}

/// Trim bullets and little joining words from the start of a piece. None if nothing is left.
fn clean_piece(raw: &str) -> Option<String> {
    let mut s = raw.trim().trim_start_matches(|c: char| "-*–—•> ".contains(c)).trim().to_string();
    loop {
        let lower = s.to_lowercase();
        let joiner = ["and ", "but ", "also ", "so ", "then ", "plus ", "oh and "].iter().find(|j| lower.starts_with(**j));
        match joiner {
            Some(j) => s = s[j.len()..].trim_start().to_string(),
            None => break,
        }
    }
    let s = s.trim().to_string();
    if s.chars().filter(|c| c.is_alphanumeric()).count() < 2 { None } else { Some(s) }
}

fn is_boundary(c: Option<char>) -> bool {
    c.is_none_or(|c| !c.is_alphanumeric())
}

/// Does `lower` contain `phrase` as whole words? (so "must" does not match "mustard")
fn has_phrase(lower: &str, phrase: &str) -> bool {
    let mut from = 0;
    while let Some(found) = lower[from..].find(phrase) {
        let start = from + found;
        let end = start + phrase.len();
        let before = lower[..start].chars().next_back();
        let after = lower[end..].chars().next();
        // a phrase that ends in a space ("due ") already ends on a word edge
        let edge_ok = phrase.ends_with(' ') || is_boundary(after);
        if is_boundary(before) && edge_ok {
            return true;
        }
        from = start + phrase.chars().next().map_or(1, |c| c.len_utf8());
    }
    false
}

fn has_any(lower: &str, phrases: &[&str]) -> bool {
    phrases.iter().any(|p| has_phrase(lower, p))
}

fn words(lower: &str) -> Vec<&str> {
    lower
        .split(|c: char| !c.is_alphanumeric() && c != '\'')
        .filter(|w| !w.is_empty())
        .collect()
}

fn is_todo(lower: &str) -> bool {
    if has_any(lower, TODO_PHRASES) || has_deadline(lower) {
        return true;
    }
    words(lower).first().is_some_and(|w| TODO_STARTS.contains(w))
}

/// "by Friday", "by tomorrow", "by 5", "by end of day"
fn has_deadline(lower: &str) -> bool {
    let w = words(lower);
    w.windows(2).any(|pair| {
        pair[0] == "by" && (DEADLINE_WORDS.contains(&pair[1]) || pair[1].chars().next().is_some_and(|c| c.is_ascii_digit()))
    })
}

fn is_feeling(lower: &str) -> bool {
    words(lower).iter().any(|w| FEELING_WORDS.contains(w))
}

// ---------------------------------------------------------------- money
fn trim_punct(token: &str) -> &str {
    token.trim_matches(|c: char| ",.;:!?()[]\"'".contains(c))
}

/// All the amounts in a piece, exactly as written, and how many words are left over.
fn money_in(piece: &str) -> (Vec<String>, usize) {
    let tokens: Vec<&str> = piece.split_whitespace().collect();
    let mut used = vec![false; tokens.len()];
    let mut amounts = Vec::new();

    for i in 0..tokens.len() {
        let t = trim_punct(tokens[i]);
        if !looks_like_number(t) {
            continue;
        }
        let first = t.chars().next();
        let last = t.chars().next_back();
        let has_symbol = first.is_some_and(|c| CURRENCY_SYMBOLS.contains(&c)) || last.is_some_and(|c| CURRENCY_SYMBOLS.contains(&c));
        if has_symbol {
            amounts.push(t.to_string());
            used[i] = true;
        } else if i > 0 && CURRENCY_CODES.contains(&trim_punct(tokens[i - 1]).to_lowercase().as_str()) {
            amounts.push(format!("{} {}", trim_punct(tokens[i - 1]), t));
            used[i - 1] = true;
            used[i] = true;
        } else if i + 1 < tokens.len() && CURRENCY_AFTER.contains(&trim_punct(tokens[i + 1]).to_lowercase().as_str()) {
            amounts.push(format!("{} {}", t, trim_punct(tokens[i + 1])));
            used[i] = true;
            used[i + 1] = true;
        }
    }
    let left = tokens
        .iter()
        .zip(&used)
        .filter(|(t, u)| !**u && t.chars().any(|c| c.is_alphabetic()))
        .count();
    (amounts, left)
}

/// "800", "1,200", "€800", "₹5,000", "50k": digits (with , and .), maybe a currency sign or k/m.
fn looks_like_number(t: &str) -> bool {
    let body: String = t.chars().filter(|c| !CURRENCY_SYMBOLS.contains(c)).collect();
    let body = body.trim_end_matches(['k', 'K', 'm', 'M']);
    !body.is_empty()
        && body.chars().any(|c| c.is_ascii_digit())
        && body.chars().all(|c| c.is_ascii_digit() || c == ',' || c == '.')
}

// ---------------------------------------------------------------- people
fn mentions_person(lower: &str, person: &str) -> bool {
    let full = person.trim().to_lowercase();
    if full.is_empty() {
        return false;
    }
    let first = full.split_whitespace().next().unwrap_or(&full);
    has_phrase(lower, &full) || (first.chars().count() >= 3 && has_phrase(lower, first))
}

/// Names that follow a cue word: "talked with Priya", "ask Arjun".
fn cued_names(piece: &str) -> Vec<String> {
    let tokens: Vec<&str> = piece.split_whitespace().collect();
    let mut names = Vec::new();
    for pair in tokens.windows(2) {
        let cue = trim_punct(pair[0]).to_lowercase();
        let next = trim_punct(pair[1]);
        let capitalised = next.chars().next().is_some_and(|c| c.is_uppercase())
            && next.chars().skip(1).all(|c| c.is_alphabetic())
            && next.chars().count() >= 2;
        if NAME_CUES.contains(&cue.as_str()) && capitalised && !NOT_NAMES.contains(&next) {
            names.push(next.to_string());
        }
    }
    names
}

/// "Lena: wants the logo" from "Lena wants the logo" (what was said about this person).
fn about(piece: &str, person: &str) -> String {
    let first = person.split_whitespace().next().unwrap_or(person);
    let rest = match piece.to_lowercase().find(&first.to_lowercase()) {
        Some(at) => format!("{}{}", &piece[..at], &piece[at + first.len()..]),
        None => piece.to_string(),
    };
    let rest = rest.trim().trim_matches(|c: char| ",.;:-".contains(c)).trim();
    if rest.chars().filter(|c| c.is_alphanumeric()).count() < 3 {
        person.to_string()
    } else {
        line(&format!("{person}: {rest}"))
    }
}

// ---------------------------------------------------------------- tidying
/// A capital letter at the start, and not longer than a short line.
fn line(piece: &str) -> String {
    let piece = piece.trim();
    let mut chars = piece.chars();
    let mut s: String = match chars.next() {
        Some(c) => c.to_uppercase().collect::<String>() + chars.as_str(),
        None => String::new(),
    };
    if s.chars().count() > MAX_LINE_CHARS {
        let cut: String = s.chars().take(MAX_LINE_CHARS).collect();
        let at = cut.rfind(' ').unwrap_or(cut.len());
        s = format!("{}...", cut[..at].trim_end());
    }
    s
}

fn push_unique(list: &mut Vec<String>, item: String) {
    if !list.iter().any(|x| x.eq_ignore_ascii_case(&item)) {
        list.push(item);
    }
}

// ---------------------------------------------------------------- tests
// Run with: cargo test
#[cfg(test)]
mod tests {
    use super::*;

    fn sort(text: &str) -> Drawers {
        rule_sort(text, &[])
    }

    #[test]
    fn the_example_from_the_plan_lands_in_three_drawers() {
        let d = rule_sort("Lena wants the logo by Friday, €800, felt rushed", &["Lena Fischer".to_string()]);
        assert_eq!(d.todo, vec!["Lena wants the logo by Friday".to_string()]);
        assert_eq!(d.money, vec!["€800".to_string()]);
        assert_eq!(d.feelings, vec!["Felt rushed".to_string()]);
        assert_eq!(d.people, vec!["Lena Fischer".to_string()]); // named, and her line is already in To do
        assert!(d.decided.is_empty());
    }

    #[test]
    fn amounts_are_found_in_the_usual_ways_exactly_as_written() {
        let d = sort("Budget USD 1,200. Printing is 800 euros. Retainer ₹5,000. Fee $90, call at 3pm");
        assert_eq!(d.money, vec!["USD 1,200", "800 euros", "₹5,000", "$90"]);
    }

    #[test]
    fn a_comma_inside_a_number_does_not_split_it() {
        assert_eq!(pieces("It costs 1,200 total, fine"), vec!["It costs 1,200 total".to_string(), "fine".to_string()]);
    }

    #[test]
    fn a_piece_that_is_only_an_amount_is_only_money() {
        let d = sort("€800");
        assert_eq!(d.money, vec!["€800".to_string()]);
        assert!(d.todo.is_empty() && d.decided.is_empty() && d.feelings.is_empty());
    }

    #[test]
    fn decisions_are_found() {
        let d = sort("We agreed to go with the blue version. Approved the new budget.");
        assert_eq!(d.decided.len(), 2);
        assert!(d.decided[0].starts_with("We agreed"));
    }

    #[test]
    fn to_dos_are_found_by_phrase_deadline_or_a_doing_word() {
        let d = sort("I need to send the invoice. Meeting notes by tomorrow. Call Sam about the lease");
        assert_eq!(d.todo.len(), 3);
    }

    #[test]
    fn feelings_are_found() {
        let d = sort("Felt calm after. Honestly a bit worried about the launch");
        assert_eq!(d.feelings.len(), 2);
    }

    #[test]
    fn words_inside_other_words_do_not_count() {
        // "mustard" is not "must", "bydlo" is not "by", "tiredness" is not "tired"
        let d = sort("The mustard was lovely");
        assert!(d.todo.is_empty() && d.feelings.is_empty() && d.decided.is_empty());
    }

    #[test]
    fn a_guest_who_is_only_mentioned_gets_a_line_about_them() {
        let d = rule_sort("Arjun has a new baby", &["Arjun Rao".to_string()]);
        assert_eq!(d.people, vec!["Arjun Rao: has a new baby".to_string()]);
    }

    #[test]
    fn names_after_a_cue_word_are_picked_up() {
        let d = sort("Talked with Priya about the launch. Ask Arjun on Monday");
        assert_eq!(d.people, vec!["Priya".to_string(), "Arjun".to_string()]);
    }

    #[test]
    fn nothing_found_means_empty_drawers_not_a_crash() {
        let d = sort("The weather was lovely");
        assert_eq!(d, Drawers::default());
        assert_eq!(sort(""), Drawers::default());
        assert_eq!(sort("   \n  ..., "), Drawers::default());
    }

    #[test]
    fn long_lines_are_shortened_and_each_drawer_holds_six() {
        let long = format!("We agreed {}", "very long words ".repeat(20));
        let d = sort(&long);
        assert!(d.decided[0].ends_with("...") && d.decided[0].chars().count() <= MAX_LINE_CHARS + 3);
        let many: String = (1..=10).map(|n| format!("Need to do thing {n}. ")).collect();
        assert_eq!(sort(&many).todo.len(), MAX_PER_DRAWER);
    }

    #[test]
    fn bullets_and_joining_words_are_trimmed() {
        let d = sort("- and we decided on Tuesday\n* also need to call Sam");
        assert_eq!(d.decided, vec!["We decided on Tuesday".to_string()]);
        assert_eq!(d.todo, vec!["Need to call Sam".to_string()]);
    }
}
