// Configuración de la integración con ARCA (ex-AFIP) — Web Service de
// Factura Electrónica (WSFEv1) + Web Service de Autenticación (WSAA).
//
// Hay DOS emisores (socios) con CUIL/CUIT distintos: el monotributista y el
// responsable inscripto (ver modelo Emisor). Cada uno tiene su propio
// certificado digital y su propio punto de venta. El CUIT y el punto de venta
// se cargan en la tabla `emisores` (pantalla Facturación → Emisores); las
// rutas del certificado y la clave privada van por variable de entorno:
//
//   ARCA_CERT_PATH_MONOTRIBUTO / ARCA_KEY_PATH_MONOTRIBUTO
//   ARCA_CERT_PATH_RESP_INSCRIPTO / ARCA_KEY_PATH_RESP_INSCRIPTO
//
// Nada se activa solo: mientras falte cualquiera de esos datos,
// isArcaConfigurado() da false y se corta con un error claro ANTES de
// intentar una llamada real a ARCA.
//
// Para activar un emisor:
//   1. Gestionar en ARCA (con Clave Fiscal del socio) un certificado digital
//      autorizado para el servicio "wsfe".
//   2. Guardar .crt y .key en apps/backend/certs/ (carpeta gitignoreada).
//   3. Completar las variables de entorno de arriba y cargar CUIT/punto de
//      venta del emisor en la app.
//   4. Para probar primero en homologación dejar ARCA_ENV=homologacion — ahí
//      ARCA da certificados de prueba aparte.

export type ArcaEnv = 'homologacion' | 'produccion';
export type CondicionEmisor = 'MONOTRIBUTO' | 'RESP_INSCRIPTO';

export const arcaConfig = {
  env: (process.env.ARCA_ENV as ArcaEnv) || 'homologacion',
};

export interface ArcaCredenciales {
  condicion: CondicionEmisor;
  cuit: string;
  puntoVenta: number;
  certPath: string;
  keyPath: string;
}

export function getArcaCredenciales(
  condicion: CondicionEmisor,
  emisor: { cuit: string; puntoVenta: number | null }
): ArcaCredenciales {
  return {
    condicion,
    cuit: emisor.cuit.replace(/-/g, ''),
    puntoVenta: emisor.puntoVenta ?? 0,
    certPath: process.env[`ARCA_CERT_PATH_${condicion}`] || '',
    keyPath: process.env[`ARCA_KEY_PATH_${condicion}`] || '',
  };
}

export function isArcaConfigurado(c: ArcaCredenciales): boolean {
  return !!(c.cuit && c.certPath && c.keyPath && c.puntoVenta);
}

// URLs oficiales — ver "Manual para el desarrollador V.4.7" (WSFEv1) y
// "Especificación Técnica WSAA", ambos en arca.gob.ar/afip.gob.ar.
export const ARCA_URLS = {
  homologacion: {
    wsaa: 'https://wsaahomo.afip.gov.ar/ws/services/LoginCms',
    wsfev1: 'https://wswhomo.afip.gov.ar/wsfev1/service.asmx',
  },
  produccion: {
    wsaa: 'https://wsaa.afip.gov.ar/ws/services/LoginCms',
    wsfev1: 'https://servicios1.afip.gov.ar/wsfev1/service.asmx',
  },
} as const;

export function getArcaUrls() {
  return ARCA_URLS[arcaConfig.env];
}
