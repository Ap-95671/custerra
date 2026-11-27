package com.nci.backend.webhook;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

@Configuration
class WebhookScheduling {
    @Bean(defaultCandidate=false)
    ThreadPoolTaskScheduler webhookTaskScheduler() {
        var result = new ThreadPoolTaskScheduler();
        result.setThreadNamePrefix("custerra-webhook-");
        result.setPoolSize(1);
        return result;
    }
}
