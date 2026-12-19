package com.yearlens.service;

import com.yearlens.model.ReviewModels.EvidenceItem;
import com.yearlens.model.ReviewModels.ParseResponse;
import com.yearlens.model.ReviewModels.SourceType;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class EvidenceParserService {

    private static final String[] MONTH_NAMES = {
            "Jan", "Feb", "Mar", "Apr", "May", "Jun",
            "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    };

    private static final Map<String, Integer> MONTH_LOOKUP = Map.ofEntries(
            Map.entry("jan", 1), Map.entry("january", 1),
            Map.entry("feb", 2), Map.entry("february", 2),
            Map.entry("mar", 3), Map.entry("march", 3),
            Map.entry("apr", 4), Map.entry("april", 4),
            Map.entry("may", 5),
            Map.entry("jun", 6), Map.entry("june", 6),
            Map.entry("jul", 7), Map.entry("july", 7),
            Map.entry("aug", 8), Map.entry("august", 8),
            Map.entry("sep", 9), Map.entry("sept", 9), Map.entry("september", 9),
            Map.entry("oct", 10), Map.entry("october", 10),
            Map.entry("nov", 11), Map.entry("november", 11),
            Map.entry("dec", 12), Map.entry("december", 12)
    );

    private static final Pattern ISO_DATE = Pattern.compile("(20\\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])");
    private static final Pattern ICS_DATE = Pattern.compile("DTSTART[^:]*:(20\\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\\d|3[01])");
    private static final Pattern WORD_MONTH = Pattern.compile("\\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern AMOUNT_PATTERN = Pattern.compile("(?:\\$|₹|USD\\s*|INR\\s*)?(\\d{1,3}(?:,\\d{3})*(?:\\.\\d{1,2})?)");

    private static final Set<String> DRAIN_WORDS = Set.of(
            "exhausted", "burnout", "burned", "burnt", "drained", "drain", "overwhelmed",
            "stressed", "stress", "anxious", "anxiety", "late", "overtime", "missed",
            "conflict", "delay", "delayed", "blocked", "blocker", "frustrated", "tired",
            "chaotic", "chaos", "cancelled", "cancel", "incident", "outage", "sick",
            "sleepless", "insomnia", "stretched", "rework", "scope", "creep", "deadline",
            "firefighting", "meeting", "back-to-back", "crunch", "regret", "failed", "stuck"
    );

    private static final Set<String> ENERGY_WORDS = Set.of(
            "energized", "excited", "proud", "breakthrough", "shipped", "launched", "launch",
            "flow", "deep", "focus", "focused", "clarity", "rested", "vacation", "break",
            "celebrated", "win", "won", "promoted", "promotion", "learned", "growth", "happy",
            "grateful", "calm", "balanced", "resolved", "completed", "milestone", "praised",
            "mentor", "collaborative", "creative", "healthy", "exercise", "gym", "run", "read"
    );

    private static final Set<String> PRIVATE_HINT_WORDS = Set.of(
            "therapy", "therapist", "salary", "medical", "diagnosis", "hospital",
            "divorce", "breakup", "password", "confidential", "private", "personal debt",
            "loan", "hr complaint", "mental health", "anxiety medication"
    );

    public ParseResponse parse(String rawText, String sourceName, SourceType requestedType, int startingIndex) {
        String safeSource = (sourceName == null || sourceName.isBlank()) ? "Uploaded Notes" : sourceName.trim();
        SourceType effectiveType = detectType(rawText, safeSource, requestedType);

        List<String> chunks = switch (effectiveType) {
            case CALENDAR -> parseIcsChunks(rawText);
            case EXPENSE_CSV, ACTIVITY_CSV -> parseCsvChunks(rawText);
            default -> parseTextChunks(rawText);
        };

        List<EvidenceItem> items = new ArrayList<>();
        Set<Integer> monthsSeen = new TreeSet<>();
        int idx = startingIndex;

        for (String chunk : chunks) {
            String trimmed = chunk.trim();
            if (trimmed.length() < 8) {
                continue;
            }
            int monthNum = extractMonthNumber(trimmed);
            if (monthNum >= 1 && monthNum <= 12) {
                monthsSeen.add(monthNum);
            }
            String monthLabel = monthNum >= 1 && monthNum <= 12 ? MONTH_NAMES[monthNum - 1] : "Undated";
            String dateLabel = extractDateLabel(trimmed, monthLabel);
            double amount = (effectiveType == SourceType.EXPENSE_CSV || trimmed.contains("$") || trimmed.contains("₹"))
                    ? extractAmount(trimmed) : 0.0;
            int sentiment = computeWordScore(trimmed);
            int energy = computeEnergySignal(trimmed);
            boolean likelyPrivate = containsPrivateHint(trimmed);
            List<String> tags = extractTags(trimmed, effectiveType, energy, amount);

            String id = String.format("EV-%02d", idx++);
            items.add(new EvidenceItem(
                    id,
                    safeSource,
                    effectiveType,
                    monthLabel,
                    monthNum,
                    dateLabel,
                    trimmed,
                    amount,
                    sentiment,
                    energy,
                    likelyPrivate,
                    tags
            ));
            if (items.size() >= 150) {
                break; // keep prompts concise and token-efficient
            }
        }

        List<String> missingMonths = new ArrayList<>();
        for (int m = 1; m <= 12; m++) {
            if (!monthsSeen.contains(m)) {
                missingMonths.add(MONTH_NAMES[m - 1]);
            }
        }

        return new ParseResponse(items, items.size(), monthsSeen.size(), missingMonths);
    }

    private SourceType detectType(String text, String sourceName, SourceType requested) {
        if (requested != null && requested != SourceType.MIXED) {
            return requested;
        }
        String lowerName = sourceName.toLowerCase(Locale.ROOT);
        if (text.contains("BEGIN:VEVENT") || lowerName.endsWith(".ics")) {
            return SourceType.CALENDAR;
        }
        if (lowerName.endsWith(".csv") || looksLikeCsv(text)) {
            String lower = text.toLowerCase(Locale.ROOT);
            if (lower.contains("amount") || lower.contains("cost") || lower.contains("expense") || lower.contains("spend")) {
                return SourceType.EXPENSE_CSV;
            }
            return SourceType.ACTIVITY_CSV;
        }
        String lower = text.toLowerCase(Locale.ROOT);
        if (lower.contains("retro") || lower.contains("went well") || lower.contains("action item")) {
            return SourceType.RETROSPECTIVE;
        }
        if (lower.contains("sprint") || lower.contains("deploy") || lower.contains("commit") || lower.contains("release")) {
            return SourceType.PROJECT_LOG;
        }
        return SourceType.JOURNAL;
    }

    private boolean looksLikeCsv(String text) {
        String[] lines = text.split("\\r?\\n");
        if (lines.length < 2) return false;
        int commaLines = 0;
        for (int i = 0; i < Math.min(lines.length, 5); i++) {
            if (lines[i].chars().filter(ch -> ch == ',').count() >= 2) {
                commaLines++;
            }
        }
        return commaLines >= 2;
    }

    private List<String> parseIcsChunks(String rawText) {
        List<String> events = new ArrayList<>();
        String[] blocks = rawText.split("BEGIN:VEVENT");
        for (int i = 1; i < blocks.length; i++) {
            String block = blocks[i];
            String summary = extractIcsField(block, "SUMMARY");
            String desc = extractIcsField(block, "DESCRIPTION");
            String date = "";
            Matcher m = ICS_DATE.matcher(block);
            if (m.find()) {
                date = m.group(1) + "-" + m.group(2) + "-" + m.group(3);
            }
            String combined = (date.isEmpty() ? "" : date + " — ")
                    + (summary.isEmpty() ? "Calendar Event" : summary)
                    + (desc.isEmpty() ? "" : ": " + desc);
            events.add(combined);
        }
        return events.isEmpty() ? parseTextChunks(rawText) : events;
    }

    private String extractIcsField(String block, String field) {
        for (String line : block.split("\\r?\\n")) {
            if (line.startsWith(field + ":")) {
                return line.substring(field.length() + 1).trim();
            }
        }
        return "";
    }

    private List<String> parseCsvChunks(String rawText) {
        List<String> rows = new ArrayList<>();
        String[] lines = rawText.split("\\r?\\n");
        if (lines.length == 0) return rows;

        String[] headers = lines[0].split(",");
        boolean hasHeader = lines[0].toLowerCase(Locale.ROOT).matches(".*(date|month|category|amount|note|description|event).*");
        int start = hasHeader ? 1 : 0;

        for (int i = start; i < lines.length; i++) {
            String line = lines[i].trim();
            if (line.isEmpty()) continue;
            if (hasHeader) {
                String[] cols = line.split(",");
                StringBuilder sb = new StringBuilder();
                for (int c = 0; c < Math.min(cols.length, headers.length); c++) {
                    String h = headers[c].trim();
                    String v = cols[c].trim();
                    if (!v.isEmpty()) {
                        if (!sb.isEmpty()) sb.append(" | ");
                        sb.append(h).append(": ").append(v);
                    }
                }
                rows.add(sb.toString());
            } else {
                rows.add(line.replace(",", " | "));
            }
        }
        return rows;
    }

    private List<String> parseTextChunks(String rawText) {
        String normalized = rawText.replace("\r\n", "\n").trim();
        String[] paragraphs = normalized.split("\\n{2,}");
        if (paragraphs.length >= 2) {
            List<String> result = new ArrayList<>();
            for (String p : paragraphs) {
                String trimmed = p.trim();
                if (trimmed.length() > 380) {
                    Collections.addAll(result, trimmed.split("\\n"));
                } else {
                    result.add(trimmed.replaceAll("\\s+", " "));
                }
            }
            return result;
        }
        return Arrays.stream(normalized.split("\\n"))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
    }

    private int extractMonthNumber(String text) {
        Matcher iso = ISO_DATE.matcher(text);
        if (iso.find()) {
            return Integer.parseInt(iso.group(2));
        }
        Matcher wm = WORD_MONTH.matcher(text);
        if (wm.find()) {
            return MONTH_LOOKUP.getOrDefault(wm.group(1).toLowerCase(Locale.ROOT), 0);
        }
        return 0;
    }

    private String extractDateLabel(String text, String monthLabel) {
        Matcher iso = ISO_DATE.matcher(text);
        if (iso.find()) {
            return iso.group(0);
        }
        return monthLabel;
    }

    private double extractAmount(String text) {
        // Strip ISO dates (e.g. 2026-01-25) so year/month digits are never mistaken for amounts
        String withoutDates = ISO_DATE.matcher(text).replaceAll(" ");
        Matcher m = AMOUNT_PATTERN.matcher(withoutDates);
        double best = 0.0;
        while (m.find()) {
            String raw = m.group(1).replace(",", "");
            try {
                double val = Double.parseDouble(raw);
                if (val >= 5 && val != 2024 && val != 2025 && val != 2026 && val != 2027) {
                    best = Math.max(best, val);
                }
            } catch (NumberFormatException ignored) {}
        }
        return best;
    }

    private int computeWordScore(String text) {
        String[] tokens = text.toLowerCase(Locale.ROOT).split("[^a-z]+");
        int score = 0;
        for (String t : tokens) {
            if (ENERGY_WORDS.contains(t)) score++;
            if (DRAIN_WORDS.contains(t)) score--;
        }
        return Math.max(-3, Math.min(3, score));
    }

    private int computeEnergySignal(String text) {
        int base = computeWordScore(text);
        String lower = text.toLowerCase(Locale.ROOT);
        if (lower.contains("burnout") || lower.contains("exhausted") || lower.contains("drained")) {
            base = Math.min(base, -2);
        }
        if (lower.contains("breakthrough") || lower.contains("energized") || lower.contains("rested")) {
            base = Math.max(base, 2);
        }
        return Math.max(-3, Math.min(3, base));
    }

    private boolean containsPrivateHint(String text) {
        String lower = text.toLowerCase(Locale.ROOT);
        for (String hint : PRIVATE_HINT_WORDS) {
            if (lower.contains(hint)) {
                return true;
            }
        }
        return false;
    }

    private List<String> extractTags(String text, SourceType type, int energy, double amount) {
        Set<String> tags = new LinkedHashSet<>();
        tags.add(type.name().toLowerCase(Locale.ROOT).replace("_", " "));
        if (energy <= -2) tags.add("draining");
        else if (energy >= 2) tags.add("energizing");
        if (amount >= 100) tags.add("expense");
        String lower = text.toLowerCase(Locale.ROOT);
        if (lower.contains("meeting") || lower.contains("calendar")) tags.add("meetings");
        if (lower.contains("ship") || lower.contains("launch") || lower.contains("release")) tags.add("delivery");
        if (lower.contains("health") || lower.contains("sleep") || lower.contains("gym")) tags.add("wellbeing");
        if (lower.contains("team") || lower.contains("manager") || lower.contains("mentor")) tags.add("people");
        return new ArrayList<>(tags);
    }

    public static String monthName(int monthNumber) {
        if (monthNumber < 1 || monthNumber > 12) return "Undated";
        return MONTH_NAMES[monthNumber - 1];
    }
}
