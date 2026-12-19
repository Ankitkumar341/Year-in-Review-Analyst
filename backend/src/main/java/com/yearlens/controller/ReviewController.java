package com.yearlens.controller;

import com.yearlens.config.AppProperties;
import com.yearlens.config.FirebaseAuthFilter;
import com.yearlens.model.ReviewModels.*;
import com.yearlens.service.EvidenceParserService;
import com.yearlens.service.GenAiOrchestratorService;
import com.yearlens.service.ReviewStoreService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/v1")
@Tag(name = "YearLens Analyst API", description = "Multi-format parsing, evidence-grounded 3-tier GenAI analysis, Q&A, challenge reshaping, and privacy-safe story export.")
public class ReviewController {

    private final EvidenceParserService parserService;
    private final GenAiOrchestratorService orchestratorService;
    private final ReviewStoreService storeService;
    private final AppProperties properties;
    private final FirebaseAuthFilter firebaseAuthFilter;

    public ReviewController(EvidenceParserService parserService,
                            GenAiOrchestratorService orchestratorService,
                            ReviewStoreService storeService,
                            AppProperties properties,
                            FirebaseAuthFilter firebaseAuthFilter) {
        this.parserService = parserService;
        this.orchestratorService = orchestratorService;
        this.storeService = storeService;
        this.properties = properties;
        this.firebaseAuthFilter = firebaseAuthFilter;
    }

    @GetMapping("/health")
    @Operation(summary = "Health check endpoint for monitoring and keep-alive")
    public Map<String, Object> health() {
        return Map.of(
                "status", "UP",
                "service", "yearlens-backend",
                "timestamp", Instant.now().toString()
        );
    }

    @GetMapping("/ai-status")
    @Operation(summary = "Check configured GenAI tiers and runtime capabilities")
    public TierStatus aiStatus() {
        return new TierStatus(
                properties.getAi().hasGemini(),
                properties.getAi().getGeminiModel(),
                properties.getAi().hasGroq(),
                properties.getAi().getGroqModel(),
                true,
                properties.getSupabase().isConfigured(),
                firebaseAuthFilter.isFirebaseInitialized(),
                properties.isAllowGuestMode()
        );
    }

    @GetMapping("/sample-data")
    @Operation(summary = "Load a clearly labeled realistic multi-format sample dataset for quick evaluation")
    public Map<String, Object> sampleData() {
        String sampleText = """
                2026-01-18 — Energized kickoff on the new design system. Deep focus mornings felt calm and clear; shipped v1 tokens ahead of schedule.

                2026-02-12 — Team retro: Sprint 4 went well, strong collaboration and clear priorities. Only 2 recurring status meetings all week.

                2026-03-09 — Back-to-back stakeholder meetings wrecked focus blocks. Felt drained and delayed the API migration by two weeks.

                2026-03-24 — Late-night overtime firefighting production incident. Exhausted and stressed about deadline creep across two launches.

                2026-04-11 — Still overwhelmed from March crunch. Rework piled up and missed a planned break; felt stretched thin and sleepless.

                2026-04-28 — Therapy session helped clarify boundaries around weekend Slack messages. (Sensitive personal reflection)

                2026-05-19 — Turning point: cancelled 4 standing meetings and protected Tue/Thu deep-work mornings. Shipped billing refactor cleanly.

                2026-06-14 — Took a real 6-day vacation break. Returned rested, creative, and excited about mentoring two junior engineers.

                2026-07-08 — Launched customer onboarding revamp — proud milestone, praise from product lead, smooth release with zero rollbacks.

                2026-09-22 — Scope creep crept back during Q3 enterprise push. Frustrated by blocked reviews and extra meeting load.

                2026-10-15 — Quietly exhausted after back-to-back release deadlines; considered changing team priorities before Q4.

                2026-11-11 — Built automated test harness; resolved long-standing CI delays and regained team momentum.
                """;

        String sampleCsv = """
                date,category,amount,note
                2026-01-25,Learning,120,Purchased architecture books and workshops
                2026-03-29,Takeout & Delivery,420,Heavy late-night stress takeout during outage week
                2026-04-22,Takeout & Delivery,385,Skipped cooking due to overtime crunch
                2026-06-18,Travel & Rest,890,Summer recharge trip — best money spent all year
                2026-10-20,Tools,260,Productivity & automation tooling upgrade
                2026-11-05,Health,180,Gym membership renewal and running shoes
                """;

        ParseResponse notes = parserService.parse(sampleText, "2026-journal-and-retros.md", SourceType.MIXED, 1);
        ParseResponse expenses = parserService.parse(sampleCsv, "2026-expenses.csv", SourceType.EXPENSE_CSV, notes.items().size() + 1);

        List<EvidenceItem> combined = new ArrayList<>();
        combined.addAll(notes.items());
        combined.addAll(expenses.items());

        return Map.of(
                "title", "2026 Personal & Work Reflection (Sample Dataset)",
                "scope", "Personal",
                "userGoals", "Protect deep focus, ship high-impact work, maintain consistent fitness and reading habits",
                "privateKeywords", List.of("therapy", "Slack", "salary"),
                "items", combined,
                "isSample", true
        );
    }

