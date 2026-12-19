package com.yearlens.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityScheme;
import io.swagger.v3.oas.models.Components;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI yearLensOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("YearLens — Year-in-Review Analyst API")
                        .version("1.0.0")
                        .description("Evidence-grounded GenAI reflection engine with 3-tier failover (Gemini -> Groq -> Deterministic Engine), thin-evidence honesty, challenge reshaping, and hard privacy redaction."))
                .components(new Components()
                        .addSecuritySchemes("BearerAuth", new SecurityScheme()
                                .type(SecurityScheme.Type.HTTP)
                                .scheme("bearer")
                                .bearerFormat("JWT")
                                .description("Firebase ID Token for Google-authenticated users")));
    }
}
