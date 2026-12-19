package com.yearlens.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.yearlens.config.AppProperties;
import com.yearlens.model.ReviewModels.YearReviewResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
public class ReviewStoreService {

    private static final Logger log = LoggerFactory.getLogger(ReviewStoreService.class);

    private final AppProperties properties;
    private final ObjectMapper objectMapper;
    private final Cache<String, YearReviewResponse> memoryCache;
    private final HttpClient httpClient;

    public ReviewStoreService(AppProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
        this.memoryCache = Caffeine.newBuilder()
                .expireAfterAccess(Duration.ofHours(6))
                .maximumSize(500)
                .build();
        initSupabaseIfConfigured();
    }

    private void initSupabaseIfConfigured() {
        if (properties.getSupabase().isRestConfigured()) {
            log.info("Supabase REST API persistence enabled for {}.", properties.getSupabase().getUrl());
            return;
        }
        if (!properties.getSupabase().isJdbcConfigured()) {
            log.info("Supabase not configured; using fast in-memory review store.");
            return;
        }
        try (Connection conn = openConnection(); Statement stmt = conn.createStatement()) {
            stmt.execute("""
                    CREATE TABLE IF NOT EXISTS public.year_reviews (
                        review_id TEXT PRIMARY KEY,
                        owner_uid TEXT,
                        payload JSONB NOT NULL,
                        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    )
                    """);
            stmt.execute("ALTER TABLE public.year_reviews ENABLE ROW LEVEL SECURITY");
            log.info("Supabase PostgreSQL year_reviews table verified.");
        } catch (Exception ex) {
            log.warn("Supabase JDBC connection skipped: {}", ex.getMessage());
        }
    }

    public void save(YearReviewResponse review) {
        memoryCache.put(review.reviewId(), review);

        if (properties.getSupabase().isRestConfigured()) {
            saveViaRest(review);
            return;
        }
        if (!properties.getSupabase().isJdbcConfigured()) {
            return;
        }
        try (Connection conn = openConnection();
             PreparedStatement ps = conn.prepareStatement("""
                     INSERT INTO public.year_reviews (review_id, payload, updated_at)
                     VALUES (?, ?::jsonb, NOW())
                     ON CONFLICT (review_id) DO UPDATE
                     SET payload = EXCLUDED.payload, updated_at = NOW()
                     """)) {
            ps.setString(1, review.reviewId());
            ps.setString(2, objectMapper.writeValueAsString(review));
            ps.executeUpdate();
        } catch (Exception ex) {
            log.warn("Failed to persist review {} to Supabase JDBC: {}", review.reviewId(), ex.getMessage());
        }
    }

    public Optional<YearReviewResponse> findById(String reviewId) {
        YearReviewResponse cached = memoryCache.getIfPresent(reviewId);
        if (cached != null) {
            return Optional.of(cached);
        }
        if (properties.getSupabase().isRestConfigured()) {
            return findViaRest(reviewId);
        }
        if (!properties.getSupabase().isJdbcConfigured()) {
            return Optional.empty();
        }
        try (Connection conn = openConnection();
             PreparedStatement ps = conn.prepareStatement("SELECT payload::text FROM public.year_reviews WHERE review_id = ?")) {
            ps.setString(1, reviewId);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    YearReviewResponse loaded = objectMapper.readValue(rs.getString(1), YearReviewResponse.class);
                    memoryCache.put(reviewId, loaded);
                    return Optional.of(loaded);
                }
            }
        } catch (Exception ex) {
            log.warn("Failed to read review {} from Supabase JDBC: {}", reviewId, ex.getMessage());
        }
        return Optional.empty();
    }

    private void saveViaRest(YearReviewResponse review) {
        try {
            String base = stripTrailingSlash(properties.getSupabase().getUrl());
            String secret = properties.getSupabase().getSecretKey();
            String endpoint = base + "/rest/v1/year_reviews?on_conflict=review_id";
            List<Map<String, Object>> body = List.of(Map.of(
                    "review_id", review.reviewId(),
                    "payload", objectMapper.convertValue(review, Map.class),
                    "updated_at", Instant.now().toString()
            ));
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(endpoint))
                    .timeout(Duration.ofSeconds(10))
                    .header("apikey", secret)
                    .header("Authorization", "Bearer " + secret)
                    .header("Content-Type", "application/json")
                    .header("Prefer", "resolution=merge-duplicates,return=minimal")
                    .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body)))
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() >= 400) {
                log.warn("Supabase REST save returned HTTP {} (ensure public.year_reviews table exists via supabase_schema.sql).", resp.statusCode());
            }
        } catch (Exception ex) {
            log.warn("Supabase REST save skipped for {}: {}", review.reviewId(), ex.getMessage());
        }
    }

    private Optional<YearReviewResponse> findViaRest(String reviewId) {
        try {
            String base = stripTrailingSlash(properties.getSupabase().getUrl());
            String secret = properties.getSupabase().getSecretKey();
            String encodedId = URLEncoder.encode(reviewId, StandardCharsets.UTF_8);
            String endpoint = base + "/rest/v1/year_reviews?review_id=eq." + encodedId + "&select=payload&limit=1";
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(endpoint))
                    .timeout(Duration.ofSeconds(10))
                    .header("apikey", secret)
                    .header("Authorization", "Bearer " + secret)
                    .GET()
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() >= 400) {
                return Optional.empty();
            }
            JsonNode arr = objectMapper.readTree(resp.body());
            if (arr.isArray() && !arr.isEmpty() && arr.get(0).hasNonNull("payload")) {
                YearReviewResponse loaded = objectMapper.treeToValue(arr.get(0).get("payload"), YearReviewResponse.class);
                memoryCache.put(reviewId, loaded);
                return Optional.of(loaded);
            }
        } catch (Exception ex) {
            log.warn("Supabase REST read failed for {}: {}", reviewId, ex.getMessage());
        }
        return Optional.empty();
    }

    private String stripTrailingSlash(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }

    private Connection openConnection() throws Exception {
        return DriverManager.getConnection(
                properties.getSupabase().getDbUrl(),
                properties.getSupabase().getDbUser(),
                properties.getSupabase().getDbPassword()
        );
    }
}
