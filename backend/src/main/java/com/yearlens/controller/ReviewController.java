package com.yearlens.controller;

import com.yearlens.config.AppProperties;
import com.yearlens.config.FirebaseAuthFilter;
import com.yearlens.model.ReviewModels.*;
import com.yearlens.service.EvidenceParserService;
import com.yearlens.service.GenAiOrchestratorService;
import com.yearlens.service.ReviewStoreService;
import com.yearlens.service.TtsService;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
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
    private final TtsService ttsService;
    private final AppProperties properties;
    private final FirebaseAuthFilter firebaseAuthFilter;

    public ReviewController(EvidenceParserService parserService,
                            GenAiOrchestratorService orchestratorService,
                            ReviewStoreService storeService,
                            TtsService ttsService,
                            AppProperties properties,
                            FirebaseAuthFilter firebaseAuthFilter) {
        this.parserService = parserService;
        this.orchestratorService = orchestratorService;
        this.storeService = storeService;
        this.ttsService = ttsService;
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

    @PostMapping("/brief")
    @Operation(summary = "Rewrite the review brief into a natural native-script spoken audio script (12 languages)")
    public Map<String, String> localizeBrief(@RequestBody Map<String, String> body) {
        String lang = body.getOrDefault("lang", "en");
        String text = body.getOrDefault("text", "");
        return orchestratorService.localizeBrief(lang, text);
    }

    @GetMapping(value = "/tts", produces = "audio/mpeg")
    @Operation(summary = "Synthesize natural multilingual MP3 voice brief across 12 languages")
    public ResponseEntity<byte[]> tts(@RequestParam(defaultValue = "en") String lang,
                                      @RequestParam String text) {
        byte[] audio = ttsService.synthesize(lang, text);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("audio/mpeg"))
                .cacheControl(CacheControl.noCache())
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"yearlens-brief.mp3\"")
                .body(audio);
    }

    private Optional<Insight> findInsight(YearReviewResponse review, String id) {
        List<Insight> all = new ArrayList<>();
        all.addAll(review.patterns());
        all.addAll(review.turningPoints());
        all.addAll(review.blindSpots());
        return all.stream().filter(i -> i.id().equals(id)).findFirst();
    }
}
