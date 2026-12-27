-- CreateEnum
CREATE TYPE "OrigenEgreso" AS ENUM ('LIBRO_IVA', 'CAJA', 'CAJA_EST');

-- CreateTable
CREATE TABLE "imputaciones" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "imputaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "egresos" (
    "id" SERIAL NOT NULL,
    "fecha" DATE NOT NULL,
    "proveedor" TEXT NOT NULL,
    "origen" "OrigenEgreso" NOT NULL,
    "imputacion_id" INTEGER NOT NULL,
    "monto" DOUBLE PRECISION NOT NULL,
    "descripcion" TEXT,
    "medio_pago" "MedioPago",
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "egresos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mano_de_obra" (
    "id" SERIAL NOT NULL,
    "periodo" TEXT NOT NULL,
    "dotacion" TEXT NOT NULL,
    "sueldo_neto" DOUBLE PRECISION NOT NULL,
    "cargas_sociales" DOUBLE PRECISION NOT NULL,
    "adicionales" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "fecha_pago" DATE NOT NULL,
    "medio_pago" "MedioPago" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mano_de_obra_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "imputaciones_nombre_key" ON "imputaciones"("nombre");
CREATE INDEX "egresos_fecha_idx" ON "egresos"("fecha");
CREATE UNIQUE INDEX "mano_de_obra_periodo_key" ON "mano_de_obra"("periodo");
CREATE INDEX "mano_de_obra_fecha_pago_idx" ON "mano_de_obra"("fecha_pago");

-- AddForeignKey
ALTER TABLE "egresos" ADD CONSTRAINT "egresos_imputacion_id_fkey" FOREIGN KEY ("imputacion_id") REFERENCES "imputaciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Catálogo inicial: las columnas de la planilla de imputación de egresos.
INSERT INTO "imputaciones" ("nombre", "orden") VALUES
  ('Insumos Lavadero', 1),
  ('Gtos p/Personal', 2),
  ('Mant y Rep', 3),
  ('Gtos adm', 4),
  ('Energ. Eléctrica', 5),
  ('Instalaciones', 6);

-- Los gastos ya cargados pasan a egresos (sin proveedor, origen CAJA):
--   INSUMOS → Insumos Lavadero · SUELDOS → Gtos p/Personal ·
--   IMPUESTOS / SERVICIOS / OTRO → Gtos adm
INSERT INTO "egresos" ("fecha", "proveedor", "origen", "imputacion_id", "monto", "descripcion", "medio_pago", "created_at")
SELECT g."fecha", 'Sin especificar', 'CAJA',
  (SELECT i."id" FROM "imputaciones" i WHERE i."nombre" = CASE g."categoria"
     WHEN 'INSUMOS' THEN 'Insumos Lavadero'
     WHEN 'SUELDOS' THEN 'Gtos p/Personal'
     ELSE 'Gtos adm' END),
  g."monto", g."descripcion", g."medio_pago", g."created_at"
FROM "gastos" g;

-- DropTable
DROP TABLE "gastos";

-- DropEnum
DROP TYPE "CategoriaGasto";
