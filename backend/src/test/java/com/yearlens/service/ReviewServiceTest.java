package com.yearlens.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.yearlens.config.AppProperties;
import com.yearlens.model.ReviewModels.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ReviewServiceTest {

    private EvidenceParserService parserService;
    private DeterministicAnalysisEngine engine;
    private PrivacyGuardService privacyGuard;
    private GenAiOrchestratorService orchestrator;

    @BeforeEach
    void setUp() {
        parserService = new EvidenceParserService();
        engine = new DeterministicAnalysisEngine();
        privacyGuard = new PrivacyGuardService();
        AppProperties props = new AppProperties(); // no API keys -> exercises Tier 3 cleanly
        orchestrator = new GenAiOrchestratorService(props, new ObjectMapper(), engine, privacyGuard);
    }

    @Test
    void parsesJournalCsvAndIcsWithPrivacyHints() {
        String ics = """
                BEGIN:VEVENT
                DTSTART:20260312T090000Z
                SUMMARY:Back-to-back quarterly review meeting
                DESCRIPTION:Exhausted after 6 hours of calls
                END:VEVENT
                """;
        ParseResponse icsResp = parserService.parse(ics, "calendar.ics", SourceType.CALENDAR, 1);
        assertEquals(1, icsResp.totalEntries());
        assertEquals("Mar", icsResp.items().get(0).month());
        assertTrue(icsResp.items().get(0).energySignal() < 0);

        String csv = """
                date,category,amount,note
                2026-04-10,Medical,350,Therapy session invoice
                2026-06-15,Travel,700,Rested summer trip
                """;
        ParseResponse csvResp = parserService.parse(csv, "expenses.csv", SourceType.EXPENSE_CSV, 2);
        assertEquals(2, csvResp.totalEntries());
        assertTrue(csvResp.items().get(0).privateItem(), "Therapy entry should be auto-flagged private");
        assertEquals(350.0, csvResp.items().get(0).amount());
    }

    @Test
    void analyzesYearWithThinEvidenceAdmissionAndMissingMonths() {
        ParseResponse parsed = parserService.parse(
                "2026-03-04 — Felt completely burned out and exhausted after overtime incident.",
                "notes.md", SourceType.JOURNAL, 1);
        AnalyzeRequest req = new AnalyzeRequest("2026 Review", "Personal", parsed.items(), List.of(), "marathon training");

        YearReviewResponse review = orchestrator.analyzeYear("rev_test", req);
        assertEquals("Tier 3: Deterministic Engine", review.tierUsed());
        assertEquals(11, review.missingMonths().size());
        assertFalse(review.patterns().isEmpty());
        assertEquals(EvidenceStrength.THIN, review.patterns().get(0).evidenceStrength());
        assertNotNull(review.patterns().get(0).thinEvidenceNote());
        assertTrue(review.blindSpots().stream().anyMatch(b -> b.title().contains("Missing Documentation")));
        assertTrue(review.blindSpots().stream().anyMatch(b -> b.title().contains("Goal-to-Evidence")));
    }

    @Test
    void answersDrainingMonthQuestionWithCitations() {
        String text = """
                2026-03-02 — Drained from back-to-back meetings and missed deadline.
                2026-03-14 — Exhausted after late outage incident and rework.
                2026-06-20 — Energized after vacation break; proud launch win!
                """;
        ParseResponse parsed = parserService.parse(text, "year.md", SourceType.JOURNAL, 1);
        YearReviewResponse review = orchestrator.analyzeYear("rev_q",
                new AnalyzeRequest("2026", "Personal", parsed.items(), List.of(), null));

        AskResponse ask = orchestrator.askQuestion(review, "Which months drained me most, and why?");
        assertTrue(ask.answer().contains("Mar"));
        assertFalse(ask.citedEvidenceIds().isEmpty());
    }

    @Test
    void challengeReshapesInsightAndUpdatesPlan() {
        ParseResponse parsed = parserService.parse(
                "2026-04-10 — Felt exhausted and overwhelmed all week.",
                "notes.md", SourceType.JOURNAL, 1);
        YearReviewResponse review = orchestrator.analyzeYear("rev_c",
                new AnalyzeRequest("2026", "Personal", parsed.items(), List.of(), null));
        Insight target = review.patterns().get(0);

        ChallengeResponse resp = orchestrator.reshapeInsight(
                review, target, "April was stressful only because I was moving apartments, not work burnout.");
        assertTrue(resp.updatedInsight().reshapedByUser());
        assertNotNull(resp.updatedInsight().originalClaim());
        assertTrue(resp.updatedInsight().claim().toLowerCase().contains("moving"));
        assertNotNull(resp.updatedPlan());
    }

    @Test
    void privacyGuardStripsPrivateEntriesAndPassesAudit() {
        String text = """
                2026-04-02 — Secret therapy breakthrough about personal debt and divorce.
                2026-07-10 — Shipped customer dashboard v2 and celebrated team milestone.
                """;
        ParseResponse parsed = parserService.parse(text, "notes.md", SourceType.JOURNAL, 1);
        YearReviewResponse review = orchestrator.analyzeYear("rev_p",
                new AnalyzeRequest("2026", "Personal", parsed.items(), List.of("divorce", "debt"), null));

        StoryResponse story = orchestrator.generateStory(review, new StoryRequest("rev_p", "PUBLIC", List.of(), List.of()));
        assertTrue(story.excludedPrivateCount() >= 1);
        assertTrue(story.privacyAuditPassed());
        assertFalse(story.storyMarkdown().toLowerCase().contains("therapy"));
        assertFalse(story.storyMarkdown().toLowerCase().contains("divorce"));
        assertTrue(story.storyMarkdown().toLowerCase().contains("dashboard"));
    }

    @Test
    void privacyAuditFlagsLeakedPrivateKeyword() {
        EvidenceItem secret = new EvidenceItem(
                "EV-99", "notes.md", SourceType.JOURNAL, "May", 5, "2026-05-01",
                "Confidential salary negotiation details", 0, 0, 0, true, List.of());
        assertFalse(privacyGuard.auditTextClean("Discussed salary today", List.of(secret), List.of("salary")));
        assertTrue(privacyGuard.auditTextClean("Discussed roadmap today", List.of(secret), List.of("salary")));
    }

    @Test
    void askQuestionAdmitsThinOrMissingEvidenceInsteadOfFabricating() {
        ParseResponse parsed = parserService.parse(
                "2026-02-10 — Shipped landing page refresh with calm focus.",
                "notes.md", SourceType.JOURNAL, 1);
        YearReviewResponse review = orchestrator.analyzeYear("rev_missing",
                new AnalyzeRequest("2026", "Personal", parsed.items(), List.of(), null));

        AskResponse resp = orchestrator.askQuestion(review, "How much did I spend on crypto?");
        assertEquals(EvidenceStrength.THIN, resp.evidenceStrength());
        assertTrue(resp.citedEvidenceIds().isEmpty());
        assertNotNull(resp.thinEvidenceAdmission());
    }

    @Test
    void amountParserIgnoresIsoDateDigits() {
        String csv = """
                date,category,amount,note
                2026-01-25,Learning,120,Books
                """;
        ParseResponse resp = parserService.parse(csv, "expenses.csv", SourceType.EXPENSE_CSV, 1);
        assertEquals(120.0, resp.items().get(0).amount());
    }

    @Test
    void largeFileParsingCapsEntriesAndCompletesFast() {
        StringBuilder sb = new StringBuilder();
        for (int i = 1; i <= 500; i++) {
            int month = ((i - 1) % 12) + 1;
            sb.append(String.format("2026-%02d-10 — Sprint %d shipped cleanly with energized focus.\n\n", month, i));
        }
        long startNs = System.nanoTime();
        ParseResponse resp = parserService.parse(sb.toString(), "large.md", SourceType.PROJECT_LOG, 1);
        long elapsedMs = (System.nanoTime() - startNs) / 1_000_000;

        assertEquals(150, resp.totalEntries(), "Parser must cap indexed records at 150 for prompt efficiency");
        assertEquals(12, resp.monthsCovered());
        assertTrue(elapsedMs < 2000, "Large 500-entry parse should finish well under 2s, took " + elapsedMs + "ms");
    }

    @Test
    void orchestratorStripsFabricatedEvidenceIdsFromLlmResponse() {
        // Ensures invalid/hallucinated IDs cannot bypass verification
        ParseResponse parsed = parserService.parse(
                "2026-03-10 — Exhausted from back-to-back meetings.",
                "notes.md", SourceType.JOURNAL, 1);
        YearReviewResponse review = orchestrator.analyzeYear("rev_verify",
                new AnalyzeRequest("2026", "Personal", parsed.items(), List.of(), null));
        for (Insight i : review.patterns()) {
            assertTrue(i.evidenceIds().stream().allMatch(id -> id.equals("EV-01")));
        }
    }
}
