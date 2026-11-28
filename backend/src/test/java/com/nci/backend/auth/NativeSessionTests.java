package com.nci.backend.auth;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;
import java.util.Map;
import java.util.UUID;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named="CUSTERRA_DATABASE_TESTS",matches="true")
class NativeSessionTests {
    @Autowired MockMvc mvc;
    @Autowired AccountService accounts;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper json;

    @DynamicPropertySource static void database(DynamicPropertyRegistry env) {
        env.add("spring.datasource.url",()->System.getenv("TEST_DB_URL"));
        env.add("spring.datasource.username",()->System.getenv("TEST_DB_USERNAME"));
        env.add("spring.datasource.password",()->System.getenv("TEST_DB_PASSWORD"));
    }

    @Test void rotatingAndRevokingNativeTokensDoesNotCreateABrowserSession() throws Exception {
        var username="native_"+UUID.randomUUID().toString().replace("-","").substring(0,16);
        var password=UUID.randomUUID().toString();
        var account=accounts.register(username,password);
        try {
            var initial=mvc.perform(post("/api/v1/auth/native/session").contentType(MediaType.APPLICATION_JSON)
                    .content(json.writeValueAsString(Map.of("username",username,"password",password))))
                .andExpect(status().isOk()).andExpect(header().doesNotExist("Set-Cookie"))
                .andExpect(header().string("Cache-Control","no-store")).andReturn();
            var first=json.readValue(initial.getResponse().getContentAsString(),NativeSessions.Tokens.class);
            mvc.perform(get("/api/v1/auth/me").header("Authorization","Bearer "+first.accessToken()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.username").value(username));
            mvc.perform(get("/api/v1/auth/me")).andExpect(status().isUnauthorized());
            mvc.perform(delete("/api/v1/auth/account/location-history").header("Authorization","Bearer "+first.accessToken()))
                .andExpect(status().isNoContent());
            var old=Map.of("refreshToken",first.refreshToken());
            var renewed=mvc.perform(post("/api/v1/auth/native/refresh").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(old)))
                .andExpect(status().isOk()).andReturn();
            var next=json.readValue(renewed.getResponse().getContentAsString(),NativeSessions.Tokens.class);
            mvc.perform(post("/api/v1/auth/native/refresh").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(old)))
                .andExpect(status().isUnauthorized());
            mvc.perform(get("/api/v1/auth/me").header("Authorization","Bearer "+first.accessToken())).andExpect(status().isUnauthorized());
            mvc.perform(post("/api/v1/auth/native/revoke").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("refreshToken",next.refreshToken())))).andExpect(status().isNoContent());
            mvc.perform(get("/api/v1/auth/me").header("Authorization","Bearer "+next.accessToken())).andExpect(status().isUnauthorized());
        } finally {
            jdbc.update("delete from user_account where id=?",account);
        }
    }
}
