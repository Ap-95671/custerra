package com.nci.backend.community;

import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Base64;
import java.util.Locale;
import java.util.Set;
import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

final class CommunityImage {
    private static final int MAX_EDGE = 2200;
    private static final int OUTPUT_EDGE = 1200;
    private static final int MAX_OUTPUT_BYTES = 1_500_000;

    private CommunityImage() {}

    static byte[] sanitize(String supplied) {
        if (supplied == null) return null;
        if (supplied.length() > 700_000) throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE);
        try (var input = new MemoryCacheImageInputStream(new ByteArrayInputStream(Base64.getDecoder().decode(supplied)))) {
            var readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) throw invalid();
            var reader = readers.next();
            try {
                if (!Set.of("png","jpeg").contains(reader.getFormatName().toLowerCase(Locale.ROOT))) throw invalid();
                reader.setInput(input,true,true);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                if (width < 1 || height < 1 || width > MAX_EDGE || height > MAX_EDGE
                        || (long)width * height > 3_000_000) throw invalid();
                double scale = Math.min(1, (double)OUTPUT_EDGE / Math.max(width,height));
                var pixels = new BufferedImage(Math.max(1,(int)(width*scale)),Math.max(1,(int)(height*scale)),BufferedImage.TYPE_INT_RGB);
                Graphics2D graphics = pixels.createGraphics();
                try { graphics.drawImage(reader.read(0),0,0,pixels.getWidth(),pixels.getHeight(),null); }
                finally { graphics.dispose(); }
                var bytes = new ByteArrayOutputStream();
                try (var output = new MemoryCacheImageOutputStream(bytes)) {
                    var writer = ImageIO.getImageWritersByFormatName("png").next();
                    try {
                        writer.setOutput(output);
                        writer.write(null,new IIOImage(pixels,null,null),null);
                    } finally { writer.dispose(); }
                }
                if (bytes.size() > MAX_OUTPUT_BYTES) throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE);
                return bytes.toByteArray();
            } finally { reader.dispose(); }
        } catch (IOException | IllegalArgumentException malformed) {
            throw invalid();
        }
    }

    private static ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST,"Upload a valid JPEG or PNG within the image limits.");
    }
}
