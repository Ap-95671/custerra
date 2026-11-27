package com.nci.backend.privacy;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;
import java.util.zip.CRC32;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT)
@EnabledIfEnvironmentVariable(named="CUSTERRA_DATABASE_TESTS",matches="true")
class PrivateWorkspacesHttpTests {
    private static final String PASSWORD = "private-fixture-password";
    @LocalServerPort int port;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;

    @DynamicPropertySource static void database(DynamicPropertyRegistry env) {
        env.add("spring.datasource.url",()->System.getenv("TEST_DB_URL"));
        env.add("spring.datasource.username",()->System.getenv("TEST_DB_USERNAME"));
        env.add("spring.datasource.password",()->System.getenv("TEST_DB_PASSWORD"));
    }

    @Test
    void consentAndModerationStayScopedAndAccountDeletionInvalidatesEveryOldSession() throws Exception {
        try (var alice = new Browser(); var bob = new Browser(); var outsider = new Browser(); var secondAlice = new Browser();
             var unauthenticated = new Browser()) {
            alice.register();
            bob.register();
            outsider.register();
            secondAlice.login(alice.username);
            try {
                unauthenticated.call("GET","family/shares",null,401);
                unauthenticated.call("GET","family/automatic",null,401);
                unauthenticated.call("GET","auth/account/export",null,401);
                alice.raw("POST","family/contacts",Map.of("username",bob.username),null,403);
                var contact = alice.call("POST","family/contacts",Map.of("username",bob.username),201).get("id").asText();
                var share = Map.of("contactId",contact,"kind","LOCATION","minutes",15,"latitude",28.51234,"longitude",77.21234);
                alice.call("POST","family/shares",share,409);
                alice.call("PATCH","family/contacts/"+contact,Map.of("decision","ACCEPT"),404);
                outsider.call("PATCH","family/contacts/"+contact,Map.of("decision","ACCEPT"),404);
                bob.call("PATCH","family/contacts/"+contact,Map.of("decision","ACCEPT"),204);
                bob.raw("PUT","family/automatic/preferences/"+contact,Map.of("receive",true,"push",false),null,403);
                bob.call("PUT","family/automatic/preferences/"+contact,Map.of("receive",true,"push",false),204);
                assertThat(bob.raw("GET","family/automatic",null,null,200).headers().firstValue("cache-control")).hasValue("no-store");
                alice.call("POST","family/shares",Map.of("contactId",contact,"kind","LOCATION","minutes",61,
                        "latitude",28.5,"longitude",77.2),400);
                String location = alice.call("POST","family/shares",share,201).get("id").asText();
                assertThat(bob.call("GET","family/shares",null,200).get(0).has("latitude")).isFalse();
                outsider.call("POST","family/shares/"+location+"/open",null,404);
                var delivered = bob.call("POST","family/shares/"+location+"/open",null,200);
                assertThat(delivered.get("data").get("latitude").asDouble()).isEqualTo(28.51234);
                assertThat(alice.call("GET","family/contacts/"+contact+"/history",null,200).toString()).contains("OPENED").doesNotContain("28.51234");
                bob.call("DELETE","family/shares/"+location,null,404);

                String expired = alice.call("POST","family/shares",share,201).get("id").asText();
                bob.call("POST","family/shares/"+location+"/open",null,404);
                jdbc.update("update family_share set created_at=now()-interval '20 minutes',expires_at=now()-interval '1 minute' where id=?",
                        UUID.fromString(expired));
                bob.call("POST","family/shares/"+expired+"/open",null,404);
                var checkIn = alice.call("POST","family/shares",Map.of("contactId",contact,"kind","CHECK_IN","minutes",60,"checkIn","OK"),201).get("id").asText();
                alice.call("POST","family/shares/"+checkIn+"/acknowledge",null,404);
                bob.call("POST","family/shares/"+checkIn+"/acknowledge",null,204);
                assertThat(alice.call("GET","family/shares",null,200).get(0).get("acknowledgedAt").isNull()).isFalse();
                var otherJourney = UUID.randomUUID();
                jdbc.update("insert into monitored_journey(id,owner_id,name,status,route,created_at) values (?,?,?,'PLANNED','{}',now())",
                        otherJourney,bob.id,"Bob’s private journey");
                alice.call("POST","family/shares",Map.of("contactId",contact,"kind","JOURNEY","minutes",60,"journeyId",otherJourney),404);
                String cleared = alice.call("POST","family/shares",share,201).get("id").asText();
                alice.call("DELETE","auth/account/location-history",null,204);
                bob.call("POST","family/shares/"+cleared+"/open",null,404);
                bob.call("PATCH","family/contacts/"+contact,Map.of("decision","REVOKE"),204);
                bob.call("POST","family/shares/"+checkIn+"/open",null,404);
                var old = alice.call("POST","family/contacts",Map.of("username",bob.username),201).get("id").asText();
                jdbc.update("update family_contact set created_at=now()-interval '4 days',expires_at=now()-interval '1 day' where id=?",UUID.fromString(old));
                bob.call("PATCH","family/contacts/"+old,Map.of("decision","ACCEPT"),409);

                String observed = Instant.now().minusSeconds(120).toString();
                var details = Map.of("category","FLOOD","latitude",28.51234,"longitude",77.21234,
                        "observedAt",observed,"description","Water observed crossing an otherwise open road.",
                        "photo",Base64.getEncoder().encodeToString(photoWithMetadata()));
                var report = alice.call("POST","community/reports",details,201).get("id").asText();
                assertThat(bob.call("GET","community/observations",null,200).toString()).doesNotContain(report);
                bob.call("GET","community/reports/"+report+"/image",null,404);
                bob.call("GET","community/moderation",null,403);
                bob.call("PUT","community/reports/"+report,Map.of("category","FLOOD","latitude",28.51234,"longitude",77.21234,
                        "observedAt",observed,"description","Attempt to edit another author’s report.","revision",1),404);
                jdbc.update("insert into community_moderator(account_id) values (?)",outsider.id);
                var image = outsider.raw("GET","community/reports/"+report+"/image",null,null,200);
                assertThat(image.headers().firstValue("content-type")).hasValue("image/png");
                assertThat(new String(image.body(),StandardCharsets.ISO_8859_1)).doesNotContain("private-location-fixture");
                assertThat(outsider.call("GET","community/moderation",null,200).toString()).contains(report);
                Map<String,Object> decision = Map.of("status","VERIFIED","revision",1,"reason","Controlled fixture confirmed.");
                outsider.call("POST","community/moderation/"+report,decision,204);
                var publicRows = bob.call("GET","community/observations",null,200).toString();
                assertThat(publicRows).contains(report,"28.51").doesNotContain("28.51234",alice.username,"observed crossing");
                bob.call("POST","community/reports/"+report+"/flags",Map.of("reason","PERSONAL_INFORMATION"),204);
                bob.call("POST","community/reports/"+report+"/flags",Map.of("reason","PERSONAL_INFORMATION"),204);
                assertThat(outsider.call("GET","community/moderation/"+report+"/flags",null,200).size()).isEqualTo(1);
                alice.call("PUT","community/reports/"+report,Map.of("category","FLOOD","latitude",28.51234,"longitude",77.21234,
                        "observedAt",observed,"description","Updated water observation from the sidewalk.","revision",1),204);
                outsider.call("POST","community/moderation/"+report,decision,409);
                assertThat(bob.call("GET","community/observations",null,200).toString()).doesNotContain(report);
                alice.call("DELETE","community/reports/"+report,null,204);
                alice.call("GET","community/reports/"+report+"/image",null,404);

                var north = alice.call("POST","organizations",Map.of("name","North response team"),201).get("id").asText();
                var south = outsider.call("POST","organizations",Map.of("name","South response team"),201).get("id").asText();
                var asset = alice.call("POST","organizations/"+north+"/assets",Map.of("name","North inventory","latitude",29.1234,
                        "longitude",77.4321,"radiusKm",25),201).get("id").asText();
                alice.call("POST","organizations/"+north+"/invitations",Map.of("username",bob.username,"role","VIEWER"),204);
                var invitation = bob.call("GET","organizations/invitations",null,200).get(0).get("id").asText();
                outsider.call("PATCH","organizations/invitations/"+invitation,Map.of("decision","ACCEPT"),404);
                bob.call("PATCH","organizations/invitations/"+invitation,Map.of("decision","ACCEPT"),204);
                assertThat(bob.call("GET","organizations/"+north,null,200).get("assets").toString()).contains("North inventory");
                bob.call("GET","organizations/"+north+"/export",null,403);
                bob.call("GET","organizations/"+north+"/asset-reports",null,403);
                outsider.call("GET","organizations/"+north+"/asset-reports",null,404);
                alice.call("PUT","organizations/"+north+"/asset-reports/schedule",Map.of("cadenceHours",6,"hazardTypes",java.util.List.of("FLOOD")),204);
                assertThat(alice.call("GET","organizations/"+north+"/asset-reports",null,200).get("schedule").get("cadenceHours").asInt()).isEqualTo(6);
                bob.call("GET","organizations/"+north+"/audit",null,403);
                bob.call("GET","organizations/"+south,null,404);
                outsider.call("DELETE","organizations/"+south+"/assets/"+asset,null,404);
                bob.call("POST","organizations/"+north+"/assets",Map.of("name","Blocked write","latitude",29.1234,"longitude",77.4321,"radiusKm",25),403);
                alice.call("DELETE","organizations/"+north+"/members/"+bob.id,null,204);
                bob.call("GET","organizations/"+north,null,404);
                assertThat(alice.call("GET","organizations/"+north+"/export",null,200).toString()).contains("North inventory");

                var exported = alice.raw("GET","auth/account/export",null,null,200);
                assertThat(exported.headers().firstValue("cache-control")).hasValue("no-store");
                assertThat(new String(exported.body(),StandardCharsets.UTF_8))
                        .contains(alice.username,report,"familyActivity")
                        .doesNotContain("password_hash","key_hash","auth_secret","Bob’s private journey",PASSWORD);
                alice.call("POST","auth/account/delete",Map.of("password","incorrect"),403);
                alice.call("GET","auth/me",null,200);
                alice.call("POST","auth/account/delete",Map.of("password",PASSWORD),204);
                secondAlice.call("GET","auth/me",null,401);
                alice.raw("POST","auth/register",Map.of("username",alice.username,"password",PASSWORD),alice.csrf(),201);
                secondAlice.call("GET","auth/me",null,401);
                assertThat(bob.call("GET","family/contacts",null,200).toString()).doesNotContain(alice.username);
                assertThat(jdbc.queryForObject("select count(*) from community_report where owner_id=?",Integer.class,alice.id)).isZero();
            } finally {
                jdbc.update("delete from monitored_journey where owner_id=?",bob.id);
                jdbc.update("delete from user_account where username in (?,?,?)",alice.username,bob.username,outsider.username);
            }
        }
    }

