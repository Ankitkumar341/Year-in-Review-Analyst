package com.yearlens.config;

import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

class RateLimitFilterTest {

    @Test
    void enforcesRateLimitWith429AfterConfiguredThreshold() throws Exception {
        AppProperties props = new AppProperties();
        props.getRateLimit().setRequestsPerMinute(10); // filter floor is 10/min
        RateLimitFilter filter = new RateLimitFilter(props);
        FilterChain noop = (req, res) -> {};

        for (int i = 0; i < 10; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/parse");
            req.setRemoteAddr("203.0.113.42");
            MockHttpServletResponse res = new MockHttpServletResponse();
            filter.doFilter(req, res, noop);
            assertEquals(200, res.getStatus());
            assertNotNull(res.getHeader("X-RateLimit-Remaining"));
        }

        MockHttpServletRequest blockedReq = new MockHttpServletRequest("POST", "/api/v1/parse");
        blockedReq.setRemoteAddr("203.0.113.42");
        MockHttpServletResponse blockedRes = new MockHttpServletResponse();
        filter.doFilter(blockedReq, blockedRes, noop);
        assertEquals(429, blockedRes.getStatus());
    }

    @Test
    void allowsHealthCheckToBypassRateLimit() throws Exception {
        AppProperties props = new AppProperties();
        props.getRateLimit().setRequestsPerMinute(10);
        RateLimitFilter filter = new RateLimitFilter(props);
        FilterChain noop = (req, res) -> {};

        for (int i = 0; i < 15; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/v1/health");
            req.setRemoteAddr("203.0.113.43");
            MockHttpServletResponse res = new MockHttpServletResponse();
            filter.doFilter(req, res, noop);
            assertEquals(200, res.getStatus());
        }
    }
}
