package com.nci.backend.organization;

import com.nci.backend.intelligence.IntelligenceService;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

@Configuration
@ConditionalOnProperty(name="custerra.organization-reports.enabled", havingValue="true", matchIfMissing=true)
class OrganizationReportWorker {
    private final OrganizationReportService reports;
    private final IntelligenceService intelligence;

    OrganizationReportWorker(OrganizationReportService reports, IntelligenceService intelligence) {
        this.reports = reports;
        this.intelligence = intelligence;
    }

    @Bean(defaultCandidate=false)
    ThreadPoolTaskScheduler organizationReportScheduler() {
        var scheduler = new ThreadPoolTaskScheduler();
        scheduler.setPoolSize(1);
        scheduler.setThreadNamePrefix("custerra-organization-reports-");
        return scheduler;
    }

    @Scheduled(fixedDelay=5000, initialDelay=10000, scheduler="organizationReportScheduler")
    void run() {
        reports.scheduleDue();
        var job = reports.claim();
        if (job==null) return;
        OrganizationReportService.Report result;
        try {
            result = reports.assess(job,intelligence);
        } catch (RuntimeException failure) {
            LoggerFactory.getLogger(getClass()).warn("Organization report assessment failed, type={}",failure.getClass().getSimpleName());
            result = null;
        }
        reports.finish(job,result);
    }

    @Scheduled(fixedDelay=3_600_000, initialDelay=90_000, scheduler="organizationReportScheduler")
    void retain() { reports.purge(); }
}
