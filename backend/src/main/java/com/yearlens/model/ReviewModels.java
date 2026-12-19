package com.yearlens.model;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;

public final class ReviewModels {

    private ReviewModels() {}

    public enum SourceType {
        JOURNAL, CALENDAR, EXPENSE_CSV, ACTIVITY_CSV, PROJECT_LOG, RETROSPECTIVE, MIXED
    }

    public enum EvidenceStrength {
        STRONG, MODERATE, THIN
    }

    public enum InsightCategory {
        PATTERN, TURNING_POINT, BLIND_SPOT
    }

    public record EvidenceItem(
            String id,
            String sourceName,
            SourceType sourceType,
            String month,        // e.g. "2026-03" or "Mar" or "Unknown"
            int monthNumber,     // 1..12 or 0 if unknown
            String dateLabel,
            String content,
            double amount,       // parsed numeric value if expense/activity
            int sentimentScore,  // -3..+3 deterministic signal
            int energySignal,    // -3 (draining) .. +3 (energizing)
            boolean privateItem,
            List<String> tags
    ) {}

    public record ParseRequest(
            @NotBlank(message = "Raw content is required")
            @Size(max = 200000, message = "Content exceeds 200,000 characters")
            String rawText,
            String sourceName,
            SourceType sourceType
    ) {}

    public record ParseResponse(
            List<EvidenceItem> items,
            int totalEntries,
            int monthsCovered,
            List<String> detectedMissingMonths
    ) {}

    public record AnalyzeRequest(
            String title,
            String scope, // "Personal" or "Team"
            @NotEmpty(message = "Provide at least one evidence item or raw text")
            List<EvidenceItem> evidence,
            List<String> privateKeywords,
            String userGoals
    ) {}

    public record Insight(
            String id,
            InsightCategory category,
            String title,
            String claim,
            String whyItMatters,
            List<String> evidenceIds,
            EvidenceStrength evidenceStrength,
            int confidenceScore, // 0..100
            String thinEvidenceNote,
            boolean reshapedByUser,
            String originalClaim,
            String userChallengeNote
    ) {}

    public record MonthlyMetric(
            int monthNumber,
            String monthLabel,
            int entryCount,
            double totalSpend,
            double avgEnergy,      // -3..+3
            double drainIndex,     // 0..100 (higher = more draining)
            boolean sparseData,
            List<String> evidenceIds
    ) {}

    public record YearReviewResponse(
            String reviewId,
            String title,
            String scope,
            String executiveSummary,
            String tierUsed,          // "Tier 1: Gemini", "Tier 2: Groq", "Tier 3: Deterministic Engine"
            boolean fallbackUsed,
            String verificationNote,
            int evidenceCount,
            int privateCount,
            List<String> missingMonths,
            List<MonthlyMetric> monthlyMetrics,
            List<Insight> patterns,
            List<Insight> turningPoints,
            List<Insight> blindSpots,
            List<EvidenceItem> evidence,
            List<String> privateKeywords,
            YearPlan yearAheadPlan,
            Instant generatedAt
    ) {}

    public record AskRequest(
            @NotBlank(message = "reviewId is required")
            String reviewId,
            @NotBlank(message = "Question is required")
            @Size(max = 1000, message = "Question is too long")
            String question
    ) {}

    public record AskResponse(
            String question,
            String answer,
            List<String> citedEvidenceIds,
            EvidenceStrength evidenceStrength,
            String thinEvidenceAdmission,
            String tierUsed,
            boolean fallbackUsed
    ) {}

    public record ChallengeRequest(
            @NotBlank(message = "reviewId is required")
            String reviewId,
            @NotBlank(message = "insightId is required")
            String insightId,
            @NotBlank(message = "Challenge feedback is required")
            @Size(max = 1500, message = "Feedback is too long")
            String challengeText
    ) {}

    public record ChallengeResponse(
            Insight updatedInsight,
            YearPlan updatedPlan,
            String acknowledgment,
            String tierUsed
    ) {}

    public record PlanAction(
            String id,
            String horizon,     // "Q1", "Q2", "Q3", "Q4"
            String actionType,  // "KEEP", "STOP", "ADJUST"
            String title,
            String description,
            String successMetric,
            String groundedInInsightId,
            List<String> evidenceIds,
            String effortLevel  // "Low", "Medium", "High"
    ) {}

    public record YearPlan(
            String headline,
            List<String> keepList,
            List<String> stopList,
            List<String> adjustList,
            List<PlanAction> quarterlyRoadmap
    ) {}

    public record StoryRequest(
            @NotBlank(message = "reviewId is required")
            String reviewId,
            String tone, // "PERSONAL", "TEAM", "PUBLIC"
            List<String> extraPrivateIds,
            List<String> extraPrivateKeywords
    ) {}

    public record StoryResponse(
            String title,
            String tone,
            String storyMarkdown,
            List<String> highlights,
            List<String> chapterTitles,
            int excludedPrivateCount,
            boolean privacyAuditPassed,
            String privacyAuditMessage,
            String tierUsed
    ) {}

    public record TierStatus(
            boolean geminiConfigured,
            String geminiModel,
            boolean groqConfigured,
            String groqModel,
            boolean deterministicReady,
            boolean supabaseConfigured,
            boolean firebaseConfigured,
            boolean guestModeAllowed
    ) {}

    public record ApiError(
            int status,
            String error,
            String message,
            String path,
            Instant timestamp
    ) {}
}
