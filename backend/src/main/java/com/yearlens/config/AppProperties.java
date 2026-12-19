package com.yearlens.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.List;

@Component
@ConfigurationProperties(prefix = "yearlens")
public class AppProperties {

    private Cors cors = new Cors();
    private Ai ai = new Ai();
    private RateLimit rateLimit = new RateLimit();
    private Firebase firebase = new Firebase();
    private Supabase supabase = new Supabase();
    private boolean allowGuestMode = true;

    public Cors getCors() { return cors; }
    public void setCors(Cors cors) { this.cors = cors; }
    public Ai getAi() { return ai; }
    public void setAi(Ai ai) { this.ai = ai; }
    public RateLimit getRateLimit() { return rateLimit; }
    public void setRateLimit(RateLimit rateLimit) { this.rateLimit = rateLimit; }
    public Firebase getFirebase() { return firebase; }
    public void setFirebase(Firebase firebase) { this.firebase = firebase; }
    public Supabase getSupabase() { return supabase; }
    public void setSupabase(Supabase supabase) { this.supabase = supabase; }
    public boolean isAllowGuestMode() { return allowGuestMode; }
    public void setAllowGuestMode(boolean allowGuestMode) { this.allowGuestMode = allowGuestMode; }

    public static class Cors {
        private String allowedOrigins = "http://localhost:4200,http://127.0.0.1:4200";
        public String getAllowedOrigins() { return allowedOrigins; }
        public void setAllowedOrigins(String allowedOrigins) { this.allowedOrigins = allowedOrigins; }
        public List<String> getOriginList() {
            return Arrays.stream(allowedOrigins.split(","))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .toList();
        }
    }

    public static class Ai {
        private String geminiApiKey = "";
        private String geminiModel = "gemini-3.5-flash-lite";
        private String groqApiKey = "";
        private String groqModel = "openai/gpt-oss-120b";
        private int timeoutSeconds = 18;

        public String getGeminiApiKey() { return geminiApiKey; }
        public void setGeminiApiKey(String geminiApiKey) { this.geminiApiKey = geminiApiKey; }
        public String getGeminiModel() { return geminiModel; }
        public void setGeminiModel(String geminiModel) { this.geminiModel = geminiModel; }
        public String getGroqApiKey() { return groqApiKey; }
        public void setGroqApiKey(String groqApiKey) { this.groqApiKey = groqApiKey; }
        public String getGroqModel() { return groqModel; }
        public void setGroqModel(String groqModel) { this.groqModel = groqModel; }
        public int getTimeoutSeconds() { return timeoutSeconds; }
        public void setTimeoutSeconds(int timeoutSeconds) { this.timeoutSeconds = timeoutSeconds; }
        public boolean hasGemini() { return geminiApiKey != null && !geminiApiKey.isBlank(); }
        public boolean hasGroq() { return groqApiKey != null && !groqApiKey.isBlank(); }
    }

    public static class RateLimit {
        private int requestsPerMinute = 60;
        public int getRequestsPerMinute() { return requestsPerMinute; }
        public void setRequestsPerMinute(int requestsPerMinute) { this.requestsPerMinute = requestsPerMinute; }
    }

    public static class Firebase {
        private String projectId = "";
        private String serviceAccountJson = "";
        private String serviceAccountPath = "";
        public String getProjectId() { return projectId; }
        public void setProjectId(String projectId) { this.projectId = projectId; }
        public String getServiceAccountJson() { return serviceAccountJson; }
        public void setServiceAccountJson(String serviceAccountJson) { this.serviceAccountJson = serviceAccountJson; }
        public String getServiceAccountPath() { return serviceAccountPath; }
        public void setServiceAccountPath(String serviceAccountPath) { this.serviceAccountPath = serviceAccountPath; }
    }

    public static class Supabase {
        private String url = "";
        private String publishableKey = "";
        private String secretKey = "";
        private String dbUrl = "";
        private String dbUser = "";
        private String dbPassword = "";
        public String getUrl() { return url; }
        public void setUrl(String url) { this.url = url; }
        public String getPublishableKey() { return publishableKey; }
        public void setPublishableKey(String publishableKey) { this.publishableKey = publishableKey; }
        public String getSecretKey() { return secretKey; }
        public void setSecretKey(String secretKey) { this.secretKey = secretKey; }
        public String getDbUrl() { return dbUrl; }
        public void setDbUrl(String dbUrl) { this.dbUrl = dbUrl; }
        public String getDbUser() { return dbUser; }
        public void setDbUser(String dbUser) { this.dbUser = dbUser; }
        public String getDbPassword() { return dbPassword; }
        public void setDbPassword(String dbPassword) { this.dbPassword = dbPassword; }
        public boolean isRestConfigured() {
            return url != null && !url.isBlank() && secretKey != null && !secretKey.isBlank();
        }
        public boolean isJdbcConfigured() {
            return dbUrl != null && !dbUrl.isBlank();
        }
        public boolean isConfigured() {
            return isRestConfigured() || isJdbcConfigured();
        }
    }
}
