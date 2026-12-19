package com.yearlens.service;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class TtsServiceTest {

    @Test
    void synthesizesSupportedLanguageBytes() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(containsString("tl=hi")))
                .andRespond(withSuccess(new byte[]{1, 2, 3, 4}, MediaType.parseMediaType("audio/mpeg")));

        TtsService service = new TtsService(builder.build(), "http://localhost/tts?ie=UTF-8");
        byte[] audio = service.synthesize("hi", "नमस्कार! यह आपका सारांश है।");

        server.verify();
        assertNotNull(audio);
        assertEquals(4, audio.length);
    }

    @Test
    void rejectsUnsupportedLanguage() {
        TtsService service = new TtsService(RestClient.builder().build(), "http://localhost/tts?ie=UTF-8");
        assertThrows(IllegalArgumentException.class, () -> service.synthesize("xx", "hello"));
    }

    @Test
    void rejectsBlankText() {
        TtsService service = new TtsService(RestClient.builder().build(), "http://localhost/tts?ie=UTF-8");
        assertThrows(IllegalArgumentException.class, () -> service.synthesize("en", "   "));
    }
}
