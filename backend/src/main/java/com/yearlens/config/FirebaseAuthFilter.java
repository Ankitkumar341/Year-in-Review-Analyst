package com.yearlens.config;

import com.google.auth.oauth2.GoogleCredentials;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseToken;
import jakarta.annotation.PostConstruct;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.ByteArrayInputStream;
import java.io.FileInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

@Component
public class FirebaseAuthFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(FirebaseAuthFilter.class);
    private final AppProperties properties;
    private volatile boolean firebaseInitialized = false;

    public FirebaseAuthFilter(AppProperties properties) {
        this.properties = properties;
    }

    @PostConstruct
    public void initFirebase() {
        if (!FirebaseApp.getApps().isEmpty()) {
            firebaseInitialized = true;
            return;
        }
        try {
            String json = properties.getFirebase().getServiceAccountJson();
            String path = properties.getFirebase().getServiceAccountPath();
            FirebaseOptions.Builder builder = FirebaseOptions.builder();

            if (json != null && !json.isBlank()) {
                builder.setCredentials(GoogleCredentials.fromStream(
                        new ByteArrayInputStream(json.getBytes(StandardCharsets.UTF_8))));
            } else if (path != null && !path.isBlank()) {
                try (FileInputStream fis = new FileInputStream(path)) {
                    builder.setCredentials(GoogleCredentials.fromStream(fis));
                }
            } else {
                log.info("Firebase Admin credentials not set; running with Guest mode enabled={}.", properties.isAllowGuestMode());
                return;
            }
            if (properties.getFirebase().getProjectId() != null && !properties.getFirebase().getProjectId().isBlank()) {
                builder.setProjectId(properties.getFirebase().getProjectId());
            }
            FirebaseApp.initializeApp(builder.build());
            firebaseInitialized = true;
            log.info("Firebase Admin initialized successfully.");
        } catch (Exception ex) {
            log.warn("Firebase Admin initialization skipped due to error: {}", ex.getMessage());
            firebaseInitialized = false;
        }
    }

    public boolean isFirebaseInitialized() {
        return firebaseInitialized;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String authHeader = request.getHeader("Authorization");
        String guestHeader = request.getHeader("X-Guest-Mode");

        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            String token = authHeader.substring(7).trim();
            if (firebaseInitialized && !token.isEmpty()) {
                try {
                    FirebaseToken decoded = FirebaseAuth.getInstance().verifyIdToken(token);
                    var auth = new UsernamePasswordAuthenticationToken(
                            decoded.getUid(),
                            decoded.getEmail(),
                            List.of(new SimpleGrantedAuthority("ROLE_USER")));
                    SecurityContextHolder.getContext().setAuthentication(auth);
                    request.setAttribute("userAccessType", "Google");
                } catch (Exception ex) {
                    response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                    response.setContentType("application/json");
                    response.getWriter().write("{\"status\":401,\"error\":\"Unauthorized\",\"message\":\"Invalid Firebase ID token\"}");
                    return;
                }
            } else if (properties.isAllowGuestMode()) {
                setGuestAuth(request);
            }
        } else if ("true".equalsIgnoreCase(guestHeader) && properties.isAllowGuestMode()) {
            setGuestAuth(request);
        } else if (properties.isAllowGuestMode()) {
            setGuestAuth(request);
        }

        filterChain.doFilter(request, response);
    }

    private void setGuestAuth(HttpServletRequest request) {
        String guestId = request.getHeader("X-Guest-Id");
        String principal = (guestId != null && !guestId.isBlank()) ? "guest:" + guestId : "guest:anonymous";
        var auth = new UsernamePasswordAuthenticationToken(
                principal,
                null,
                List.of(new SimpleGrantedAuthority("ROLE_GUEST")));
        SecurityContextHolder.getContext().setAuthentication(auth);
        request.setAttribute("userAccessType", "Guest");
    }
}
