package com.yearlens.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.yearlens.config.AppProperties;
import com.yearlens.model.ReviewModels.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class GenAiOrchestratorService {

    private static final Logger log = LoggerFactory.getLogger(GenAiOrchestratorService.class);

    private final AppProperties properties;
    private final ObjectMapper objectMapper;
    private final DeterministicAnalysisEngine deterministicEngine;
    private final PrivacyGuardService privacyGuard;
    private final HttpClient httpClient;

    public GenAiOrchestratorService(AppProperties properties,
                                    ObjectMapper objectMapper,
                                    DeterministicAnalysisEngine deterministicEngine,
                                    PrivacyGuardService privacyGuard) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.deterministicEngine = deterministicEngine;
        this.privacyGuard = privacyGuard;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
    }

    public YearReviewResponse analyzeYear(String reviewId, AnalyzeRequest request) {
        List<MonthlyMetric> metrics = deterministicEngine.computeMonthlyMetrics(request.evidence());
        List<String> missingMonths = deterministicEngine.computeMissingMonths(metrics);
        YearReviewResponse baseline = deterministicEngine.analyze(reviewId, request, metrics, missingMonths);

        Set<String> validIds = request.evidence().stream().map(EvidenceItem::id).collect(Collectors.toSet());
        String compactVault = buildCompactEvidenceDigest(request.evidence());

        String prompt = """
                You are an honest, evidence-grounded Year-in-Review Analyst.
                Analyze the following user records and return ONLY valid JSON (no markdown fences) with this exact shape:
                {
                  "executiveSummary": "2-3 sentence honest synthesis",
                  "patterns": [{"title":"","claim":"","whyItMatters":"","evidenceIds":["EV-01"],"thinEvidenceNote":""}],
                  "turningPoints": [{"title":"","claim":"","whyItMatters":"","evidenceIds":["EV-02"],"thinEvidenceNote":""}],
                  "blindSpots": [{"title":"","claim":"","whyItMatters":"","evidenceIds":[],"thinEvidenceNote":""}]
                }
                Rules:
                - Write strictly in second person ("you" / "your"), NEVER third person ("the user").
                - Every insight MUST reference real evidenceIds from the list below. Never invent IDs.
                - If evidence is thin (0-1 items), plainly admit it in thinEvidenceNote.
                - Scope: %s | User goals: %s | Missing months: %s
                Evidence vault:
                %s
                """.formatted(
                request.scope() == null ? "Personal" : request.scope(),
                request.userGoals() == null ? "None stated" : request.userGoals(),
                missingMonths.isEmpty() ? "None" : String.join(", ", missingMonths),
                compactVault
        );

        // Tier 1: Gemini
        if (properties.getAi().hasGemini()) {
            try {
                String raw = callGemini(prompt);
                YearReviewResponse enriched = mergeAndVerify(baseline, raw, validIds, "Tier 1: Gemini", false);
                if (enriched != null) return enriched;
            } catch (Exception ex) {
                log.warn("Tier 1 Gemini failed, failing over to Tier 2 Groq: {}", ex.getMessage());
            }
        }

        // Tier 2: Groq
        if (properties.getAi().hasGroq()) {
            try {
                String raw = callGroq(prompt);
                YearReviewResponse enriched = mergeAndVerify(baseline, raw, validIds, "Tier 2: Groq", true);
                if (enriched != null) return enriched;
            } catch (Exception ex) {
                log.warn("Tier 2 Groq failed, failing over to Tier 3 Deterministic Engine: {}", ex.getMessage());
            }
        }

        // Tier 3: Deterministic Engine
        boolean fallback = properties.getAi().hasGemini() || properties.getAi().hasGroq();
        return new YearReviewResponse(
                baseline.reviewId(),
                baseline.title(),
                baseline.scope(),
                baseline.executiveSummary(),
                "Tier 3: Deterministic Engine",
                fallback,
                fallback
                        ? "Upstream LLM unavailable; fell back cleanly to zero-hallucination deterministic engine."
                        : "Running on zero-hallucination deterministic engine (set GEMINI_API_KEY or GROQ_API_KEY to enable Tier 1/2 synthesis).",
                baseline.evidenceCount(),
                baseline.privateCount(),
                baseline.missingMonths(),
                baseline.monthlyMetrics(),
                baseline.patterns(),
                baseline.turningPoints(),
                baseline.blindSpots(),
                baseline.evidence(),
                baseline.privateKeywords(),
                baseline.yearAheadPlan(),
                baseline.generatedAt()
        );
    }

    public AskResponse askQuestion(YearReviewResponse review, String question) {
        Set<String> validIds = review.evidence().stream().map(EvidenceItem::id).collect(Collectors.toSet());
        String prompt = """
                You are an honest Year-in-Review Analyst answering a user's question strictly from their evidence vault.
                Return ONLY valid JSON:
                {"answer":"","citedEvidenceIds":["EV-01"],"thinEvidenceAdmission":""}
                If evidence is thin or missing, plainly say so in thinEvidenceAdmission. Never fabricate facts.
                Question: %s
                Missing months: %s
                Evidence vault:
                %s
                """.formatted(
                question,
                review.missingMonths().isEmpty() ? "None" : String.join(", ", review.missingMonths()),
                buildCompactEvidenceDigest(review.evidence())
        );

        if (properties.getAi().hasGemini()) {
            try {
                AskResponse resp = parseAskResponse(callGemini(prompt), question, validIds, "Tier 1: Gemini", false);
                if (resp != null) return resp;
            } catch (Exception ex) {
                log.warn("Tier 1 Gemini Q&A failed: {}", ex.getMessage());
            }
        }
        if (properties.getAi().hasGroq()) {
            try {
                AskResponse resp = parseAskResponse(callGroq(prompt), question, validIds, "Tier 2: Groq", true);
                if (resp != null) return resp;
            } catch (Exception ex) {
                log.warn("Tier 2 Groq Q&A failed: {}", ex.getMessage());
            }
        }
        return deterministicEngine.answerQuestion(review, question);
    }

    public ChallengeResponse reshapeInsight(YearReviewResponse review, Insight target, String challengeText) {
        String updatedClaim = String.format("Reshaped with your context: %s (previously: %s)",
                challengeText.trim(),
                DeterministicAnalysisEngine.shorten(target.claim(), 90));
        String tierUsed = "Tier 3: Deterministic Engine";

        String prompt = """
                The user is challenging this year-in-review insight. Rewrite it honestly to incorporate their correction.
                Original insight: %s — %s
                User challenge: %s
                Return ONLY valid JSON: {"claim":"","whyItMatters":"","acknowledgment":""}
                """.formatted(target.title(), target.claim(), challengeText);

        String why = target.whyItMatters();
        String ack = "Updated this conclusion with your real-world context and regenerated your year-ahead plan.";

        String raw = tryCallLlm(prompt);
        if (raw != null) {
            try {
                JsonNode node = objectMapper.readTree(stripJsonFences(raw));
                if (node.hasNonNull("claim") && !node.get("claim").asText().isBlank()) {
                    updatedClaim = node.get("claim").asText().trim();
                    tierUsed = properties.getAi().hasGemini() ? "Tier 1: Gemini" : "Tier 2: Groq";
                }
                if (node.hasNonNull("whyItMatters") && !node.get("whyItMatters").asText().isBlank()) {
                    why = node.get("whyItMatters").asText().trim();
                }
                if (node.hasNonNull("acknowledgment") && !node.get("acknowledgment").asText().isBlank()) {
                    ack = node.get("acknowledgment").asText().trim();
                }
            } catch (Exception ex) {
                log.warn("Could not parse LLM challenge JSON, keeping deterministic reshape: {}", ex.getMessage());
            }
        }

        Insight updated = new Insight(
                target.id(),
                target.category(),
                target.title(),
                updatedClaim,
                why,
                target.evidenceIds(),
                target.evidenceStrength(),
                Math.min(95, target.confidenceScore() + 8),
                target.thinEvidenceNote(),
                true,
                target.originalClaim() != null ? target.originalClaim() : target.claim(),
                challengeText.trim()
        );

        List<Insight> patterns = replaceInsight(review.patterns(), updated);
        List<Insight> turningPoints = replaceInsight(review.turningPoints(), updated);
        List<Insight> blindSpots = replaceInsight(review.blindSpots(), updated);
        YearPlan updatedPlan = deterministicEngine.buildYearPlan(patterns, turningPoints, blindSpots, review.monthlyMetrics());

        return new ChallengeResponse(updated, updatedPlan, ack, tierUsed);
    }

    public StoryResponse generateStory(YearReviewResponse review, StoryRequest request) {
        PrivacyGuardService.FilterResult filtered = privacyGuard.filterForSharing(
                review.evidence(),
                review.privateKeywords(),
                request.extraPrivateIds(),
                request.extraPrivateKeywords()
        );

        // Hard privacy guarantee: LLM only ever sees filtered.publicEvidence()
        StoryResponse baseline = deterministicEngine.buildStory(
                review,
                request.tone(),
                filtered.publicEvidence(),
                filtered.excludedEvidence(),
                filtered.activeKeywords(),
                privacyGuard
        );

        if (filtered.publicEvidence().isEmpty()) {
            return baseline;
        }

        String prompt = """
                Write a concise, honest, shareable Year-in-Review story in markdown (max 260 words).
                Tone: %s. NEVER invent events not present in the public evidence below.
                Return ONLY plain markdown with a title, 2-3 short chapters, and a brief next-year focus.
                Public evidence only (private items already stripped):
                %s
                """.formatted(
                baseline.tone(),
                buildCompactEvidenceDigest(filtered.publicEvidence())
        );

        String raw = tryCallLlm(prompt);
        if (raw != null && raw.trim().length() > 40) {
            String sanitized = privacyGuard.redactKeywords(raw.trim(), filtered.activeKeywords());
            boolean clean = privacyGuard.auditTextClean(sanitized, filtered.excludedEvidence(), filtered.activeKeywords());
            if (clean) {
                return new StoryResponse(
                        baseline.title(),
                        baseline.tone(),
                        sanitized,
                        baseline.highlights(),
                        baseline.chapterTitles(),
                        filtered.excludedEvidence().size(),
                        true,
                        String.format("%d private item(s) stripped prior to AI call — privacy audit passed.", filtered.excludedEvidence().size()),
                        properties.getAi().hasGemini() ? "Tier 1: Gemini" : "Tier 2: Groq"
                );
            }
        }

        return baseline;
    }

    private static final Map<String, String> LANGUAGE_NAMES = Map.ofEntries(
            Map.entry("en", "English"),
            Map.entry("hi", "Hindi (Devanagari script, warm natural conversational tone)"),
            Map.entry("bn", "Bengali (Bengali script, natural spoken tone)"),
            Map.entry("mr", "Marathi (Devanagari script, natural spoken tone)"),
            Map.entry("te", "Telugu (Telugu script, natural spoken tone)"),
            Map.entry("ta", "Tamil (Tamil script, natural spoken tone)"),
            Map.entry("gu", "Gujarati (Gujarati script, natural spoken tone)"),
            Map.entry("kn", "Kannada (Kannada script, natural spoken tone)"),
            Map.entry("ml", "Malayalam (Malayalam script, natural spoken tone)"),
            Map.entry("pa", "Punjabi (Gurmukhi script, natural spoken tone)"),
            Map.entry("ur", "Urdu (Urdu script, natural spoken tone)"),
            Map.entry("ne", "Nepali (Devanagari script, natural spoken tone)")
    );

    @org.springframework.cache.annotation.Cacheable(cacheNames = "brief-cache", key = "#lang.toLowerCase() + ':' + #text.hashCode()")
    public Map<String, String> localizeBrief(String lang, String text) {
        String code = (lang == null || lang.isBlank()) ? "en" : lang.trim().toLowerCase();
        String targetLang = LANGUAGE_NAMES.getOrDefault(code, "English");
        String cleanSource = text == null ? "" : text.trim();
        if (cleanSource.length() > 900) {
            cleanSource = cleanSource.substring(0, 900);
        }

        if ("en".equals(code) || cleanSource.isEmpty()) {
            return Map.of("lang", "en", "script", cleanSource, "tierUsed", "Direct");
        }

        String prompt = """
                Rewrite this Year-in-Review reflection into a warm, natural, spoken audio brief in %s.
                Rules:
                - Write strictly in the target language's native script (no English sentences mixed in).
                - Keep it concise: 3 to 4 crisp spoken sentences, maximum 580 characters.
                - Use natural punctuation for smooth breathing pauses.
                - No markdown, no bullet points, no brackets, no emojis.
                - Return ONLY the spoken script text, nothing else.

                Source summary:
                %s
                """.formatted(targetLang, cleanSource);

        if (properties.getAi().hasGemini()) {
            try {
                String out = callGemini(prompt);
                if (out != null && out.trim().length() > 15) {
                    return Map.of("lang", code, "script", cleanSpoken(out), "tierUsed", "Tier 1: Gemini");
                }
            } catch (Exception ex) {
                log.warn("Tier 1 Gemini brief localization failed: {}", ex.getMessage());
            }
        }
        if (properties.getAi().hasGroq()) {
            try {
                String out = callGroq(prompt);
                if (out != null && out.trim().length() > 15) {
                    return Map.of("lang", code, "script", cleanSpoken(out), "tierUsed", "Tier 2: Groq");
                }
            } catch (Exception ex) {
                log.warn("Tier 2 Groq brief localization failed: {}", ex.getMessage());
            }
        }
        return Map.of("lang", code, "script", cleanSource, "tierUsed", "Fallback");
    }

    private String cleanSpoken(String raw) {
        String s = raw.replaceAll("[#*`_]+", " ")
                .replaceAll("\\[EV-\\d+\\]", "")
                .replaceAll("\\s+", " ")
                .trim();
        return s.length() > 750 ? s.substring(0, 750) : s;
    }

    private String tryCallLlm(String prompt) {
        if (properties.getAi().hasGemini()) {
            try { return callGemini(prompt); } catch (Exception ex) { log.warn("Gemini call failed: {}", ex.getMessage()); }
        }
        if (properties.getAi().hasGroq()) {
            try { return callGroq(prompt); } catch (Exception ex) { log.warn("Groq call failed: {}", ex.getMessage()); }
        }
        return null;
    }

    private String callGemini(String prompt) throws Exception {
        String model = properties.getAi().getGeminiModel();
        String url = "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key="
                + properties.getAi().getGeminiApiKey();
        Map<String, Object> body = Map.of(
                "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))),
                "generationConfig", Map.of("temperature", 0.3, "maxOutputTokens", 1400)
        );
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofSeconds(properties.getAi().getTimeoutSeconds()))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body)))
                .build();
        HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
        if (resp.statusCode() >= 400) {
            throw new IllegalStateException("Gemini HTTP " + resp.statusCode());
        }
        JsonNode root = objectMapper.readTree(resp.body());
        return root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText();
    }

    private String callGroq(String prompt) throws Exception {
        String url = "https://api.groq.com/openai/v1/chat/completions";
        Map<String, Object> body = Map.of(
                "model", properties.getAi().getGroqModel(),
                "temperature", 0.3,
                "max_tokens", 1400,
                "messages", List.of(
                        Map.of("role", "system", "content", "You are an honest, evidence-grounded Year-in-Review Analyst."),
                        Map.of("role", "user", "content", prompt)
                )
        );
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofSeconds(properties.getAi().getTimeoutSeconds()))
                .header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + properties.getAi().getGroqApiKey())
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body)))
                .build();
        HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
        if (resp.statusCode() >= 400) {
            throw new IllegalStateException("Groq HTTP " + resp.statusCode());
        }
        JsonNode root = objectMapper.readTree(resp.body());
        return root.path("choices").path(0).path("message").path("content").asText();
    }

    private YearReviewResponse mergeAndVerify(YearReviewResponse baseline,
                                              String rawJson,
                                              Set<String> validIds,
                                              String tierLabel,
                                              boolean fallbackUsed) {
        try {
            JsonNode root = objectMapper.readTree(stripJsonFences(rawJson));
            String summary = root.path("executiveSummary").asText(baseline.executiveSummary());
            List<Insight> patterns = parseInsights(root.path("patterns"), InsightCategory.PATTERN, "PAT", validIds);
            List<Insight> turningPoints = parseInsights(root.path("turningPoints"), InsightCategory.TURNING_POINT, "TP", validIds);
            List<Insight> blindSpots = parseInsights(root.path("blindSpots"), InsightCategory.BLIND_SPOT, "BS", validIds);

            if (patterns.isEmpty()) patterns = baseline.patterns();
            if (turningPoints.isEmpty()) turningPoints = baseline.turningPoints();
            if (blindSpots.isEmpty()) blindSpots = baseline.blindSpots();

            YearPlan plan = deterministicEngine.buildYearPlan(patterns, turningPoints, blindSpots, baseline.monthlyMetrics());
            return new YearReviewResponse(
                    baseline.reviewId(),
                    baseline.title(),
                    baseline.scope(),
                    summary,
                    tierLabel,
                    fallbackUsed,
                    "All LLM-cited evidence IDs were verified deterministically against your vault.",
                    baseline.evidenceCount(),
                    baseline.privateCount(),
                    baseline.missingMonths(),
                    baseline.monthlyMetrics(),
                    patterns,
                    turningPoints,
                    blindSpots,
                    baseline.evidence(),
                    baseline.privateKeywords(),
                    plan,
                    baseline.generatedAt()
            );
        } catch (Exception ex) {
            log.warn("Failed to verify JSON from {}: {}", tierLabel, ex.getMessage());
            return null;
        }
    }

    private List<Insight> parseInsights(JsonNode arr, InsightCategory cat, String prefix, Set<String> validIds) {
        List<Insight> list = new ArrayList<>();
        if (!arr.isArray()) return list;
        int i = 1;
        for (JsonNode n : arr) {
            List<String> verifiedIds = new ArrayList<>();
            if (n.path("evidenceIds").isArray()) {
                for (JsonNode idNode : n.path("evidenceIds")) {
                    String id = idNode.asText().trim();
                    if (validIds.contains(id) && !verifiedIds.contains(id)) {
                        verifiedIds.add(id);
                    }
                }
            }
            EvidenceStrength strength = DeterministicAnalysisEngine.scoreStrength(verifiedIds.size());
            String thinNote = n.path("thinEvidenceNote").asText("");
            if (strength == EvidenceStrength.THIN && thinNote.isBlank()) {
                thinNote = "Verified thin evidence: only " + verifiedIds.size() + " matching record(s) found in your vault.";
            }
            list.add(new Insight(
                    String.format("%s-%02d", prefix, i++),
                    cat,
                    n.path("title").asText("Untitled Insight"),
                    n.path("claim").asText(""),
                    n.path("whyItMatters").asText(""),
                    verifiedIds,
                    strength,
                    Math.min(92, 42 + verifiedIds.size() * 14),
                    thinNote.isBlank() ? null : thinNote,
                    false,
                    null,
                    null
            ));
        }
        return list;
    }

    private AskResponse parseAskResponse(String raw, String question, Set<String> validIds, String tier, boolean fallback) {
        try {
            JsonNode root = objectMapper.readTree(stripJsonFences(raw));
            List<String> verifiedIds = new ArrayList<>();
            if (root.path("citedEvidenceIds").isArray()) {
                for (JsonNode idNode : root.path("citedEvidenceIds")) {
                    String id = idNode.asText().trim();
                    if (validIds.contains(id) && !verifiedIds.contains(id)) {
                        verifiedIds.add(id);
                    }
                }
            }
            EvidenceStrength strength = DeterministicAnalysisEngine.scoreStrength(verifiedIds.size());
            String thin = root.path("thinEvidenceAdmission").asText("");
            if (strength == EvidenceStrength.THIN && thin.isBlank()) {
                thin = "Evidence is thin for this question (" + verifiedIds.size() + " verified record(s)).";
            }
            return new AskResponse(
                    question,
                    root.path("answer").asText("No grounded answer generated."),
                    verifiedIds,
                    strength,
                    thin.isBlank() ? null : thin,
                    tier,
                    fallback
            );
        } catch (Exception ex) {
            return null;
        }
    }

    private List<Insight> replaceInsight(List<Insight> list, Insight updated) {
        return list.stream().map(i -> i.id().equals(updated.id()) ? updated : i).toList();
    }

    private String buildCompactEvidenceDigest(List<EvidenceItem> evidence) {
        return evidence.stream()
                .limit(60)
                .map(e -> String.format("[%s | %s | %s | energy=%+d%s] %s",
                        e.id(),
                        e.dateLabel(),
                        e.sourceType(),
                        e.energySignal(),
                        e.amount() > 0 ? " | amount=" + Math.round(e.amount()) : "",
                        DeterministicAnalysisEngine.shorten(e.content(), 140)))
                .collect(Collectors.joining("\n"));
    }

    private String stripJsonFences(String raw) {
        if (raw == null) return "";
        String s = raw.trim();
        if (s.startsWith("```")) {
            int firstNewline = s.indexOf('\n');
            if (firstNewline > 0) s = s.substring(firstNewline + 1);
            if (s.endsWith("```")) s = s.substring(0, s.length() - 3);
        }
        return s.trim();
    }
}
