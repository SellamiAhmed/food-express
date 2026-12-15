export interface LoginRequest {
  username: string;
  password: string;
}

export interface RegisterRequest {
  username: string;
  nom: string;
  prenom: string;
  email: string;
  telephone: string;
  adresse: string;
  password: string;
}

export interface KeycloakTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  refresh_expires_in?: number;
  token_type?: string;
  scope?: string;
}

export interface DecodedJwtClaims {
  sub?: string;
  preferred_username?: string;
  email?: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  clientId?: number;
  userId?: number;
  exp?: number;
  iat?: number;
  realm_access?: {
    roles?: string[];
  };
  resource_access?: Record<string, { roles?: string[] }>;
}

export interface AuthUser {
  subject: string;
  clientId: number | null;
  username: string;
  email: string;
  nom: string;
  prenom: string;
  fullName: string;
  expiresAt: number | null;
}
