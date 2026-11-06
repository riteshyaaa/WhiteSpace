CREATE FUNCTION pg_temp.try_room_json(input TEXT) RETURNS JSONB
LANGUAGE plpgsql AS $$
BEGIN
    RETURN input::JSONB;
EXCEPTION WHEN OTHERS THEN
    RETURN NULL;
END;
$$;

WITH legacy AS (
    SELECT
        "Chat"."roomId",
        "Chat"."userId",
        "Chat"."createdAt",
        pg_temp.try_room_json("Chat"."message")->'shape' AS shape,
        gen_random_uuid()::TEXT AS id
    FROM "Chat"
), valid AS (
    SELECT * FROM legacy
    WHERE shape IS NOT NULL
      AND shape->>'type' IN ('rect', 'circle')
), converted AS (
    SELECT
        id,
        "roomId",
        "userId",
        "createdAt",
        CASE WHEN shape->>'type' = 'circle' THEN 'ELLIPSE'::"ShapeType" ELSE 'RECT'::"ShapeType" END AS shape_type,
        CASE WHEN shape->>'type' = 'circle' THEN
            jsonb_build_object(
                'id', id,
                'type', 'ellipse',
                'x', (shape->>'centerX')::NUMERIC - (shape->>'radius')::NUMERIC,
                'y', (shape->>'centerY')::NUMERIC - (shape->>'radius')::NUMERIC,
                'width', (shape->>'radius')::NUMERIC * 2,
                'height', (shape->>'radius')::NUMERIC * 2,
                'style', jsonb_build_object('stroke', '#ffffff', 'fill', NULL, 'strokeWidth', 2)
            )
        ELSE
            jsonb_build_object(
                'id', id,
                'type', 'rect',
                'x', shape->'x',
                'y', shape->'y',
                'width', shape->'width',
                'height', shape->'height',
                'style', jsonb_build_object('stroke', '#ffffff', 'fill', NULL, 'strokeWidth', 2)
            )
        END AS data
    FROM valid
    WHERE
      (shape->>'type' = 'rect'
        AND jsonb_typeof(shape->'x') = 'number'
        AND jsonb_typeof(shape->'y') = 'number'
        AND jsonb_typeof(shape->'width') = 'number'
        AND jsonb_typeof(shape->'height') = 'number')
      OR
      (shape->>'type' = 'circle'
        AND jsonb_typeof(shape->'centerX') = 'number'
        AND jsonb_typeof(shape->'centerY') = 'number'
        AND jsonb_typeof(shape->'radius') = 'number')
)
INSERT INTO "RoomShape" ("id", "roomId", "createdById", "type", "data", "createdAt", "updatedAt")
SELECT id, "roomId", "userId", shape_type, data, "createdAt", "createdAt"
FROM converted;
