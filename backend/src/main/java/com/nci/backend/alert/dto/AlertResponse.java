package com.nci.backend.alert.dto;
import java.time.Instant;
import java.util.*;
import com.nci.backend.monitoring.dto.JourneyNotice;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.nci.backend.hazard.model.HazardType;
import com.nci.backend.hazard.model.SeverityLevel;
public record AlertResponse(UUID id,String journeyName,JourneyNotice notice,Instant readAt,List<Delivery> deliveries,
        @JsonInclude(JsonInclude.Include.NON_NULL) LocationNotice locationNotice) {
    public AlertResponse(UUID id, String journeyName, JourneyNotice notice, Instant readAt, List<Delivery> deliveries) {
        this(id, journeyName, notice, readAt, deliveries, null);
    }
    public record LocationNotice(UUID locationId, String locationName, Instant createdAt, String change,
            HazardType hazardType, SeverityLevel severity, String sourceSeverity, String source,
            String title, String sourceUrl, Instant issuedAt, Instant expiresAt,
            String eventId, long watchAreaVersion) {}
    public record Delivery(String channel,String status,int attempts,String lastError) {}
}
