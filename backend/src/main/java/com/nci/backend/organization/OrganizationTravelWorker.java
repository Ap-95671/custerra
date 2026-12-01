package com.nci.backend.organization;

import com.nci.backend.operations.WorkerExecutionStatus;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class OrganizationTravelWorker {
    private final OrganizationTravel travel;
    private final WorkerExecutionStatus executions;
    private final boolean enabled;

    public OrganizationTravelWorker(OrganizationTravel travel,WorkerExecutionStatus executions,
                                    @Value("${custerra.organization-travel.worker-enabled:true}") boolean enabled) {
        this.travel=travel;
        this.executions=executions;
        this.enabled=enabled;
    }

    @Scheduled(initialDelay=30_000,fixedDelay=30_000)
    public void run() {
        if (!enabled) return;
        var started=executions.start("organization_travel");
        String status="COMPLETED";
        try {
            var job=travel.claim();
            if (job==null) return;
            OrganizationTravel.Summary result=null;
            try {
                result=travel.evaluate(job);
            } catch (RuntimeException failure) {
                status="DEGRADED";
            }
            travel.finish(job,result);
        } catch (RuntimeException failure) {
            status="FAILED";
            throw failure;
        } finally {
            executions.finish("organization_travel",started,status);
        }
    }

    @Scheduled(initialDelay=120_000,fixedDelay=3_600_000)
    public void purge() {
        if (enabled) travel.purge();
    }
}
