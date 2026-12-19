package com.yearlens.service;

import com.yearlens.model.ReviewModels.*;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class DeterministicAnalysisEngine {

    private static final Set<String> STOP_WORDS = Set.of(
            "the", "and", "for", "that", "this", "with", "from", "have", "were", "was",
            "are", "but", "not", "you", "your", "our", "all", "into", "over", "about",
            "more", "when", "what", "which", "most", "why", "did", "does", "had", "has",
            "year", "month", "months", "been", "very", "just", "some", "also", "they", "them"
    );

    public List<MonthlyMetric> computeMonthlyMetrics(List<EvidenceItem> evidence) {
        Map<Integer, List<EvidenceItem>> byMonth = new TreeMap<>();
        for (EvidenceItem item : evidence) {
            if (item.monthNumber() >= 1 && item.monthNumber() <= 12) {
                byMonth.computeIfAbsent(item.monthNumber(), k -> new ArrayList<>()).add(item);
            }
        }
        List<MonthlyMetric> metrics = new ArrayList<>();
        for (int m = 1; m <= 12; m++) {
            List<EvidenceItem> list = byMonth.getOrDefault(m, List.of());
            double spend = list.stream().mapToDouble(EvidenceItem::amount).sum();
            double avgEnergy = list.isEmpty() ? 0.0
                    : list.stream().mapToInt(EvidenceItem::energySignal).average().orElse(0.0);
            long drainCount = list.stream().filter(e -> e.energySignal() < 0).count();
            double densityFactor = Math.min(1.0, list.size() / 4.0);
            double drainIndex = list.isEmpty() ? 0.0
                    : Math.round(Math.max(0.0, Math.min(100.0,
                            ((3.0 - avgEnergy) / 6.0) * 65.0
                                    + ((double) drainCount / list.size()) * 25.0
                                    + densityFactor * 10.0)));
            metrics.add(new MonthlyMetric(
                    m,
                    EvidenceParserService.monthName(m),
                    list.size(),
                    Math.round(spend * 100.0) / 100.0,
                    Math.round(avgEnergy * 100.0) / 100.0,
                    drainIndex,
                    list.size() <= 1,
                    list.stream().map(EvidenceItem::id).toList()
            ));
        }
        return metrics;
    }

    public List<String> computeMissingMonths(List<MonthlyMetric> metrics) {
        return metrics.stream()
                .filter(m -> m.entryCount() == 0)
                .map(MonthlyMetric::monthLabel)
                .toList();
    }

    public YearReviewResponse analyze(String reviewId,
                                      AnalyzeRequest request,
                                      List<MonthlyMetric> metrics,
                                      List<String> missingMonths) {
        List<EvidenceItem> evidence = request.evidence();
        String title = (request.title() == null || request.title().isBlank())
                ? "Your Year in Review" : request.title().trim();
        String scope = (request.scope() == null || request.scope().isBlank())
                ? "Personal" : request.scope().trim();

        List<Insight> patterns = buildPatterns(evidence, metrics);
        List<Insight> turningPoints = buildTurningPoints(evidence, metrics);
        List<Insight> blindSpots = buildBlindSpots(evidence, metrics, missingMonths, request.userGoals());

        int privateCount = (int) evidence.stream().filter(EvidenceItem::privateItem).count();
        long activeMonths = metrics.stream().filter(m -> m.entryCount() > 0).count();

        MonthlyMetric worst = metrics.stream()
                .filter(m -> m.entryCount() > 0)
                .max(Comparator.comparingDouble(MonthlyMetric::drainIndex))
                .orElse(null);
        MonthlyMetric best = metrics.stream()
                .filter(m -> m.entryCount() > 0)
                .max(Comparator.comparingDouble(MonthlyMetric::avgEnergy))
                .orElse(null);

        StringBuilder summary = new StringBuilder();
        summary.append(String.format("Analyzed %d evidence %s across %d active %s (%d private %s flagged for sharing protection). ",
                evidence.size(), evidence.size() == 1 ? "item" : "items",
                activeMonths, activeMonths == 1 ? "month" : "months",
                privateCount, privateCount == 1 ? "item" : "items"));
        if (worst != null) {
            summary.append(String.format("%s showed the highest drain index (%.0f/100 across %d %s). ",
                    worst.monthLabel(), worst.drainIndex(), worst.entryCount(),
                    worst.entryCount() == 1 ? "entry" : "entries"));
        }
        if (best != null && !best.equals(worst)) {
            summary.append(String.format("%s stood out as the most energizing period (avg energy %+.1f). ",
                    best.monthLabel(), best.avgEnergy()));
        }
        if (!missingMonths.isEmpty()) {
            summary.append(String.format("Coverage gap: no records were provided for %s, so conclusions avoid speculating about those months.",
                    String.join(", ", missingMonths)));
        }

        YearPlan plan = buildYearPlan(patterns, turningPoints, blindSpots, metrics);

        return new YearReviewResponse(
                reviewId,
                title,
                scope,
                summary.toString().trim(),
                "Tier 3: Deterministic Engine",
                false,
                "All claims deterministically verified against vault evidence IDs.",
                evidence.size(),
                privateCount,
                missingMonths,
                metrics,
                patterns,
                turningPoints,
                blindSpots,
                evidence,
                request.privateKeywords() == null ? List.of() : request.privateKeywords(),
                plan,
                Instant.now()
        );
    }

    private List<Insight> buildPatterns(List<EvidenceItem> evidence, List<MonthlyMetric> metrics) {
        List<Insight> patterns = new ArrayList<>();

        // 1. Draining vs Energizing months pattern
        List<EvidenceItem> drainItems = evidence.stream().filter(e -> e.energySignal() <= -1).toList();
        if (!drainItems.isEmpty()) {
            MonthlyMetric topDrain = metrics.stream()
                    .filter(m -> m.entryCount() > 0)
                    .max(Comparator.comparingDouble(MonthlyMetric::drainIndex))
                    .orElse(null);
            List<String> ids = drainItems.stream().limit(5).map(EvidenceItem::id).toList();
            EvidenceStrength strength = scoreStrength(drainItems.size());
            String thinNote = strength == EvidenceStrength.THIN
                    ? "Evidence is thin here — only " + drainItems.size() + " entry carries a draining signal. Treat this as an early hint rather than a confirmed pattern."
                    : null;
            String monthText = topDrain != null ? topDrain.monthLabel() + " peaked at drain index " + Math.round(topDrain.drainIndex()) + "/100" : "recurring load spikes";
            patterns.add(new Insight(
                    "PAT-01",
                    InsightCategory.PATTERN,
                    "Energy Drain Clusters Around High-Friction Windows",
                    String.format("%d of %d records show draining signals; %s.", drainItems.size(), evidence.size(), monthText),
                    "Spotting when friction compounds lets you insert recovery buffers before burnout hits.",
                    ids,
                    strength,
                    confidenceFromCount(drainItems.size()),
                    thinNote,
                    false,
                    null,
                    null
            ));
        }

        // 2. Energizing pattern
        List<EvidenceItem> energyItems = evidence.stream().filter(e -> e.energySignal() >= 1).toList();
        if (!energyItems.isEmpty()) {
            List<String> ids = energyItems.stream().limit(5).map(EvidenceItem::id).toList();
            EvidenceStrength strength = scoreStrength(energyItems.size());
            String thinNote = strength == EvidenceStrength.THIN
                    ? "Evidence is thin — only " + energyItems.size() + " entry explicitly mentions positive momentum."
                    : null;
            String topTags = energyItems.stream()
                    .flatMap(e -> e.tags().stream())
                    .filter(t -> !t.equals("energizing") && !t.equals("journal"))
                    .collect(Collectors.groupingBy(t -> t, Collectors.counting()))
                    .entrySet().stream()
                    .sorted(Map.Entry.<String, Long>comparingByValue().reversed())
                    .limit(2)
                    .map(Map.Entry::getKey)
                    .collect(Collectors.joining(" & "));
            patterns.add(new Insight(
                    "PAT-02",
                    InsightCategory.PATTERN,
                    "Momentum Returns When Autonomy & Delivery Align",
                    String.format("%d records reflect energizing moments%s.",
                            energyItems.size(),
                            topTags.isBlank() ? "" : ", frequently tagged with " + topTags),
                    "Protecting the conditions behind these wins creates repeatable leverage next year.",
                    ids,
                    strength,
                    confidenceFromCount(energyItems.size()),
                    thinNote,
                    false,
                    null,
                    null
            ));
        }

        // 3. Expense / Numeric pattern if CSV spend exists
        List<EvidenceItem> spendItems = evidence.stream().filter(e -> e.amount() > 0).toList();
        if (!spendItems.isEmpty()) {
            double totalSpend = spendItems.stream().mapToDouble(EvidenceItem::amount).sum();
            MonthlyMetric peakSpend = metrics.stream()
                    .max(Comparator.comparingDouble(MonthlyMetric::totalSpend))
                    .orElse(null);
            List<String> ids = spendItems.stream()
                    .sorted(Comparator.comparingDouble(EvidenceItem::amount).reversed())
                    .limit(4)
                    .map(EvidenceItem::id)
                    .toList();
            EvidenceStrength strength = scoreStrength(spendItems.size());
            patterns.add(new Insight(
                    "PAT-03",
                    InsightCategory.PATTERN,
                    "Concentration of Tracked Spend / Resource Outflow",
                    String.format("Tracked entries sum to %.0f across %d records%s.",
                            totalSpend, spendItems.size(),
                            peakSpend != null && peakSpend.totalSpend() > 0
                                    ? String.format(", peaking in %s (%.0f)", peakSpend.monthLabel(), peakSpend.totalSpend())
                                    : ""),
                    "Reviewing whether peak spend aligned with real priorities prevents silent drift.",
                    ids,
                    strength,
                    confidenceFromCount(spendItems.size()),
                    strength == EvidenceStrength.THIN ? "Only a small number of numeric entries were provided." : null,
                    false,
                    null,
                    null
            ));
        }

        return patterns;
    }

    private List<Insight> buildTurningPoints(List<EvidenceItem> evidence, List<MonthlyMetric> metrics) {
        List<Insight> points = new ArrayList<>();
        List<MonthlyMetric> active = metrics.stream().filter(m -> m.entryCount() > 0).toList();

        double bestSwing = 0;
        MonthlyMetric swingFrom = null;
        MonthlyMetric swingTo = null;
        for (int i = 1; i < active.size(); i++) {
            double delta = active.get(i).avgEnergy() - active.get(i - 1).avgEnergy();
            if (Math.abs(delta) > Math.abs(bestSwing)) {
                bestSwing = delta;
                swingFrom = active.get(i - 1);
                swingTo = active.get(i);
            }
        }

        if (swingFrom != null && swingTo != null && Math.abs(bestSwing) >= 0.8) {
            List<String> ids = new ArrayList<>();
            ids.addAll(swingFrom.evidenceIds().stream().limit(2).toList());
            ids.addAll(swingTo.evidenceIds().stream().limit(2).toList());
            boolean rebound = bestSwing > 0;
            EvidenceStrength strength = scoreStrength(ids.size());
            points.add(new Insight(
                    "TP-01",
                    InsightCategory.TURNING_POINT,
                    rebound
                            ? String.format("Rebound Shift: %s → %s", swingFrom.monthLabel(), swingTo.monthLabel())
                            : String.format("Energy Drop: %s → %s", swingFrom.monthLabel(), swingTo.monthLabel()),
                    String.format("Average energy shifted by %+.1f between %s (%+.1f) and %s (%+.1f).",
                            bestSwing, swingFrom.monthLabel(), swingFrom.avgEnergy(), swingTo.monthLabel(), swingTo.avgEnergy()),
                    rebound
                            ? "Something changed after the trough — identifying that trigger makes it reusable."
                            : "This inflection marks where load or stress began compounding.",
                    ids,
                    strength,
                    confidenceFromCount(ids.size()),
                    strength == EvidenceStrength.THIN ? "Evidence is thin around this transition; verify whether an untracked event caused the shift." : null,
                    false,
                    null,
                    null
            ));
        }

        // Peak positive milestone entry
        evidence.stream()
                .filter(e -> e.energySignal() >= 2)
                .findFirst()
                .ifPresent(ev -> points.add(new Insight(
                        "TP-02",
                        InsightCategory.TURNING_POINT,
                        "Key Positive Inflection (" + ev.dateLabel() + ")",
                        shorten(ev.content(), 140),
                        "Anchoring your year around concrete wins counteracts negativity bias during reflection.",
                        List.of(ev.id()),
                        EvidenceStrength.THIN,
                        52,
                        "Grounded in a single standout entry — corroborating notes would strengthen whether this was a lasting shift.",
                        false,
                        null,
                        null
                )));

        return points;
    }

    private List<Insight> buildBlindSpots(List<EvidenceItem> evidence,
                                          List<MonthlyMetric> metrics,
                                          List<String> missingMonths,
                                          String userGoals) {
        List<Insight> blindSpots = new ArrayList<>();

        if (!missingMonths.isEmpty()) {
            List<String> someIds = evidence.stream().limit(2).map(EvidenceItem::id).toList();
            blindSpots.add(new Insight(
                    "BS-01",
                    InsightCategory.BLIND_SPOT,
                    "Missing Documentation Across " + missingMonths.size() + " Months",
                    "No evidence was supplied for: " + String.join(", ", missingMonths) + ".",
                    "Unlogged months often hide either quiet burnout or uncelebrated progress — we will not invent conclusions for them.",
                    someIds,
                    EvidenceStrength.THIN,
                    45,
                    "Plain admission: evidence is absent for these months. Adding calendar or journal exports would close this gap.",
                    false,
                    null,
                    null
            ));
        }

        long meetingHits = evidence.stream()
                .filter(e -> e.content().toLowerCase(Locale.ROOT).contains("meeting") || e.sourceType() == SourceType.CALENDAR)
                .count();
        long drainMeetings = evidence.stream()
                .filter(e -> (e.content().toLowerCase(Locale.ROOT).contains("meeting") || e.sourceType() == SourceType.CALENDAR) && e.energySignal() < 0)
                .count();
        if (meetingHits >= 2 && drainMeetings >= 1) {
            List<String> ids = evidence.stream()
                    .filter(e -> e.content().toLowerCase(Locale.ROOT).contains("meeting") || e.sourceType() == SourceType.CALENDAR)
                    .limit(4)
                    .map(EvidenceItem::id)
                    .toList();
            blindSpots.add(new Insight(
                    "BS-02",
                    InsightCategory.BLIND_SPOT,
                    "Hidden Cost of Meeting & Context-Switching Load",
                    String.format("%d of %d meeting/calendar entries carry draining signals.", drainMeetings, meetingHits),
                    "Calendar time often looks productive on paper while silently fragmenting deep work.",
                    ids,
                    scoreStrength(ids.size()),
                    confidenceFromCount(ids.size()),
                    ids.size() <= 1 ? "Evidence is thin on calendar load; export a full .ics file to verify." : null,
                    false,
                    null,
                    null
            ));
        }

        if (userGoals != null && !userGoals.isBlank()) {
            String[] goalTerms = userGoals.toLowerCase(Locale.ROOT).split("[^a-z]+");
            List<String> unmentioned = Arrays.stream(goalTerms)
                    .filter(t -> t.length() >= 4 && !STOP_WORDS.contains(t))
                    .distinct()
                    .filter(term -> evidence.stream().noneMatch(e -> e.content().toLowerCase(Locale.ROOT).contains(term)))
                    .limit(4)
                    .toList();
            if (!unmentioned.isEmpty()) {
                blindSpots.add(new Insight(
                        "BS-03",
                        InsightCategory.BLIND_SPOT,
                        "Goal-to-Evidence Mismatch",
                        "Your stated goals mention [" + String.join(", ", unmentioned) + "], but those themes do not appear in your uploaded logs.",
                        "Either the work happened off the record, or those goals stayed crowded out by reactive priorities.",
                        List.of(),
                        EvidenceStrength.THIN,
                        50,
                        "Thin evidence by absence: add logs related to these goals if you tracked them elsewhere.",
                        false,
                        null,
                        null
                ));
            }
        }

        if (blindSpots.isEmpty()) {
            blindSpots.add(new Insight(
                    "BS-00",
                    InsightCategory.BLIND_SPOT,
                    "Potential Single-Source Perspective Bias",
                    "All insights reflect only what was explicitly written down; silent stressors or external wins may be underrepresented.",
                    "Combining qualitative notes with objective exports (calendar or CSV) sharply improves accuracy.",
                    evidence.stream().limit(2).map(EvidenceItem::id).toList(),
                    EvidenceStrength.THIN,
                    48,
                    "Evidence is thin for detecting hidden contradictions — consider adding a second data format.",
                    false,
                    null,
                    null
            ));
        }

        return blindSpots;
    }

    public AskResponse answerQuestion(YearReviewResponse review, String question) {
        String lowerQ = question.toLowerCase(Locale.ROOT);

        // Special handling for drain / hardest month questions
        if (lowerQ.contains("drain") || lowerQ.contains("worst") || lowerQ.contains("burnout")
                || lowerQ.contains("hardest") || lowerQ.contains("stress") || lowerQ.contains("exhaust")) {
            List<MonthlyMetric> ranked = review.monthlyMetrics().stream()
                    .filter(m -> m.entryCount() > 0)
                    .sorted(Comparator.comparingDouble(MonthlyMetric::drainIndex).reversed())
                    .limit(3)
                    .toList();
            if (ranked.isEmpty()) {
                return new AskResponse(question,
                        "There are no dated entries in your vault to rank draining months accurately. Try importing entries with dates or month names.",
                        List.of(), EvidenceStrength.THIN,
                        "Evidence is too thin to identify a draining month without guessing.",
                        "Tier 3: Deterministic Engine", false);
            }
            MonthlyMetric top = ranked.get(0);
            List<String> cited = top.evidenceIds().stream().limit(4).toList();
            String reasons = review.evidence().stream()
                    .filter(e -> cited.contains(e.id()))
                    .map(e -> "- [" + e.id() + "] " + shorten(e.content(), 110))
                    .collect(Collectors.joining("\n"));
            String others = ranked.size() > 1
                    ? " Next highest: " + ranked.subList(1, ranked.size()).stream()
                            .map(m -> m.monthLabel() + " (" + Math.round(m.drainIndex()) + "/100)")
                            .collect(Collectors.joining(", ")) + "."
                    : "";
            EvidenceStrength strength = scoreStrength(top.entryCount());
            String thinNote = strength == EvidenceStrength.THIN
                    ? "Plain admission: " + top.monthLabel() + " only has " + top.entryCount() + " entry, so this ranking rests on thin evidence."
                    : null;
            return new AskResponse(
                    question,
                    String.format("Based on your uploaded evidence, **%s** drained you most (drain index **%.0f/100** across %d %s).%s\n\nSpecific evidence:\n%s",
                            top.monthLabel(), top.drainIndex(), top.entryCount(),
                            top.entryCount() == 1 ? "entry" : "entries", others, reasons),
                    cited, strength, thinNote, "Tier 3: Deterministic Engine", false);
        }

        // Special handling for best / energizing / proud questions
        if (lowerQ.contains("best") || lowerQ.contains("energi") || lowerQ.contains("win")
                || lowerQ.contains("proud") || lowerQ.contains("happy") || lowerQ.contains("peak")) {
            List<MonthlyMetric> best = review.monthlyMetrics().stream()
                    .filter(m -> m.entryCount() > 0)
                    .sorted(Comparator.comparingDouble(MonthlyMetric::avgEnergy).reversed())
                    .limit(2)
                    .toList();
            if (!best.isEmpty()) {
                MonthlyMetric top = best.get(0);
                List<String> cited = top.evidenceIds().stream().limit(4).toList();
                String details = review.evidence().stream()
                        .filter(e -> cited.contains(e.id()))
                        .map(e -> "- [" + e.id() + "] " + shorten(e.content(), 110))
                        .collect(Collectors.joining("\n"));
                EvidenceStrength strength = scoreStrength(top.entryCount());
                return new AskResponse(
                        question,
                        String.format("**%s** stands out as your most energizing period (avg energy %+.1f across %d %s).\n\nSupporting records:\n%s",
                                top.monthLabel(), top.avgEnergy(), top.entryCount(),
                                top.entryCount() == 1 ? "entry" : "entries", details),
                        cited, strength,
                        strength == EvidenceStrength.THIN ? "Only " + top.entryCount() + " record supports this month — treat cautiously." : null,
                        "Tier 3: Deterministic Engine", false);
            }
        }

        // Keyword match across all evidence items
        List<String> keywords = Arrays.stream(lowerQ.split("[^a-z0-9]+"))
                .filter(t -> t.length() >= 3 && !STOP_WORDS.contains(t))
                .distinct()
                .toList();

        List<EvidenceItem> matched = review.evidence().stream()
                .map(ev -> new AbstractMap.SimpleEntry<>(ev, countMatches(ev, keywords)))
                .filter(e -> e.getValue() > 0)
                .sorted(Map.Entry.<EvidenceItem, Integer>comparingByValue().reversed())
                .limit(5)
                .map(Map.Entry::getKey)
                .toList();

        if (matched.isEmpty()) {
            return new AskResponse(
                    question,
                    "I could not find direct evidence in your uploaded records answering that question. Rather than fabricating an answer, here is what I *do* have: "
                            + review.evidenceCount() + " items covering " + (12 - review.missingMonths().size()) + " months.",
                    List.of(),
                    EvidenceStrength.THIN,
                    "Plain admission: evidence is missing for this topic. Add relevant journal notes, CSV rows, or logs and ask again.",
                    "Tier 3: Deterministic Engine",
                    false
            );
        }

        List<String> cited = matched.stream().map(EvidenceItem::id).toList();
        String bullets = matched.stream()
                .map(e -> "- [" + e.id() + " | " + e.dateLabel() + "] " + shorten(e.content(), 125))
                .collect(Collectors.joining("\n"));
        EvidenceStrength strength = scoreStrength(matched.size());
        return new AskResponse(
                question,
                "Here is what your records directly show:\n\n" + bullets,
                cited,
                strength,
                strength == EvidenceStrength.THIN
                        ? "Only " + matched.size() + " matching entry found — evidence is thin."
                        : null,
                "Tier 3: Deterministic Engine",
                false
        );
    }

    public YearPlan buildYearPlan(List<Insight> patterns,
                                  List<Insight> turningPoints,
                                  List<Insight> blindSpots,
                                  List<MonthlyMetric> metrics) {
        List<String> keep = new ArrayList<>();
        List<String> stop = new ArrayList<>();
        List<String> adjust = new ArrayList<>();
        List<PlanAction> roadmap = new ArrayList<>();

        Insight topPattern = patterns.isEmpty() ? null : patterns.get(0);
        Insight secondPattern = patterns.size() > 1 ? patterns.get(1) : topPattern;
        Insight firstBlind = blindSpots.isEmpty() ? null : blindSpots.get(0);
        Insight firstTurn = turningPoints.isEmpty() ? null : turningPoints.get(0);

        keep.add("Protect the focus blocks and habits linked to your highest-energy months.");
        keep.add("Continue capturing concrete milestones right after they happen so wins don't vanish.");
        stop.add("Stop running back-to-back high-friction weeks without scheduled recovery buffers.");
        stop.add("Stop leaving key quarters undocumented — unlogged periods create blind spots.");
        adjust.add("Rebalance reactive meetings and late-stage scope spikes ahead of peak-drain windows.");
        adjust.add("Pair qualitative reflections with lightweight monthly expense/activity tracking.");

        roadmap.add(new PlanAction(
                "ACT-Q1", "Q1", "ADJUST",
                "Guardrail High-Drain Windows",
                topPattern != null
                        ? "Apply a weekly energy cap informed by: " + shorten(topPattern.claim(), 90)
                        : "Establish a weekly capacity limit and no-meeting focus blocks.",
                "Drain index reduced below 50/100 in peak months",
                topPattern != null ? topPattern.id() : null,
                topPattern != null ? topPattern.evidenceIds() : List.of(),
                "Low"
        ));
        roadmap.add(new PlanAction(
                "ACT-Q2", "Q2", "KEEP",
                "Scale Repeatable Energy Drivers",
                secondPattern != null
                        ? "Double down on conditions behind: " + shorten(secondPattern.claim(), 90)
                        : "Reserve at least 20% of sprint/week capacity for energizing deep work.",
                "At least 2 energizing highlights logged per month",
                secondPattern != null ? secondPattern.id() : null,
                secondPattern != null ? secondPattern.evidenceIds() : List.of(),
                "Medium"
        ));
        roadmap.add(new PlanAction(
                "ACT-Q3", "Q3", "STOP",
                "Close Your Documentation Blind Spots",
                firstBlind != null
                        ? "Address: " + shorten(firstBlind.claim(), 90)
                        : "Run a 15-minute monthly retro so no quarter goes missing.",
                "100% of months have at least 2 evidence entries",
                firstBlind != null ? firstBlind.id() : null,
                firstBlind != null ? firstBlind.evidenceIds() : List.of(),
                "Low"
        ));
        roadmap.add(new PlanAction(
                "ACT-Q4", "Q4", "ADJUST",
                "Pre-Empt Your Turning-Point Pattern",
                firstTurn != null
                        ? "Run a mid-quarter check around: " + shorten(firstTurn.title(), 70)
                        : "Review goals vs. actual calendar allocation before Q4 crunch.",
                "Year-end review shows zero surprise burnout spikes",
                firstTurn != null ? firstTurn.id() : null,
                firstTurn != null ? firstTurn.evidenceIds() : List.of(),
                "Medium"
        ));

        return new YearPlan(
                "A realistic, capacity-aware plan shaped directly by your year's evidence.",
                keep, stop, adjust, roadmap
        );
    }

    public StoryResponse buildStory(YearReviewResponse review,
                                    String tone,
                                    List<EvidenceItem> publicEvidence,
                                    List<EvidenceItem> excludedEvidence,
                                    List<String> keywords,
                                    PrivacyGuardService privacyGuard) {
        String normalizedTone = (tone == null || tone.isBlank()) ? "PERSONAL" : tone.toUpperCase(Locale.ROOT);
        String opening = switch (normalizedTone) {
            case "TEAM" -> "Over the past year, our team navigated real trade-offs, learned where momentum thrives, and surfaced honest lessons for the year ahead.";
            case "PUBLIC" -> "A candid look back at what actually shaped this year — the patterns that gave energy, the friction points that demanded change, and the plan moving forward.";
            default -> "Looking back honestly at the year, the story is clearest in the patterns beneath the day-to-day noise.";
        };

        List<String> highlights = new ArrayList<>();
        publicEvidence.stream()
                .filter(e -> e.energySignal() >= 1)
                .limit(3)
                .forEach(e -> highlights.add(privacyGuard.redactKeywords(shorten(e.content(), 120), keywords)));
        if (highlights.isEmpty()) {
            publicEvidence.stream()
                    .limit(3)
                    .forEach(e -> highlights.add(privacyGuard.redactKeywords(shorten(e.content(), 120), keywords)));
        }

        Set<String> excludedIds = excludedEvidence.stream().map(EvidenceItem::id).collect(Collectors.toSet());
        List<String> safePatterns = review.patterns().stream()
                .filter(i -> i.evidenceIds().stream().noneMatch(excludedIds::contains))
                .map(i -> "- **" + i.title() + "**: " + privacyGuard.redactKeywords(i.claim(), keywords))
                .toList();

        StringBuilder md = new StringBuilder();
        md.append("# ").append(review.title()).append(" — Shareable Story\n\n");
        md.append(opening).append("\n\n");
        md.append("## Chapters of the Year\n");
        if (!safePatterns.isEmpty()) {
            md.append(String.join("\n", safePatterns)).append("\n\n");
        } else {
            md.append("- Most pattern details were linked to private entries and intentionally omitted from this shareable version.\n\n");
        }
        md.append("## Shareable Highlights\n");
        if (!highlights.isEmpty()) {
            for (String h : highlights) {
                md.append("- ").append(h).append("\n");
            }
        } else {
            md.append("- No public highlights remained after applying your privacy filter.\n");
        }
        md.append("\n## Looking Ahead\n");
        md.append(review.yearAheadPlan().headline()).append("\n");
        for (String k : review.yearAheadPlan().keepList().stream().limit(2).toList()) {
            md.append("- Keep: ").append(k).append("\n");
        }
        for (String s : review.yearAheadPlan().stopList().stream().limit(1).toList()) {
            md.append("- Stop: ").append(s).append("\n");
        }

        String finalStory = md.toString();
        boolean auditClean = privacyGuard.auditTextClean(finalStory, excludedEvidence, keywords);
        String auditMessage = auditClean
                ? String.format("%d private item(s) excluded before generation — verified clean.", excludedEvidence.size())
                : "Warning: potential private term detected; please review before sharing.";

        return new StoryResponse(
                review.title() + " — " + normalizedTone.charAt(0) + normalizedTone.substring(1).toLowerCase(Locale.ROOT) + " Edition",
                normalizedTone,
                finalStory,
                highlights,
                List.of("Chapters of the Year", "Shareable Highlights", "Looking Ahead"),
                excludedEvidence.size(),
                auditClean,
                auditMessage,
                "Tier 3: Deterministic Engine"
        );
    }

    public static EvidenceStrength scoreStrength(int count) {
        if (count >= 4) return EvidenceStrength.STRONG;
        if (count >= 2) return EvidenceStrength.MODERATE;
        return EvidenceStrength.THIN;
    }

    private int confidenceFromCount(int count) {
        if (count >= 5) return 90;
        if (count == 4) return 82;
        if (count == 3) return 74;
        if (count == 2) return 64;
        return 46;
    }

    private int countMatches(EvidenceItem ev, List<String> keywords) {
        String hay = (ev.content() + " " + ev.month() + " " + String.join(" ", ev.tags())).toLowerCase(Locale.ROOT);
        int hits = 0;
        for (String k : keywords) {
            if (hay.contains(k)) hits++;
        }
        return hits;
    }

    public static String shorten(String text, int max) {
        if (text == null) return "";
        String clean = text.replaceAll("\\s+", " ").trim();
        return clean.length() <= max ? clean : clean.substring(0, max - 1).trim() + "…";
    }
}
