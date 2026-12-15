import {
  HttpContextToken,
  HttpErrorResponse,
  HttpInterceptorFn,
} from "@angular/common/http";
import { inject } from "@angular/core";
import { catchError, throwError } from "rxjs";
import { ApiErrorNormalized } from "../models/foodexpress.models";
import { SessionStore } from "../services/session.store";
import { ToastService } from "../services/toast.service";

export const SILENT_404_LOOKUP = new HttpContextToken<boolean>(() => false);

export function normalizeHttpError(
  err: unknown,
  requestUrl = "",
): ApiErrorNormalized {
  const timestamp = new Date().toISOString();

  if (
    err &&
    typeof err === "object" &&
    "erreur" in err &&
    "actionHint" in err &&
    "status" in err
  ) {
    return err as ApiErrorNormalized;
  }

  if (err instanceof HttpErrorResponse) {
    const url = (requestUrl || err.url || "").toLowerCase();
    const isPaymentEndpoint = url.includes("/paiements");
    const body = (
      err.error && typeof err.error === "object" ? err.error : {}
    ) as Record<string, unknown>;
    const status = typeof body.status === "number" ? body.status : err.status;
    const rawErreur =
      (typeof body.erreur === "string" && body.erreur) ||
      (typeof body.error === "string" && body.error) ||
      err.statusText ||
      "Gateway Error";
    const rawMessage =
      (typeof body.error_description === "string" && body.error_description) ||
      (typeof body.message === "string" && body.message) ||
      (typeof err.error === "string" && err.error) ||
      err.message ||
      "Unexpected error communicating with FoodExpress services.";

    if (status === 409) {
      return {
        status: 409,
        erreur: isPaymentEndpoint
          ? "Paiement déjà enregistré"
          : rawErreur || "Conflict",
        message: isPaymentEndpoint
          ? "Un paiement existe déjà pour cette commande"
          : rawMessage,
        actionHint: isPaymentEndpoint
          ? "Consultez le paiement existant sur cette commande ou dans le registre /payments."
          : "Inspect the existing resource before retrying.",
        timestamp,
      };
    }

    if (status === 422) {
      return {
        status: 422,
        erreur: isPaymentEndpoint
          ? "Données de paiement invalides"
          : rawErreur || "Unprocessable Entity",
        message: isPaymentEndpoint
          ? "Montant ou données de paiement invalides"
          : rawMessage,
        actionHint: isPaymentEndpoint
          ? "Vérifiez commandeId, clientId, un montant > 0 et un type valide."
          : "Verify client status (ACTIF), product availability (disponibilite = true), and order line quantities.",
        timestamp,
      };
    }

    if (status === 404) {
      return {
        status: 404,
        erreur: isPaymentEndpoint
          ? "Commande introuvable"
          : rawErreur || "Resource Not Found",
        message: isPaymentEndpoint ? "Commande introuvable" : rawMessage,
        actionHint: isPaymentEndpoint
          ? "Vérifiez que la commande existe dans commande-service avant de créer un paiement."
          : "The requested restaurant, product, or order does not exist on the gateway.",
        timestamp,
      };
    }

    if (status === 503 || status === 0) {
      return {
        status: status === 0 ? 503 : status,
        erreur:
          status === 0
            ? "Gateway Unreachable"
            : isPaymentEndpoint
              ? "Service Commande indisponible"
              : rawErreur || "Service Unavailable",
        message:
          status === 0
            ? "Could not reach API Gateway or Keycloak. Verify backend services are running and CORS is enabled."
            : isPaymentEndpoint
              ? "Service Commande indisponible"
              : rawMessage,
        actionHint:
          "Verify API Gateway (http://localhost:8096) availability and retry.",
        timestamp,
      };
    }

    if (status === 401) {
      return {
        status: 401,
        erreur: rawErreur || "Unauthorized",
        message:
          rawMessage || "Authentication required or Bearer JWT token expired.",
        actionHint:
          "Sign in again via Keycloak (/login) to refresh your Bearer JWT.",
        timestamp,
      };
    }

    if (status === 403) {
      return {
        status: 403,
        erreur: rawErreur || "Forbidden",
        message:
          rawMessage ||
          "Your account lacks the required Keycloak role or ownership for this operation.",
        actionHint:
          "This action requires an authorized role or ownership of the target resource.",
        timestamp,
      };
    }

    return {
      status,
      erreur: rawErreur,
      message: rawMessage,
      actionHint: "Check your request details and try again.",
      timestamp,
    };
  }

  return {
    status: 500,
    erreur: "Client Error",
    message:
      err instanceof Error ? err.message : "An unexpected error occurred.",
    actionHint: "Refresh the view and try again.",
    timestamp,
  };
}

export const apiAuthErrorInterceptor: HttpInterceptorFn = (req, next) => {
  const session = inject(SessionStore);
  const toast = inject(ToastService);

  const token = session.jwtToken().trim();
  const shouldAttachBearer =
    Boolean(token) && session.isGatewayRequest(req.url);

  const authedReq = shouldAttachBearer
    ? req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`,
        },
      })
    : req;

  return next(authedReq).pipe(
    catchError((error: unknown) => {
      const normalized = normalizeHttpError(error, req.url);

      if (normalized.status === 401 && session.isGatewayRequest(req.url)) {
        session.setJwtToken("");
      }

      const suppress404 =
        req.context.get(SILENT_404_LOOKUP) && normalized.status === 404;
      if (!suppress404) {
        toast.error(
          `${normalized.status} · ${normalized.erreur}`,
          normalized.message,
        );
      }
      return throwError(() => normalized);
    }),
  );
};
