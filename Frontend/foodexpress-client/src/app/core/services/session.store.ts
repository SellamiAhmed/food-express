import { Injectable, computed, inject, signal } from "@angular/core";
import { GATEWAY_CONFIG } from "../config/gateway.config";
import { UtilisateurDto } from "../models/foodexpress.models";
import { decodeJwtClaims } from "./auth.service";

const STORAGE_KEYS = {
  token: "foodexpress.jwt_token",
  clientId: "foodexpress.resolved_client_id",
  profile: "foodexpress.resolved_profile",
} as const;

function readStorage(key: string): string | null {
  try {
    return typeof localStorage !== "undefined"
      ? localStorage.getItem(key)
      : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (typeof localStorage === "undefined") return;
    if (value === null || value === "") {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

function readInitialToken(): string {
  return (readStorage(STORAGE_KEYS.token) ?? "").trim();
}

function readInitialClientId(): number | null {
  const raw = readStorage(STORAGE_KEYS.clientId);
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function readInitialProfile(): UtilisateurDto | null {
  const raw = readStorage(STORAGE_KEYS.profile);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UtilisateurDto;
  } catch {
    return null;
  }
}

function extractRolesFromToken(token: string): Set<string> {
  if (!token) return new Set();
  const claims = decodeJwtClaims(token) as Record<string, unknown> | null;
  if (!claims) return new Set();

  const found = new Set<string>();
  const addRole = (val: unknown) => {
    if (typeof val !== "string") return;
    const normalized = val
      .trim()
      .toUpperCase()
      .replace(/^ROLE_/, "");
    if (normalized) found.add(normalized);
  };

  if (Array.isArray(claims["roles"])) {
    claims["roles"].forEach(addRole);
  }
  const realmAccess = claims["realm_access"] as
    | { roles?: unknown[] }
    | undefined;
  if (realmAccess && Array.isArray(realmAccess.roles)) {
    realmAccess.roles.forEach(addRole);
  }
  const resourceAccess = claims["resource_access"] as
    | Record<string, { roles?: unknown[] }>
    | undefined;
  if (resourceAccess) {
    Object.values(resourceAccess).forEach((entry) => {
      if (entry && Array.isArray(entry.roles)) {
        entry.roles.forEach(addRole);
      }
    });
  }
  addRole(claims["role"]);

  return found;
}

@Injectable({ providedIn: "root" })
export class SessionStore {
  private readonly config = inject(GATEWAY_CONFIG);

  readonly gatewayUrl = signal<string>(this.config.apiGatewayUrl);
  readonly keycloakUrl = signal<string>(this.config.keycloakUrl);
  readonly keycloakRealm = signal<string>(this.config.keycloakRealm);
  readonly keycloakClientId = signal<string>(this.config.keycloakClientId);

  readonly jwtToken = signal<string>(readInitialToken());
  readonly resolvedClientId = signal<number | null>(readInitialClientId());
  readonly resolvedProfile = signal<UtilisateurDto | null>(
    readInitialProfile(),
  );

  readonly roles = computed<Set<string>>(() =>
    extractRolesFromToken(this.jwtToken()),
  );
  readonly isAdmin = computed<boolean>(() => {
    const r = this.roles();
    return r.has("ADMIN") || r.has("OPERATIONS");
  });
  readonly isRestaurateur = computed<boolean>(() => {
    const r = this.roles();
    return r.has("RESTAURATEUR") || r.has("RESTAURANT");
  });
  readonly isClient = computed<boolean>(() => {
    const r = this.roles();
    return (
      !this.isAdmin() &&
      !this.isRestaurateur() &&
      (r.has("CLIENT") || Boolean(this.jwtToken()))
    );
  });

  // Global slide-over drawer & inspection states
  readonly cartDrawerOpen = signal(false);
  readonly inspectedOrderId = signal<number | null>(null);
  readonly inspectedDeliveryId = signal<number | null>(null);

  setJwtToken(token: string): void {
    const cleaned = token.trim();
    this.jwtToken.set(cleaned);
    writeStorage(STORAGE_KEYS.token, cleaned || null);

    // Always clear prior resolved user state on token change;
    // resolveCurrentUserProfile() will populate the new user's profile.
    this.setResolvedUser(null);
    this.inspectedOrderId.set(null);
    this.inspectedDeliveryId.set(null);
  }

  setResolvedUser(profile: UtilisateurDto | null): void {
    this.resolvedProfile.set(profile);
    const id = profile?.clientId ?? profile?.id ?? null;
    const validId = typeof id === "number" && id > 0 ? id : null;
    this.resolvedClientId.set(validId);

    writeStorage(
      STORAGE_KEYS.profile,
      profile ? JSON.stringify(profile) : null,
    );
    writeStorage(
      STORAGE_KEYS.clientId,
      validId !== null ? String(validId) : null,
    );
  }

  isGatewayRequest(requestUrl: string): boolean {
    const gatewayBase = this.gatewayUrl().trim().replace(/\/+$/, "");
    if (!requestUrl) return false;
    return (
      requestUrl.startsWith(gatewayBase) ||
      requestUrl.startsWith("/api/") ||
      requestUrl.startsWith("/restaurants") ||
      requestUrl.startsWith("/produits") ||
      requestUrl.startsWith("/commandes") ||
      requestUrl.startsWith("/paiements") ||
      requestUrl.startsWith("/livraisons") ||
      requestUrl.startsWith("/utilisateurs") ||
      requestUrl.startsWith("/users") ||
      requestUrl.startsWith("/auth")
    );
  }

  openCart(): void {
    this.cartDrawerOpen.set(true);
  }

  closeCart(): void {
    this.cartDrawerOpen.set(false);
  }

  inspectOrder(id: number | null): void {
    this.inspectedOrderId.set(id);
  }

  inspectDelivery(id: number | null): void {
    this.inspectedDeliveryId.set(id);
  }
}
