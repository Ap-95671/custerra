package com.nci.backend.intelligence;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.zip.ZipInputStream;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ArrayNode;

final class NhcGeometry {
    private static final int KML_LIMIT = 600_000;
    private static final Pattern VALID = Pattern.compile("Valid at:\\s*(\\d{1,2}:\\d{2} [AP]M) ([A-Z]{3}) ([A-Za-z]+ \\d{1,2}, \\d{4})");
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("h:mm a MMMM d, uuuu",Locale.US);
    private static final Map<String,ZoneOffset> OFFSETS = Map.of("UTC",ZoneOffset.UTC,"GMT",ZoneOffset.UTC,
            "AST",ZoneOffset.ofHours(-4),"EDT",ZoneOffset.ofHours(-4),"EST",ZoneOffset.ofHours(-5),
            "CDT",ZoneOffset.ofHours(-5),"CST",ZoneOffset.ofHours(-6),"PDT",ZoneOffset.ofHours(-7),
            "PST",ZoneOffset.ofHours(-8),"HST",ZoneOffset.ofHours(-10));
    record Position(Instant at,double longitude,double latitude) {}
    record Track(Position observed,List<Position> forecast) {}

    private NhcGeometry() {}

    static Track track(byte[] raw,String storm,String revision) throws IOException {
        var document = document(raw,storm,revision);
        var places = document.getElementsByTagNameNS("*","Placemark");
        var forecast = new ArrayList<Position>();
        Position observed = null;
        for (int index=0; index<places.getLength(); index++) {
            var place = (Element) places.item(index);
            var point = place.getElementsByTagNameNS("*","Point");
            if (point.getLength()==0) continue;
            var valid = VALID.matcher(text(place,"description"));
            if (!valid.find() || !OFFSETS.containsKey(valid.group(2))) throw new IOException("Missing forecast point valid time");
            var at = LocalDateTime.parse(valid.group(1)+" "+valid.group(3),TIME).toInstant(OFFSETS.get(valid.group(2)));
            var coordinate = coordinate(text((Element) point.item(0),"coordinates"));
            var position = new Position(at,coordinate[0],coordinate[1]);
            if ("#initial_point".equals(text(place,"styleUrl"))) {
                if (observed!=null) throw new IOException("Duplicate initial forecast position");
                observed = position;
            } else {
                if (forecast.size()>=20 || !forecast.isEmpty() && !at.isAfter(forecast.getLast().at())) throw new IOException("Invalid forecast time order");
                forecast.add(position);
            }
        }
        if (observed==null || !forecast.isEmpty() && !forecast.getFirst().at().isAfter(observed.at())) {
            throw new IOException("Invalid advisory initial position");
        }
        return new Track(observed,List.copyOf(forecast));
    }

    static IntelligenceEvent.Shape cone(byte[] raw,String storm,String revision,ObjectMapper json,SpatialGeometry spatial)
            throws IOException {
        var document = document(raw,storm,revision);
        var polygons = document.getElementsByTagNameNS("*","Polygon");
        if (polygons.getLength()<1 || polygons.getLength()>10) throw new IOException("Unexpected cone polygon count");
        var parts = json.createArrayNode();
        for (int index=0; index<polygons.getLength(); index++) {
            var polygon = (Element) polygons.item(index);
            var rings = parts.addArray();
            addRings(rings,polygon.getElementsByTagNameNS("*","outerBoundaryIs"),1);
            addRings(rings,polygon.getElementsByTagNameNS("*","innerBoundaryIs"),10);
        }
        var shape = polygons.getLength()==1 ? new IntelligenceEvent.Shape("Polygon",parts.get(0))
                : new IntelligenceEvent.Shape("MultiPolygon",parts);
        spatial.read(shape);
        return shape;
    }

    private static void addRings(ArrayNode output,NodeList boundaries,int limit) throws IOException {
        if (boundaries.getLength()>limit) throw new IOException("Cone boundary limit exceeded");
        for (int index=0; index<boundaries.getLength(); index++) {
            var ring = output.addArray();
            var coordinates = text((Element) boundaries.item(index),"coordinates").split("\\s+");
            if (coordinates.length<4 || coordinates.length>15_000) throw new IOException("Cone ring limit exceeded");
            for (var item : coordinates) {
                var xy = coordinate(item);
                ring.addArray().add(xy[0]).add(xy[1]);
            }
        }
    }

    private static double[] coordinate(String text) throws IOException {
        var fields = text.strip().split(",");
        if (fields.length<2 || fields.length>3) throw new IOException("Invalid cyclone coordinate");
        double longitude = Double.parseDouble(fields[0]), latitude = Double.parseDouble(fields[1]);
        if (!Double.isFinite(longitude) || Math.abs(longitude)>180 || !Double.isFinite(latitude) || Math.abs(latitude)>90) {
            throw new IOException("Cyclone coordinate outside WGS84");
        }
        return new double[]{longitude,latitude};
    }

    private static String text(Element node,String field) {
        var nodes = node.getElementsByTagNameNS("*",field);
        return nodes.getLength()==0 ? "" : nodes.item(0).getTextContent().strip();
    }

    private static Element document(byte[] raw,String storm,String revision) throws IOException {
        byte[] kml = null;
        try (var zip = new ZipInputStream(new ByteArrayInputStream(raw))) {
            int seen = 0, expanded = 0;
            for (var entry=zip.getNextEntry(); entry!=null; entry=zip.getNextEntry()) {
                if (++seen>32) throw new IOException("Too many cyclone archive entries");
                byte[] body = zip.readNBytes(KML_LIMIT-expanded+1);
                expanded += body.length;
                if (expanded>KML_LIMIT) throw new IOException("Cyclone archive exceeds its expanded bound");
                if (entry.getName().toLowerCase(Locale.ROOT).endsWith(".kml")) {
                    if (kml!=null || !entry.getName().toLowerCase(Locale.ROOT).startsWith(storm+"_")) {
                        throw new IOException("Unexpected cyclone archive entry");
                    }
                    kml = body;
                }
            }
        }
        if (kml==null) throw new IOException("Missing cyclone KML");
        try {
            var factory = DocumentBuilderFactory.newNSInstance();
            factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING,true);
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl",true);
            factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD,"");
            factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA,"");
            factory.setXIncludeAware(false);
            factory.setExpandEntityReferences(false);
            var root = factory.newDocumentBuilder().parse(new ByteArrayInputStream(kml)).getDocumentElement();
            String title = text(root,"name");
            String expected = revision.replaceFirst("^0+(?!$)","");
            if (!Pattern.compile("\\(Advisory #0*"+Pattern.quote(expected)+"\\)",Pattern.CASE_INSENSITIVE).matcher(title).find()) {
                throw new IOException("Cyclone revision mismatch");
            }
            return root;
        } catch (javax.xml.parsers.ParserConfigurationException | org.xml.sax.SAXException error) {
            throw new IOException("Malformed cyclone KML",error);
        }
    }
}
