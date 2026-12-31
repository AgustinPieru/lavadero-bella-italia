-- CreateTable
CREATE TABLE "jornada_operarios" (
    "id" SERIAL NOT NULL,
    "fecha" DATE NOT NULL,
    "nombre" TEXT NOT NULL,
    "hora_ingreso" TEXT,
    "hora_salida" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "jornada_operarios_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "jornada_operarios_fecha_nombre_key" ON "jornada_operarios"("fecha", "nombre");
CREATE INDEX "jornada_operarios_fecha_idx" ON "jornada_operarios"("fecha");

-- Pasar lo ya cargado en jornadas_diarias (un horario por día para todos los operarios)
INSERT INTO "jornada_operarios" ("fecha", "nombre", "hora_ingreso", "hora_salida")
SELECT DISTINCT j."fecha", o.nombre, j."hora_ingreso", j."hora_salida"
FROM "jornadas_diarias" j, unnest(j."operarios") AS o(nombre)
WHERE btrim(o.nombre) <> ''
ON CONFLICT DO NOTHING;

-- DropTable
DROP TABLE "jornadas_diarias";
