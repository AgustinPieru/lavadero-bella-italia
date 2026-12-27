-- CreateEnum
CREATE TYPE "CanalFiscal" AS ENUM ('EFECTIVO', 'MONOTRIBUTO', 'RESP_INSCRIPTO');

-- CreateEnum
CREATE TYPE "CondicionFiscal" AS ENUM ('MONOTRIBUTO', 'RESP_INSCRIPTO');

-- CreateTable
CREATE TABLE "emisores" (
    "id" SERIAL NOT NULL,
    "condicion" "CondicionFiscal" NOT NULL,
    "nombre" TEXT NOT NULL,
    "cuit" TEXT NOT NULL,
    "punto_venta" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "emisores_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "emisores_condicion_key" ON "emisores"("condicion");

-- AlterTable
ALTER TABLE "turnos" ADD COLUMN "numero_orden" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "turnos_numero_orden_key" ON "turnos"("numero_orden");

-- AlterTable
ALTER TABLE "facturas" ADD COLUMN "canal" "CanalFiscal" NOT NULL DEFAULT 'EFECTIVO',
ADD COLUMN "emisor_id" INTEGER;

-- Backfill del canal en facturas ya existentes, con la misma regla que
-- lib/fiscal.ts: sin comprobante → EFECTIVO; empresa → RESP_INSCRIPTO;
-- el resto (transferencia o cuenta corriente de un particular) → MONOTRIBUTO,
-- salvo cobro en efectivo/contado.
UPDATE "facturas" f SET "canal" = CASE
  WHEN f."facturar" = false THEN 'EFECTIVO'::"CanalFiscal"
  WHEN c."es_empresa" = true THEN 'RESP_INSCRIPTO'::"CanalFiscal"
  WHEN f."forma_pago" IN ('TRANSFERENCIA', 'CUENTA_CORRIENTE') THEN 'MONOTRIBUTO'::"CanalFiscal"
  ELSE 'EFECTIVO'::"CanalFiscal"
END
FROM "clientes" c WHERE c."id" = f."cliente_id";

-- AddForeignKey
ALTER TABLE "facturas" ADD CONSTRAINT "facturas_emisor_id_fkey" FOREIGN KEY ("emisor_id") REFERENCES "emisores"("id") ON DELETE SET NULL ON UPDATE CASCADE;
