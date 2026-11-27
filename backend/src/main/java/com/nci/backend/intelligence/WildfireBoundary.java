package com.nci.backend.intelligence;

import org.locationtech.jts.algorithm.Orientation;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.operation.valid.IsValidOp;
import org.locationtech.jts.operation.valid.TopologyValidationError;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ArrayNode;

/** Removes only exact backtracks, duplicate adjacent vertices and collinear rings. The result must preserve signed area. */
class WildfireBoundary {
    record Result(Geometry geometry, IntelligenceEvent.Shape shape, String method) {}
    static class Rejected extends IllegalArgumentException {
        Rejected(String reason) { super(reason); }
    }

    private final ObjectMapper json;
    private final SpatialGeometry spatial;

    WildfireBoundary(ObjectMapper json, SpatialGeometry spatial) {
        this.json = json;
        this.spatial = spatial;
    }

    Result normalize(JsonNode value) {
        var type = value.path("type").asText();
        if (!"Polygon".equals(type) && !"MultiPolygon".equals(type)) throw new Rejected("NO_POLYGON");
        var source = new IntelligenceEvent.Shape(type, value.path("coordinates"));
        Geometry original;
        try { original = spatial.wildfireBoundary(source); }
        catch (IllegalArgumentException invalid) {
            throw new Rejected("Geometry bound".equals(invalid.getMessage()) ? "COMPONENT_LIMIT" : "COORDINATE_OR_RING_LIMIT");
        }
        var polygons = type.equals("MultiPolygon") ? source.coordinates() : json.createArrayNode().add(source.coordinates());
        for (var polygon : polygons) for (var ring : polygon) for (var vertex : ring) {
            if (vertex.size() != 2) throw new Rejected("UNSUPPORTED_COORDINATE_DIMENSION");
        }
        var error = new IsValidOp(original).getValidationError();
        if (error == null && !original.isEmpty()) return new Result(original, source, "VALIDATED_SOURCE");
        if (error == null) throw new Rejected("EMPTY_GEOMETRY");
        if (error.getErrorType() == TopologyValidationError.SELF_INTERSECTION
            || error.getErrorType() == TopologyValidationError.RING_SELF_INTERSECTION
            || error.getErrorType() == TopologyValidationError.TOO_FEW_POINTS) {
            var cleaned = json.createArrayNode();
            int[] removed = {0};
            if (type.equals("Polygon")) cleaned = cleanPolygon(source.coordinates(), removed);
            else for (var polygon : source.coordinates()) {
                var candidate = cleanPolygon(polygon, removed);
                if (candidate != null) cleaned.add(candidate);
            }
            if (cleaned != null && !cleaned.equals(source.coordinates())) {
                try {
                    var candidate = new IntelligenceEvent.Shape(type, cleaned);
                    var repaired = spatial.wildfireBoundary(candidate);
                    var scale = Math.max(original.getArea(), repaired.getArea());
                    if (!repaired.isEmpty() && scale > 0 && Math.abs(original.getArea() - repaired.getArea()) <= scale * 1e-9
                        && new IsValidOp(repaired).isValid()) {
                        return new Result(repaired, candidate, removed[0] == 0
                            ? "EXACT_ZERO_WIDTH_BACKTRACK_REMOVED" : "EXACT_COLLINEAR_RINGS_REMOVED");
                    }
                } catch (IllegalArgumentException stillInvalid) {
                    // Preserve the original source diagnostic when repair does not satisfy topology and area guards.
                }
            }
        }
        throw new Rejected(switch (error.getErrorType()) {
            case TopologyValidationError.SELF_INTERSECTION, TopologyValidationError.RING_SELF_INTERSECTION -> "SELF_INTERSECTION";
            case TopologyValidationError.NESTED_SHELLS -> "NESTED_SHELLS";
            case TopologyValidationError.HOLE_OUTSIDE_SHELL, TopologyValidationError.NESTED_HOLES -> "INVALID_HOLE";
            case TopologyValidationError.DISCONNECTED_INTERIOR -> "DISCONNECTED_INTERIOR";
            case TopologyValidationError.TOO_FEW_POINTS -> "COLLAPSED_COMPONENT";
            default -> "INVALID_TOPOLOGY";
        });
    }

    private ArrayNode cleanPolygon(JsonNode polygon, int[] removed) {
        if (polygon.size() == 1 && collinear(polygon.get(0))) {
            removed[0]++;
            return null;
        }
        var result = json.createArrayNode();
        for (int index=0; index<polygon.size(); index++) {
            var ring = polygon.get(index);
            if (index != 0 && collinear(ring)) {
                removed[0]++;
                continue;
            }
            var cleaned = json.createArrayNode();
            for (var vertex : ring) {
                int length = cleaned.size();
                if (length > 0 && samePosition(cleaned.get(length - 1), vertex)) continue;
                if (length > 1 && samePosition(cleaned.get(length - 2), vertex)) cleaned.remove(length - 1);
                else cleaned.add(vertex);
            }
            result.add(cleaned);
        }
        return result;
    }

    private boolean collinear(JsonNode ring) {
        var anchor = coordinate(ring.get(0));
        Coordinate second = null;
        for (var vertex : ring) {
            var point = coordinate(vertex);
            // Raw longitude comparison avoids treating an antimeridian-spanning ring as a straight line.
            if (Math.abs(point.x - anchor.x) >= 180) return false;
            if (anchor.equals2D(point)) continue;
            if (second == null) second = point;
            else if (Orientation.index(anchor, second, point) != Orientation.COLLINEAR) return false;
        }
        return true;
    }

    private Coordinate coordinate(JsonNode vertex) { return new Coordinate(vertex.get(0).asDouble(), vertex.get(1).asDouble()); }

    private boolean samePosition(JsonNode a, JsonNode b) {
        return a.get(0).asDouble() == b.get(0).asDouble() && a.get(1).asDouble() == b.get(1).asDouble();
    }
}