    private byte[] photoWithMetadata() throws Exception {
        var raw = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(8,8,BufferedImage.TYPE_INT_RGB),"PNG",raw);
        byte[] png = raw.toByteArray();
        byte[] text = "Location\0private-location-fixture".getBytes(StandardCharsets.ISO_8859_1);
        byte[] type = "tEXt".getBytes(StandardCharsets.US_ASCII);
        var crc = new CRC32();
        crc.update(type);
        crc.update(text);
        var result = new ByteArrayOutputStream();
        try (var output = new DataOutputStream(result)) {
            output.write(png,0,33);
            output.writeInt(text.length);
            output.write(type);
            output.write(text);
            output.writeInt((int)crc.getValue());
            output.write(png,33,png.length-33);
        }
        return result.toByteArray();
    }

    private class Browser implements AutoCloseable {
        final HttpClient http = HttpClient.newBuilder().cookieHandler(new CookieManager(null,CookiePolicy.ACCEPT_ALL)).build();
        final String username = "privacy_" + UUID.randomUUID().toString().substring(0,8);
        UUID id;
        String token;
        void register() throws Exception {
            id = UUID.fromString(json.readTree(raw("POST","auth/register",Map.of("username",username,"password",PASSWORD),csrf(),201).body()).get("id").asText());
            login(username);
        }
        void login(String name) throws Exception {
            raw("POST","auth/login","username="+name+"&password="+PASSWORD,csrf(),204);
            token = csrf();
        }
        String csrf() throws Exception { return call("GET","auth/csrf",null,200).get("token").asText(); }
        JsonNode call(String method,String path,Object body,int status) throws Exception {
            byte[] bytes = raw(method,path,body,token,status).body();
            return bytes.length == 0 ? null : json.readTree(bytes);
        }
        HttpResponse<byte[]> raw(String method,String path,Object body,String csrf,int status) throws Exception {
            var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+"/api/v1/"+path)).timeout(Duration.ofSeconds(15));
            if (csrf != null) request.header("X-CSRF-TOKEN",csrf);
            var data = HttpRequest.BodyPublishers.noBody();
            if (body instanceof String form) {
                request.header("Content-Type","application/x-www-form-urlencoded");
                data = HttpRequest.BodyPublishers.ofString(form);
            } else if (body != null) {
                request.header("Content-Type","application/json");
                data = HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body));
            }
            var response = http.send(request.method(method,data).build(),HttpResponse.BodyHandlers.ofByteArray());
            assertThat(response.statusCode()).as("%s %s (error response: %s)",method,path,
                    response.statusCode() >= 400 && response.statusCode() != status
                            ? new String(response.body(),StandardCharsets.UTF_8) : "").isEqualTo(status);
            return response;
        }
        public void close() { http.close(); }
    }
}
