package com.yearlens.service;

import com.yearlens.model.ReviewModels.EvidenceItem;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
public class PrivacyGuardService {

    public record FilterResult(
            List<EvidenceItem> publicEvidence,
            List<EvidenceItem> excludedEvidence,
            List<String> activeKeywords
    ) {}

    public FilterResult filterForSharing(List<EvidenceItem> allEvidence,
                                         List<String> baseKeywords,
                                         List<String> extraPrivateIds,
                                         List<String> extraKeywords) {
        Set<String> excludedIds = new HashSet<>();
        if (extraPrivateIds != null) {
            excludedIds.addAll(extraPrivateIds);
        }

        List<String> keywords = new ArrayList<>();
        if (baseKeywords != null) {
            baseKeywords.stream().filter(k -> k != null && !k.isBlank()).map(String::trim).forEach(keywords::add);
        }
        if (extraKeywords != null) {
            extraKeywords.stream().filter(k -> k != null && !k.isBlank()).map(String::trim).forEach(keywords::add);
        }

        List<EvidenceItem> allowed = new ArrayList<>();
        List<EvidenceItem> excluded = new ArrayList<>();

        for (EvidenceItem item : allEvidence) {
            boolean matchesKeyword = containsAnyKeyword(item.content(), keywords);
            if (item.privateItem() || excludedIds.contains(item.id()) || matchesKeyword) {
                excluded.add(item);
            } else {
                allowed.add(item);
            }
        }

        return new FilterResult(allowed, excluded, keywords);
    }

    public boolean auditTextClean(String text, List<EvidenceItem> excludedEvidence, List<String> keywords) {
        if (text == null || text.isBlank()) return true;
        String lower = text.toLowerCase(Locale.ROOT);
        for (String kw : keywords) {
            if (kw.length() >= 3 && lower.contains(kw.toLowerCase(Locale.ROOT))) {
                return false;
            }
        }
        for (EvidenceItem ex : excludedEvidence) {
            if (lower.contains(ex.id().toLowerCase(Locale.ROOT))) {
                return false;
            }
            String snippet = ex.content().length() > 28
                    ? ex.content().substring(0, 28).toLowerCase(Locale.ROOT)
                    : ex.content().toLowerCase(Locale.ROOT);
            if (snippet.length() >= 12 && lower.contains(snippet)) {
                return false;
            }
        }
        return true;
    }

    public String redactKeywords(String text, List<String> keywords) {
        if (text == null) return "";
        String sanitized = text;
        for (String kw : keywords) {
            if (kw != null && kw.trim().length() >= 3) {
                sanitized = sanitized.replaceAll("(?i)" + java.util.regex.Pattern.quote(kw.trim()), "[redacted]");
            }
        }
        return sanitized;
    }

    private boolean containsAnyKeyword(String content, List<String> keywords) {
        if (content == null || keywords.isEmpty()) return false;
        String lower = content.toLowerCase(Locale.ROOT);
        for (String kw : keywords) {
            if (kw.length() >= 2 && lower.contains(kw.toLowerCase(Locale.ROOT))) {
                return true;
            }
        }
        return false;
    }
}
