import { HttpClient, HttpHeaders, HttpParams } from "@angular/common/http";
import { Injectable, computed, inject, signal } from "@angular/core";
import { toObservable } from "@angular/core/rxjs-interop";
import { Router } from "@angular/router";
import { Observable, catchError, map, of, switchMap, throwError } from "rxjs";
import {
  GATEWAY_CONFIG,
  buildKeycloakLogoutUrl,
  buildKeycloakTokenUrl,
} from "../config/gateway.config";
import { normalizeHttpError } from "../interceptors/api-auth-error.interceptor";
import {
  AuthUser,
  DecodedJwtClaims,
  KeycloakTokenResponse,
  LoginRequest,
  RegisterRequest,
} from "../models/auth.models";
import {
  ApiErrorNormalized,
  StatutUtilisateur,
  UserRole,
  UtilisateurDto,
} from "../models/foodexpress.models";
import { SessionStore } from "./session.store";
import { ToastService } from "./toast.service";

const KEYCLOAK_INTERNAL_ROLES = new Set([
  "OFFLINE_ACCESS",
  "UMA_AUTHORIZATION",
]);

function extractAddressLabel(item: unknown): string {
  if (typeof item === "string") {
    return item.trim();
  }
  if (item && typeof item === "object") {
    const record = item as Record<string, unknown>;
    const direct =
      record["adresse"] ??
      record["address"] ??
      record["LienMaps"] ??
      record["lienMaps"];
    if (typeof direct === "string" && direct.trim()) {
      return direct.trim();
    }

    const rawRue = record["Rue"] ?? record["rue"];
    const rawVille = record["Ville"] ?? record["ville"];
    const rue = typeof rawRue === "string" ? rawRue.trim() : "";
    const ville = typeof rawVille === "string" ? rawVille.trim() : "";
    return [rue, ville].filter(Boolean).join(", ");
  }
  return "";
}

export function decodeJwtClaims(token: string): DecodedJwtClaims | null {
  const trimmed = token.trim();
  if (!trimmed) return null;
  const parts = trimmed.split(".");
  if (parts.length < 2) return null;

  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as DecodedJwtClaims;
  } catch {
    return null;
  }
}

export function mapBackendUserDto(
  raw: Record<string, unknown>,
  fallbackClaims?: DecodedJwtClaims | null,
): UtilisateurDto {
  const numericId =
    typeof raw["iduser"] === "number"
      ? raw["iduser"]
      : typeof raw["clientId"] === "number"
        ? raw["clientId"]
        : typeof raw["id"] === "number"
          ? raw["id"]
          : Number(raw["iduser"] ?? raw["clientId"] ?? raw["id"] ?? 0);

  const nom =
    (typeof raw["nom"] === "string" && raw["nom"]) ||
    (typeof raw["Nom"] === "string" && raw["Nom"]) ||
    (typeof raw["lastName"] === "string" && raw["lastName"]) ||
    fallbackClaims?.family_name ||
    fallbackClaims?.name ||
    "";

  const prenom =
    (typeof raw["prenom"] === "string" && raw["prenom"]) ||
    (typeof raw["Prenom"] === "string" && raw["Prenom"]) ||
    (typeof raw["firstName"] === "string" && raw["firstName"]) ||
    fallbackClaims?.given_name ||
    "";

  const adresseSingle =
    (typeof raw["adresse"] === "string" && raw["adresse"]) ||
    (typeof raw["address"] === "string" && raw["address"]) ||
    "";

  const adressesArr = Array.isArray(raw["adresses"])
    ? raw["adresses"]
        .map(extractAddressLabel)
        .filter((label): label is string => label.length > 0)
    : adresseSingle
      ? [adresseSingle]
      : [];

  const rawStatut =
    typeof raw["statut"] === "string" ? raw["statut"].toUpperCase() : "ACTIF";
  const statut: StatutUtilisateur = rawStatut === "BLOQUE" ? "BLOQUE" : "ACTIF";

  const rawRole =
    (typeof raw["role"] === "string" && raw["role"]) ||
    (Array.isArray(raw["roles"]) && typeof raw["roles"][0] === "string"
      ? raw["roles"][0]
      : "") ||
    "";

  return {
    id: numericId || 1,
    clientId: numericId || undefined,
    username:
      (typeof raw["username"] === "string" && raw["username"]) ||
      fallbackClaims?.preferred_username ||
      "",
    nom:
      nom ||
      (typeof raw["username"] === "string"
        ? raw["username"]
        : "FoodExpress User"),
    prenom,
    email:
      (typeof raw["email"] === "string" && raw["email"]) ||
      fallbackClaims?.email ||
      "",
    telephone:
      (typeof raw["telephone"] === "string" && raw["telephone"]) ||
      (typeof raw["phone"] === "string" && raw["phone"]) ||
      "",
    adresse: adresseSingle || adressesArr[0] || "",
    role: rawRole,
    statut,
    adresses: adressesArr,
  };
}

