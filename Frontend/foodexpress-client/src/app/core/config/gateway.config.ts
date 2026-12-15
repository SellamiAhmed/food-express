import { InjectionToken } from "@angular/core";

export interface GatewayConfig {
  apiGatewayUrl: string;
  keycloakUrl: string;
  keycloakRealm: string;
  keycloakClientId: string;
  authRegisterPath: string;
  userFallbackRegisterPath: string;
}

function readOptionalEnv(key: string): string | undefined {
  try {
    const metaEnv = (
      import.meta as unknown as { env?: Record<string, string | undefined> }
    ).env;
    if (metaEnv && typeof metaEnv[key] === "string" && metaEnv[key]?.trim()) {
      return metaEnv[key]!.trim();
    }
    const globalEnv = (
      globalThis as unknown as {
        __FOODEXPRESS_ENV__?: Record<string, string | undefined>;
      }
    ).__FOODEXPRESS_ENV__;
    if (
      globalEnv &&
      typeof globalEnv[key] === "string" &&
      globalEnv[key]?.trim()
    ) {
      return globalEnv[key]!.trim();
    }
  } catch {
    // Ignore unsupported runtime env lookups
  }
  return undefined;
}

export const DEFAULT_GATEWAY_CONFIG: GatewayConfig = {
  apiGatewayUrl:
    readOptionalEnv("VITE_GATEWAY_URL") ??
    readOptionalEnv("FOODEXPRESS_GATEWAY_URL") ??
    "http://localhost:8096",
  keycloakUrl:
    readOptionalEnv("VITE_KEYCLOAK_URL") ??
    readOptionalEnv("FOODEXPRESS_KEYCLOAK_URL") ??
    "http://localhost:8090",
  keycloakRealm:
    readOptionalEnv("VITE_KEYCLOAK_REALM") ??
    readOptionalEnv("FOODEXPRESS_KEYCLOAK_REALM") ??
    "foodexpress",
  keycloakClientId:
    readOptionalEnv("VITE_KEYCLOAK_CLIENT_ID") ??
    readOptionalEnv("FOODEXPRESS_KEYCLOAK_CLIENT_ID") ??
    "foodexpress-client",
  authRegisterPath: "/api/User/register",
  userFallbackRegisterPath: "/api/User/register",
};

export const GATEWAY_CONFIG = new InjectionToken<GatewayConfig>(
  "FOODEXPRESS_GATEWAY_CONFIG",
  {
    providedIn: "root",
    factory: () => DEFAULT_GATEWAY_CONFIG,
  },
);

export function buildKeycloakTokenUrl(
  keycloakUrl: string,
  realm: string,
): string {
  const base = keycloakUrl.trim().replace(/\/+$/, "");
  const cleanRealm = realm.trim().replace(/^\/+|\/+$/g, "");
  return `${base}/realms/${cleanRealm}/protocol/openid-connect/token`;
}

export function buildKeycloakLogoutUrl(
  keycloakUrl: string,
  realm: string,
): string {
  const base = keycloakUrl.trim().replace(/\/+$/, "");
  const cleanRealm = realm.trim().replace(/^\/+|\/+$/g, "");
  return `${base}/realms/${cleanRealm}/protocol/openid-connect/logout`;
}
