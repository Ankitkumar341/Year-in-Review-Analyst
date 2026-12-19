package com.yearlens;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.cache.annotation.EnableCaching;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

@SpringBootApplication
@EnableCaching
public class YearLensApplication {

    public static void main(String[] args) {
        loadDotEnvIfPresent();
        SpringApplication.run(YearLensApplication.class, args);
    }

    private static void loadDotEnvIfPresent() {
        List<Path> candidates = List.of(Path.of(".env"), Path.of("../.env"));
        for (Path p : candidates) {
            if (!Files.isRegularFile(p)) continue;
            try {
                for (String raw : Files.readAllLines(p)) {
                    String line = raw.trim();
                    if (line.isEmpty() || line.startsWith("#")) continue;
                    int eq = line.indexOf('=');
                    if (eq <= 0) continue;
                    String key = line.substring(0, eq).trim();
                    String val = line.substring(eq + 1).trim();
                    if (val.isEmpty()) continue;
                    // Prefer explicit OS/container env vars over .env file
                    if (System.getenv(key) == null && System.getProperty(key) == null) {
                        System.setProperty(key, val);
                    }
                }
            } catch (IOException ignored) {}
            break;
        }
    }
}
