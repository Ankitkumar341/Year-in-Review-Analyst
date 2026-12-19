package com.yearlens.controller;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class ReviewControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void healthEndpointReturnsUpAndSecurityHeaders() throws Exception {
        mockMvc.perform(get("/api/v1/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "DENY"));
    }

    @Test
    void aiStatusEndpointExposesTierReadiness() throws Exception {
        mockMvc.perform(get("/api/v1/ai-status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deterministicReady").value(true))
                .andExpect(jsonPath("$.guestModeAllowed").value(true));
    }

    @Test
    void parseEndpointRejectsBlankPayloadWith400() throws Exception {
        mockMvc.perform(post("/api/v1/parse")
                        .header("X-Guest-Mode", "true")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rawText\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));
    }

    @Test
    void parseEndpointIndexesValidNotes() throws Exception {
        mockMvc.perform(post("/api/v1/parse")
                        .header("X-Guest-Mode", "true")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rawText\":\"2026-03-10 — Exhausted after late release outage.\",\"sourceName\":\"log.md\",\"sourceType\":\"JOURNAL\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalEntries").value(1))
                .andExpect(jsonPath("$.items[0].id").value("EV-01"));
    }
}
