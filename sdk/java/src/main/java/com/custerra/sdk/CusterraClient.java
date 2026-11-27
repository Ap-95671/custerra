package com.custerra.sdk;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Set;

public final class CusterraClient {
    public enum Environment { LIVE, SANDBOX }

    public static final class RequestException extends IOException {
        private final int status;
        private final String retryAfter;
        RequestException(int status,String retryAfter) {
            super("Custerra request failed (HTTP " + status + ")");
            this.status=status; this.retryAfter=retryAfter;
        }
        public int status() { return status; }
        public String retryAfter() { return retryAfter; }
    }

    private final String base, key;
    private final HttpClient transport;

    public CusterraClient(URI origin,String key,Environment environment) {
        var host=origin.getHost();
        boolean local=host!=null && Set.of("localhost","127.0.0.1","::1","[::1]").contains(host);
        if (host==null || origin.getRawUserInfo()!=null || origin.getRawQuery()!=null || origin.getRawFragment()!=null
            || !Set.of("","/").contains(origin.getRawPath())
            || !("https".equals(origin.getScheme()) || local && "http".equals(origin.getScheme())))
            throw new IllegalArgumentException("Supply an HTTPS origin or a local loopback origin");
        boolean sandbox=java.util.Objects.requireNonNull(environment)==Environment.SANDBOX;
        if(key==null || !key.matches((sandbox?"cst_sbx_":"cst_")+"[A-Za-z0-9_-]{43}"))
            throw new IllegalArgumentException("Key and environment do not match");
        this.base=origin.getScheme()+"://"+origin.getRawAuthority()+"/api/v1/"+(sandbox?"sandbox":"b2b");
        this.key=key;
        var builder=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).followRedirects(HttpClient.Redirect.NEVER);
        if ("http".equals(origin.getScheme())) builder.version(HttpClient.Version.HTTP_1_1);
        this.transport=builder.build();
    }

    public String nearby(double latitude,double longitude) throws IOException,InterruptedException {
        return request("/hazards/nearby?latitude="+latitude+"&longitude="+longitude,null);
    }
    public String location(double latitude,double longitude) throws IOException,InterruptedException {
        return request("/risk/location?latitude="+latitude+"&longitude="+longitude,null);
    }
    public String route(String json) throws IOException,InterruptedException {
        return request("/risk/route",java.util.Objects.requireNonNull(json));
    }

    private String request(String path,String body) throws IOException,InterruptedException {
        var builder=HttpRequest.newBuilder(URI.create(base+path)).timeout(Duration.ofSeconds(15))
            .header("Authorization","Bearer "+key).header("Accept","application/json");
        if(body!=null) builder.header("Content-Type","application/json").POST(HttpRequest.BodyPublishers.ofString(body));
        var response=transport.send(builder.build(),HttpResponse.BodyHandlers.ofInputStream());
        try (var stream=response.body()) {
            if (response.statusCode()<200 || response.statusCode()>=300)
                throw new RequestException(response.statusCode(),response.headers().firstValue("Retry-After").orElse(null));
            byte[] bytes=stream.readNBytes(1_048_577);
            if(bytes.length>1_048_576) throw new IOException("Response exceeded the client limit");
            return new String(bytes,StandardCharsets.UTF_8);
        }
    }
}
