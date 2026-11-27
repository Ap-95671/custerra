package com.custerra.sdk;

import java.net.URI;
import java.net.http.HttpHeaders;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

public final class ContractSmoke {
    public static void main(String[] args) throws Exception {
        var secret = new byte[32];
        for (int index=0;index<secret.length;index++) secret[index] = (byte)index;
        var encoded = Base64.getUrlEncoder().withoutPadding().encodeToString(secret);
        var id = UUID.fromString("63ef38fa-cb29-47a9-b8fd-040dc3af47b4");
        var time = Instant.ofEpochSecond(1795760000L);
        var body = "{\"event\":\"ASSET_CREATED\"}".getBytes(StandardCharsets.UTF_8);
        var signer = Mac.getInstance("HmacSHA256");
        signer.init(new SecretKeySpec(secret,"HmacSHA256"));
        signer.update(("v1."+time.getEpochSecond()+"."+id+".2.").getBytes(StandardCharsets.US_ASCII));
        var headers = HttpHeaders.of(Map.of("Custerra-Timestamp",List.of(Long.toString(time.getEpochSecond())),
            "Custerra-Delivery",List.of(id.toString()),"Custerra-Key-Version",List.of("2"),
            "Custerra-Signature",List.of("v1="+HexFormat.of().formatHex(signer.doFinal(body)))),(key,value) -> true);
        var seen = new HashSet<UUID>();
        if (WebhookVerifier.verify(encoded,headers,body,time.plusSeconds(301),seen::add)
            || WebhookVerifier.verify(encoded,headers,new byte[0],time,seen::add)
            || !WebhookVerifier.verify(encoded,headers,body,time,seen::add)
            || WebhookVerifier.verify(encoded,headers,body,time,seen::add)) throw new AssertionError("Webhook contract");
        var origin = System.getenv("CUSTERRA_SDK_ORIGIN");
        var token = System.getenv("CUSTERRA_SDK_KEY");
        if (origin!=null && token!=null) {
            var client = new CusterraClient(URI.create(origin),token,CusterraClient.Environment.SANDBOX);
            if (!client.location(28.5,77.2).contains("SYNTHETIC_FIXTURE")) throw new AssertionError("Sandbox contract");
        }
        System.out.println("Java SDK contract passed");
    }
}
