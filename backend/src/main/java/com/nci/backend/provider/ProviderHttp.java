package com.nci.backend.provider;

import java.net.URI;
import java.net.SocketTimeoutException;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.ResourceAccessException;

/** Bounded transport. Never propagate exception messages or URLs: FIRMS credentials live in its path. */
public final class ProviderHttp {
    private ProviderHttp() {}
    public static RestClient client(int connectMs, int readMs) {
        var factory = new NoRedirectRequestFactory();
        factory.setConnectTimeout(connectMs);
        factory.setReadTimeout(readMs);
        return RestClient.builder().requestFactory(factory).build();
    }
    static class NoRedirectRequestFactory extends SimpleClientHttpRequestFactory {
        @Override protected void prepareConnection(java.net.HttpURLConnection connection, String method) throws java.io.IOException {
            super.prepareConnection(connection, method);
            connection.setInstanceFollowRedirects(false);
        }
    }
    public record Document(byte[] body, String etag, boolean notModified) {}

    public static byte[] get(RestClient client, URI uri, String accept, int maxBytes) {
        return getConditional(client, uri, accept, maxBytes, null).body();
    }

    public static Document getConditional(RestClient client, URI uri, String accept, int maxBytes, String etag) {
        try {
            var request = client.get().uri(uri).header("Accept", accept)
                .header("User-Agent", "Custerra/0.1 (+https://github.com/Ap-95671/custerra)");
            if (etag != null) request.header(HttpHeaders.IF_NONE_MATCH, etag);
            return request.exchange((outgoing, response) -> {
                int upstreamStatus = response.getStatusCode().value();
                if (upstreamStatus == 304 && etag != null) return new Document(null, etag, true);
                if (upstreamStatus != 200)
                    throw new ProviderException(false, ProviderException.Diagnostic.UPSTREAM_HTTP, upstreamStatus);
                var bytes = response.getBody().readNBytes(maxBytes + 1);
                if (bytes.length > maxBytes)
                    throw new ProviderException(false, ProviderException.Diagnostic.RESPONSE_TOO_LARGE, null);
                String responseTag = response.getHeaders().getETag();
                if (responseTag != null && !responseTag.matches("(?:W/)?\"[\\x21\\x23-\\x7E]{0,250}\"")) responseTag = null;
                return new Document(bytes, responseTag, false);
            });
        } catch (ProviderException e) { throw e; }
        catch (ResourceAccessException e) {
            throw new ProviderException(e.getMostSpecificCause() instanceof SocketTimeoutException,
                    ProviderException.Diagnostic.TRANSPORT, null);
        } catch (RuntimeException e) {
            throw new ProviderException(false, ProviderException.Diagnostic.CLIENT, null);
        }
    }
}