function deriveAppRole(roles: string[]): UserRole {
  const normalized = new Set(
    roles.map((r) =>
      r
        .trim()
        .toUpperCase()
        .replace(/^ROLE_/, ""),
    ),
  );
  if (normalized.has("ADMIN") || normalized.has("OPERATIONS")) {
    return "OPERATIONS";
  }
  if (normalized.has("RESTAURATEUR") || normalized.has("RESTAURANT")) {
    return "RESTAURANT";
  }
  if (normalized.has("LIVREUR") || normalized.has("COURIER")) {
    return "COURIER";
  }
  return "CUSTOMER";
}

@Injectable({ providedIn: "root" })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionStore);
  private readonly config = inject(GATEWAY_CONFIG);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  private readonly refreshTokenSignal = signal<string>("");
  readonly loading = signal<boolean>(false);
  readonly authError = signal<ApiErrorNormalized | null>(null);

  readonly token = computed(() => this.session.jwtToken().trim());
  readonly refreshToken = computed(() => this.refreshTokenSignal().trim());
  readonly claims = computed(() => decodeJwtClaims(this.token()));
  readonly clientId = computed(() => {
    const resolved = this.session.resolvedClientId();
    if (resolved) return resolved;
    const c = this.claims();
    const claimId = c?.clientId ?? c?.userId;
    return typeof claimId === "number" && claimId > 0 ? claimId : null;
  });

  readonly isTokenExpired = computed(() => {
    const exp = this.claims()?.exp;
    if (typeof exp !== "number") return false;
    return Math.floor(Date.now() / 1000) >= exp;
  });

  readonly isAuthenticated = computed(
    () => Boolean(this.token()) && !this.isTokenExpired(),
  );

  readonly roles = computed<string[]>(() => {
    if (!this.isAuthenticated()) return [];
    const claims = this.claims();
    const profileRole = this.session.resolvedProfile()?.role;
    if (!claims) {
      return profileRole ? [profileRole] : ["CLIENT"];
    }

    const realmRoles = Array.isArray(claims.realm_access?.roles)
      ? claims.realm_access.roles
      : [];
    const clientId = this.session.keycloakClientId();
    const clientRoles = Array.isArray(claims.resource_access?.[clientId]?.roles)
      ? claims.resource_access[clientId].roles
      : [];

    const merged = Array.from(
      new Set([
        ...realmRoles,
        ...clientRoles,
        ...(profileRole ? [profileRole] : []),
      ]),
    ).filter((role) => {
      const upper = role.trim().toUpperCase();
      return (
        Boolean(upper) &&
        !KEYCLOAK_INTERNAL_ROLES.has(upper) &&
        !upper.startsWith("DEFAULT-ROLES-")
      );
    });

    return merged.length > 0 ? merged : ["CLIENT"];
  });

  readonly activeRole = computed<UserRole>(() => deriveAppRole(this.roles()));

  readonly primaryRoleLabel = computed<string>(() => {
    const list = this.roles();
    const preferred =
      list.find((r) => /ADMIN|RESTAURATEUR|LIVREUR|CLIENT|CUSTOMER/i.test(r)) ??
      list[0];
    return preferred ?? "CLIENT";
  });

  readonly canManageCatalog = computed(() =>
    this.hasAnyRole([
      "RESTAURATEUR",
      "ROLE_RESTAURATEUR",
      "ADMIN",
      "ROLE_ADMIN",
    ]),
  );

  readonly canDispatchDeliveries = computed(() =>
    this.hasAnyRole([
      "LIVREUR",
      "ROLE_LIVREUR",
      "COURIER",
      "ADMIN",
      "ROLE_ADMIN",
    ]),
  );

  readonly user = computed<AuthUser | null>(() => {
    if (!this.isAuthenticated()) return null;
    const c = this.claims();
    const profile = this.session.resolvedProfile();
    const resolvedId = this.clientId();

    const nom = profile?.nom || c?.family_name || "";
    const prenom = profile?.prenom || c?.given_name || "";
    const fullName =
      [prenom, nom].filter(Boolean).join(" ") ||
      c?.name ||
      profile?.username ||
      c?.preferred_username ||
      profile?.email ||
      c?.email ||
      "FoodExpress User";

    return {
      subject: c?.sub || `user-${resolvedId ?? "session"}`,
      clientId: resolvedId,
      username:
        profile?.username ||
        c?.preferred_username ||
        profile?.email ||
        c?.email ||
        "user",
      email: profile?.email || c?.email || "",
      nom,
      prenom,
      fullName,
      expiresAt: typeof c?.exp === "number" ? c.exp : null,
    };
  });

  readonly isAuthenticated$ = toObservable(this.isAuthenticated);
  readonly token$ = toObservable(this.token);
  readonly user$ = toObservable(this.user);
  readonly roles$ = toObservable(this.roles);
  readonly clientId$ = toObservable(this.clientId);

  hasAnyRole(allowed: string[]): boolean {
    const normalizedUserRoles = this.roles().map((r) => r.trim().toUpperCase());
    return allowed.some((target) => {
      const upper = target.trim().toUpperCase();
      return (
        normalizedUserRoles.includes(upper) ||
        normalizedUserRoles.includes(upper.replace(/^ROLE_/, "")) ||
        normalizedUserRoles.includes(`ROLE_${upper}`)
      );
    });
  }

  login(credentials: LoginRequest): Observable<AuthUser> {
    const username = credentials.username.trim();
    const password = credentials.password;

    this.loading.set(true);
    this.authError.set(null);

    const tokenUrl = buildKeycloakTokenUrl(
      this.session.keycloakUrl(),
      this.session.keycloakRealm(),
    );
    const body = new HttpParams()
      .set("grant_type", "password")
      .set("client_id", this.session.keycloakClientId())
      .set("username", username)
      .set("password", password)
      .set("scope", "openid profile email");

    const headers = new HttpHeaders({
      "Content-Type": "application/x-www-form-urlencoded",
    });

    return this.http
      .post<KeycloakTokenResponse>(tokenUrl, body.toString(), { headers })
      .pipe(
        switchMap((res) => {
          this.applyTokens(res.access_token, res.refresh_token ?? "");
          return this.resolveCurrentUserProfile().pipe(
            catchError(() => of(null)),
            map(() => {
              const authenticatedUser = this.user();
              if (!authenticatedUser) {
                throw normalizeHttpError({
                  status: 401,
                  erreur: "Invalid Token",
                  message: "Keycloak did not return a valid access token.",
                  actionHint:
                    "Verify Keycloak client settings and try signing in again.",
                  timestamp: new Date().toISOString(),
                });
              }
              this.loading.set(false);
              this.toast.success(
                "Signed in",
                authenticatedUser.fullName || authenticatedUser.username,
              );
              return authenticatedUser;
            }),
          );
        }),
        catchError((err: unknown) => {
          this.loading.set(false);
          const normalized = normalizeHttpError(err);
          this.authError.set(normalized);
          return throwError(() => normalized);
        }),
      );
  }

  register(payload: RegisterRequest): Observable<AuthUser> {
    const cleanUsername = payload.username.trim();
    const cleanEmail = payload.email.trim();
    const cleanNom = payload.nom.trim();
    const cleanPrenom = payload.prenom.trim();
    const cleanTelephone = payload.telephone.trim();
    const cleanAdresse = payload.adresse.trim();

    this.loading.set(true);
    this.authError.set(null);

    const gatewayBase = this.session.gatewayUrl().trim().replace(/\/+$/, "");
    const registerPath =
      this.config.authRegisterPath.trim() || "/api/User/register";
    const normalizedPath = registerPath.startsWith("/")
      ? registerPath
      : `/${registerPath}`;

    const registerBody = {
      username: cleanUsername,
      nom: cleanNom,
      prenom: cleanPrenom,
      Nom: cleanNom,
      Prenom: cleanPrenom,
      email: cleanEmail,
      telephone: cleanTelephone,
      password: payload.password,
      statut: "Actif",
      adresses: cleanAdresse
        ? [{ Rue: cleanAdresse, Ville: "", LienMaps: "" }]
        : [],
    };

    return this.http
      .post<
        Partial<KeycloakTokenResponse> & Record<string, unknown>
      >(`${gatewayBase}${normalizedPath}`, registerBody)
      .pipe(
        switchMap((res) => {
          const rawId = res?.["iduser"] ?? res?.["id"];
          if (res && (typeof rawId === "number" || typeof rawId === "string")) {
            this.session.setResolvedUser(mapBackendUserDto(res, this.claims()));
          }
          if (res && typeof res.access_token === "string" && res.access_token) {
            this.applyTokens(res.access_token, res.refresh_token ?? "");
            const rawId = res?.["iduser"] ?? res?.["id"];
            if (rawId !== undefined && rawId !== null) {
              this.session.setResolvedUser(
                mapBackendUserDto(res, this.claims()),
              );
            }
            return this.resolveCurrentUserProfile().pipe(
              catchError(() => of(null)),
              map(() => {
                const authenticatedUser = this.user()!;
                this.loading.set(false);
                this.toast.success(
                  "Account created",
                  authenticatedUser.fullName || authenticatedUser.username,
                );
                return authenticatedUser;
              }),
            );
          }
          return this.login({
            username: cleanUsername,
            password: payload.password,
          });
        }),
        catchError((err: unknown) => {
          this.loading.set(false);
          const normalized = normalizeHttpError(err);
          this.authError.set(normalized);
          return throwError(() => normalized);
        }),
      );
  }
  resolveCurrentUserProfile(): Observable<UtilisateurDto | null> {
    if (!this.isAuthenticated()) {
      return of(null);
    }

    const gatewayBase = this.session.gatewayUrl().trim().replace(/\/+$/, "");
    const claims = this.claims();

    return this.http
      .get<Record<string, unknown>>(`${gatewayBase}/api/User/me`)
      .pipe(
        map((res) => {
          if (!res || typeof res !== "object") {
            return null;
          }
          const dto = mapBackendUserDto(res, claims);
          this.session.setResolvedUser(dto);
          return dto;
        }),
        catchError(() => of(null)),
      );
  }

  clearAuthError(): void {
    this.authError.set(null);
  }

  logout(redirectToLogin = true): void {
    const refresh = this.refreshToken();

    if (refresh) {
      const logoutUrl = buildKeycloakLogoutUrl(
        this.session.keycloakUrl(),
        this.session.keycloakRealm(),
      );
      const body = new HttpParams()
        .set("client_id", this.session.keycloakClientId())
        .set("refresh_token", refresh);
      const headers = new HttpHeaders({
        "Content-Type": "application/x-www-form-urlencoded",
      });

      this.http
        .post(logoutUrl, body.toString(), { headers })
        .pipe(catchError(() => of(null)))
        .subscribe();
    }

    this.session.setJwtToken("");
    this.session.closeCart();
    this.refreshTokenSignal.set("");
    this.authError.set(null);
    this.toast.info("Signed out", "Your Keycloak session has been cleared.");

    if (redirectToLogin) {
      void this.router.navigate(["/login"]);
    }
  }

  private applyTokens(accessToken: string, refreshToken: string): void {
    this.session.setJwtToken(accessToken);
    this.refreshTokenSignal.set(refreshToken);
  }
}
