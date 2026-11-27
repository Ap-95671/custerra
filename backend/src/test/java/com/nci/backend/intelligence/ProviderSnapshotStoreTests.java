package com.nci.backend.intelligence;

import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.DynamicPropertyRegistry;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@EnabledIfEnvironmentVariable(named="CUSTERRA_DATABASE_TESTS",matches="true")
class ProviderSnapshotStoreTests {
    @Autowired JdbcTemplate jdbc;

    @DynamicPropertySource static void database(DynamicPropertyRegistry env) {
        env.add("spring.datasource.url",()->System.getenv("TEST_DB_URL"));
        env.add("spring.datasource.username",()->System.getenv("TEST_DB_USERNAME"));
        env.add("spring.datasource.password",()->System.getenv("TEST_DB_PASSWORD"));
    }

    @Test void coordinatesTwoReplicasAndFencesAnExpiredLease() throws Exception {
        var first = new ProviderSnapshotStore(jdbc);
        var second = new ProviderSnapshotStore(jdbc);
        var time = Instant.parse("2026-11-27T07:00:00Z");
        var tokenA = UUID.randomUUID();
        var tokenB = UUID.randomUUID();
        String scope = "NWS:MP";
        try (var workers = Executors.newFixedThreadPool(2)) {
            var one = workers.submit(() -> first.claim(scope,tokenA,time));
            var two = workers.submit(() -> second.claim(scope,tokenB,time));
            assertThat(one.get()).isNotEqualTo(two.get());
            UUID older = one.get() ? tokenA : tokenB;
            UUID newer = UUID.randomUUID();
            assertThat(first.permit("NWS",time)).isTrue();
            assertThat(second.permit("NWS",time)).isFalse();
            assertThat(second.permit("NWS",time.plusSeconds(1))).isTrue();
            assertThat(second.claim(scope,newer,time.plusSeconds(41))).isTrue();
            byte[] payload = "{\"features\":[]}".getBytes(java.nio.charset.StandardCharsets.UTF_8);
            var received = new ProviderSnapshotStore.Document(payload,"\"fixture\"",time.plusSeconds(42));
            assertThat(first.publish(scope,older,received)).isFalse();
            assertThat(second.publish(scope,newer,received)).isTrue();
            assertThat(first.get(scope,time.plusSeconds(43)).bytes()).containsExactly(payload);
            assertThat(first.get(scope,time.plusSeconds(43)).etag()).isEqualTo("\"fixture\"");
            assertThat(first.claim(scope,older,time.plusSeconds(43))).isFalse();
            assertThat(first.claim(scope,older,time.plusSeconds(102))).isTrue();
            first.defer(scope,older,time.plusSeconds(170));
            assertThat(second.claim(scope,newer,time.plusSeconds(120))).isFalse();
        } finally {
            jdbc.update("delete from provider_snapshot_cache where scope=?",scope);
            jdbc.update("delete from provider_request_budget where source='NWS'");
        }
    }
}
