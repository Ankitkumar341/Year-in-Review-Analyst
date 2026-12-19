package com.yearlens.service;

import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/**
 * Natural multilingual TTS engine:
 * chunks text on word boundaries (<=180 chars), fetches Google Translate MP3 audio,
 * concatenates bytes, and caches results via Caffeine.
 */
@Service
public class TtsService {

    private static final Set<String> SUPPORTED_LANGS = Set.of(
            "en", "hi", "bn", "mr", "te", "ta", "gu", "kn", "ml", "pa", "ur", "ne");
    private static final int MAX_TEXT_LENGTH = 800;
    private static final int CHUNK_LIMIT = 180;
    private static final String TTS_BASE_URL =
            "https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob";

    private final RestClient restClient;
    private final String ttsBaseUrl;

    @org.springframework.beans.factory.annotation.Autowired
    public TtsService() {
        this(RestClient.builder().build(), TTS_BASE_URL);
    }

    TtsService(RestClient restClient, String ttsBaseUrl) {
        this.restClient = restClient;
        this.ttsBaseUrl = ttsBaseUrl;
    }

    @Cacheable(cacheNames = "tts-cache", key = "#lang.toLowerCase() + ':' + #text.trim()")
    public byte[] synthesize(String lang, String text) {
        String normalizedLang = lang == null ? "" : lang.trim().toLowerCase();
        if (!SUPPORTED_LANGS.contains(normalizedLang)) {
            throw new IllegalArgumentException("Unsupported audio language: " + lang);
        }
        if (text == null || text.trim().isEmpty()) {
            throw new IllegalArgumentException("Audio brief text cannot be empty.");
        }
        String trimmed = text.trim();
        if (trimmed.length() > MAX_TEXT_LENGTH) {
            trimmed = trimmed.substring(0, MAX_TEXT_LENGTH);
        }

        List<String> chunks = splitIntoChunks(trimmed, CHUNK_LIMIT);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        for (String chunk : chunks) {
            String encoded = URLEncoder.encode(chunk, StandardCharsets.UTF_8);
            URI uri = URI.create(ttsBaseUrl + "&tl=" + normalizedLang + "&q=" + encoded);
            try {
                byte[] audio = restClient.get()
                        .uri(uri)
                        .header("User-Agent", "Mozilla/5.0")
                        .retrieve()
                        .body(byte[].class);
                if (audio != null && audio.length > 0) {
                    out.writeBytes(audio);
                }
            } catch (RestClientException ex) {
                throw new IllegalStateException("Unable to synthesize audio brief right now.", ex);
            }
        }
        return out.toByteArray();
    }

    private List<String> splitIntoChunks(String text, int maxLen) {
        List<String> chunks = new ArrayList<>();
        String[] words = text.split("\\s+");
        StringBuilder current = new StringBuilder();
        for (String word : words) {
            if (current.length() + word.length() + 1 > maxLen && !current.isEmpty()) {
                chunks.add(current.toString());
                current.setLength(0);
            }
            if (!current.isEmpty()) {
                current.append(' ');
            }
            current.append(word);
        }
        if (!current.isEmpty()) {
            chunks.add(current.toString());
        }
        return chunks;
    }
}