    @PostMapping("/parse")
    @Operation(summary = "Parse raw journal notes, calendar .ics, expense/activity CSV, or project logs into indexed evidence items")
    public ParseResponse parse(@Valid @RequestBody ParseRequest request,
                               @RequestParam(defaultValue = "1") int startIndex) {
        return parserService.parse(request.rawText(), request.sourceName(), request.sourceType(), startIndex);
    }

    @PostMapping("/analyze")
    @Operation(summary = "Run 3-tier GenAI year-in-review analysis with zero-hallucination evidence verification")
    public YearReviewResponse analyze(@Valid @RequestBody AnalyzeRequest request) {
        String reviewId = "rev_" + UUID.randomUUID().toString().substring(0, 8);
        YearReviewResponse response = orchestratorService.analyzeYear(reviewId, request);
        storeService.save(response);
        return response;
    }

    @GetMapping("/reviews/{reviewId}")
    @Operation(summary = "Retrieve a previously generated review by ID")
    public YearReviewResponse getReview(@PathVariable String reviewId) {
        return storeService.findById(reviewId)
                .orElseThrow(() -> new NoSuchElementException("Review not found: " + reviewId));
    }

    @PostMapping("/ask")
    @Operation(summary = "Ask anything about your year and receive evidence-cited answers with thin-evidence honesty")
    public AskResponse ask(@Valid @RequestBody AskRequest request) {
        YearReviewResponse review = storeService.findById(request.reviewId())
                .orElseThrow(() -> new NoSuchElementException("Review not found: " + request.reviewId()));
        return orchestratorService.askQuestion(review, request.question());
    }

    @PostMapping("/challenge")
    @Operation(summary = "Challenge or reshape any insight; updates the review and regenerates the year-ahead plan")
    public ChallengeResponse challenge(@Valid @RequestBody ChallengeRequest request) {
        YearReviewResponse review = storeService.findById(request.reviewId())
                .orElseThrow(() -> new NoSuchElementException("Review not found: " + request.reviewId()));

        Insight target = findInsight(review, request.insightId())
                .orElseThrow(() -> new NoSuchElementException("Insight not found: " + request.insightId()));

        ChallengeResponse challengeResp = orchestratorService.reshapeInsight(review, target, request.challengeText());
        Insight updated = challengeResp.updatedInsight();

        YearReviewResponse updatedReview = new YearReviewResponse(
                review.reviewId(),
                review.title(),
                review.scope(),
                review.executiveSummary(),
                review.tierUsed(),
                review.fallbackUsed(),
                review.verificationNote(),
                review.evidenceCount(),
                review.privateCount(),
                review.missingMonths(),
                review.monthlyMetrics(),
                review.patterns().stream().map(i -> i.id().equals(updated.id()) ? updated : i).toList(),
                review.turningPoints().stream().map(i -> i.id().equals(updated.id()) ? updated : i).toList(),
                review.blindSpots().stream().map(i -> i.id().equals(updated.id()) ? updated : i).toList(),
                review.evidence(),
                review.privateKeywords(),
                challengeResp.updatedPlan(),
                Instant.now()
        );
        storeService.save(updatedReview);
        return challengeResp;
    }

    @PostMapping("/story")
    @Operation(summary = "Generate a privacy-safe shareable year-in-review story with server-side redaction audit")
    public StoryResponse story(@Valid @RequestBody StoryRequest request) {
        YearReviewResponse review = storeService.findById(request.reviewId())
                .orElseThrow(() -> new NoSuchElementException("Review not found: " + request.reviewId()));
        return orchestratorService.generateStory(review, request);
    }

    private Optional<Insight> findInsight(YearReviewResponse review, String id) {
        List<Insight> all = new ArrayList<>();
        all.addAll(review.patterns());
        all.addAll(review.turningPoints());
        all.addAll(review.blindSpots());
        return all.stream().filter(i -> i.id().equals(id)).findFirst();
    }
}
