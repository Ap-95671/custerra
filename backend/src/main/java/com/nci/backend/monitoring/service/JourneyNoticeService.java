package com.nci.backend.monitoring.service;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.nci.backend.monitoring.dto.JourneyNotice;
import com.nci.backend.monitoring.repository.MonitoredTripRepository;
import com.nci.backend.alert.service.NotificationService;
import com.nci.backend.family.FamilyNoticeService;
@Service
public class JourneyNoticeService {
    private final MonitoredTripRepository repository;
    private final NotificationService notifications;
    private final FamilyNoticeService family;
    public JourneyNoticeService(MonitoredTripRepository repository,NotificationService notifications,FamilyNoticeService family) {
        this.repository=repository;this.notifications=notifications;this.family=family;
    }
    @Transactional public void create(JourneyNotice notice) {
        if(repository.notice(notice)) { notifications.noticeCreated(notice); family.record(notice); }
    }
}
