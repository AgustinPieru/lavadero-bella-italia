-- CreateTable
CREATE TABLE "jornadas_diarias" (
    "id" SERIAL NOT NULL,
    "fecha" DATE NOT NULL,
    "hora_ingreso" TEXT,
    "hora_salida" TEXT,
    "responsable" TEXT,
    "operarios" TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "jornadas_diarias_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "jornadas_diarias_fecha_key" ON "jornadas_diarias"("fecha");
