-- Session access code of each ficha-evaluation assignment (NULL: turned off),
-- and the one in force when a result was sent, to fetch its report later
ALTER TABLE "Asignacion" ADD COLUMN "codigoAcceso" TEXT;
ALTER TABLE "Resultado" ADD COLUMN "codigoAcceso" TEXT;

-- Existing assignments get a code too: 6 characters without the confusable 0 O 1 I L
UPDATE "Asignacion" a SET "codigoAcceso" = (
  SELECT string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + get_byte(r.b, i) % 31, 1), '' ORDER BY i)
  FROM (
    SELECT decode(replace(gen_random_uuid()::text, '-', ''), 'hex') AS b
    WHERE a."id" IS NOT NULL
  ) r, generate_series(0, 5) AS i
);
