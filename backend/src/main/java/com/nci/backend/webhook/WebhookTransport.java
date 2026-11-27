package com.nci.backend.webhook;

import jakarta.annotation.PreDestroy;
import java.io.IOException;
import java.net.InetAddress;
import java.net.URI;
import java.net.UnknownHostException;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.apache.hc.client5.http.DnsResolver;
import org.apache.hc.client5.http.classic.methods.HttpUriRequestBase;
import org.apache.hc.client5.http.config.ConnectionConfig;
import org.apache.hc.client5.http.config.RequestConfig;
import org.apache.hc.client5.http.impl.classic.HttpClients;
import org.apache.hc.client5.http.impl.io.ManagedHttpClientConnectionFactory;
import org.apache.hc.client5.http.impl.io.PoolingHttpClientConnectionManagerBuilder;
import org.apache.hc.core5.http.ContentType;
import org.apache.hc.core5.http.HttpHost;
import org.apache.hc.core5.http.config.Http1Config;
import org.apache.hc.core5.http.io.SocketConfig;
import org.apache.hc.core5.http.io.entity.ByteArrayEntity;
import org.apache.hc.core5.io.CloseMode;
import org.apache.hc.core5.util.Timeout;
import org.springframework.stereotype.Component;

@Component
class WebhookTransport {
    record Response(int status, byte[] body) {}

    private final WebhookSettings settings;
    private final ThreadPoolExecutor dns = new ThreadPoolExecutor(2, 2, 0, TimeUnit.SECONDS,
        new ArrayBlockingQueue<>(4), Thread.ofPlatform().daemon().name("webhook-dns-", 0).factory());
    private final java.util.concurrent.ScheduledExecutorService deadlines = Executors.newSingleThreadScheduledExecutor(
        Thread.ofPlatform().daemon().name("webhook-deadline").factory());

    WebhookTransport(WebhookSettings settings) { this.settings = settings; }

    Response exchange(URI target, Map<String,String> headers, byte[] payload) throws IOException {
        String hostname = target.getHost();
        if (!settings.approved(hostname)) throw new IOException("Destination is no longer approved");
        InetAddress[] addresses = resolve(hostname);
        if (addresses.length == 0 || java.util.Arrays.stream(addresses).anyMatch(address -> !permitted(address)))
            throw new IOException("Destination addresses are outside public egress policy");
        var address = addresses[0];
        var resolver = new DnsResolver() {
            @Override public InetAddress[] resolve(String host) throws UnknownHostException {
                if (!hostname.equals(host)) throw new UnknownHostException();
                return new InetAddress[]{address};
            }
            @Override public String resolveCanonicalHostname(String host) throws UnknownHostException {
                if (!hostname.equals(host)) throw new UnknownHostException();
                return hostname;
            }
        };
        var manager = PoolingHttpClientConnectionManagerBuilder.create().setDnsResolver(resolver)
            .setDefaultConnectionConfig(ConnectionConfig.custom().setConnectTimeout(Timeout.ofMilliseconds(1200)).build())
            .setDefaultSocketConfig(SocketConfig.custom().setSoTimeout(Timeout.ofMilliseconds(1800)).build())
            .setConnectionFactory(ManagedHttpClientConnectionFactory.builder()
                .http1Config(Http1Config.custom().setMaxHeaderCount(32).setMaxLineLength(4096).build()).build())
            .build();
        var request = new HttpUriRequestBase(payload == null ? "GET" : "POST", target);
        request.setConfig(RequestConfig.custom().setConnectionRequestTimeout(Timeout.ofMilliseconds(500))
            .setResponseTimeout(Timeout.ofMilliseconds(1800)).build());
        headers.forEach(request::setHeader);
        if (payload != null) request.setEntity(new ByteArrayEntity(payload, ContentType.APPLICATION_JSON));
        var deadline = deadlines.schedule(() -> request.cancel(), 3, TimeUnit.SECONDS);
        try (var http = HttpClients.custom().setConnectionManager(manager).disableRedirectHandling()
                .disableAutomaticRetries().disableContentCompression().disableCookieManagement().disableAuthCaching()
                .setUserAgent("Custerra-Webhooks/1").build()) {
            var response = http.executeOpen(new HttpHost("https", address, hostname,443), request, null);
            try {
                int status = response.getCode();
                if (payload != null || status != 200 || response.getEntity() == null)
                    return new Response(status, new byte[0]);
                var entity = response.getEntity();
                if (entity.getContentLength() > 512) throw new IOException("Challenge response exceeded its size limit");
                byte[] bytes = entity.getContent().readNBytes(513);
                if (bytes.length > 512) throw new IOException("Challenge response exceeded its size limit");
                return new Response(status, bytes);
            } finally {
                request.cancel();
                manager.close(CloseMode.IMMEDIATE);
                response.close();
            }
        } finally { deadline.cancel(false); }
    }

    private InetAddress[] resolve(String host) throws IOException {
        java.util.concurrent.Future<InetAddress[]> lookup;
        try { lookup = dns.submit(() -> InetAddress.getAllByName(host)); }
        catch (RejectedExecutionException busy) { throw new IOException("Destination resolution unavailable"); }
        try { return lookup.get(1200, TimeUnit.MILLISECONDS); }
        catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IOException("Destination resolution interrupted");
        } catch (ExecutionException | TimeoutException unavailable) {
            throw new IOException("Destination resolution unavailable");
        } finally { lookup.cancel(true); }
    }

    static boolean permitted(InetAddress address) {
        byte[] bytes = address.getAddress();
        int first = Byte.toUnsignedInt(bytes[0]), second = Byte.toUnsignedInt(bytes[1]), third = Byte.toUnsignedInt(bytes[2]);
        if (bytes.length == 16) {
            return (first & 0xe0) == 0x20
                && !(first == 0x20 && second == 0x01 && (third < 2 || (third == 0x0d && (bytes[3] & 255) == 0xb8)))
                && !(first == 0x20 && second == 0x02)
                && !(first == 0x3f && second == 0xff && (third & 0xf0) == 0);
        }
        return first > 0 && first < 224 && first != 10 && first != 127
            && !(first == 100 && second >= 64 && second <= 127)
            && !(first == 169 && second == 254) && !(first == 172 && second >= 16 && second <= 31)
            && !(first == 192 && ((second == 0 && (third == 0 || third == 2))
                || (second == 88 && third == 99) || second == 168))
            && !(first == 198 && (second == 18 || second == 19 || (second == 51 && third == 100)))
            && !(first == 203 && second == 0 && third == 113);
    }

    @PreDestroy void close() {
        dns.shutdownNow();
        deadlines.shutdownNow();
    }
}
