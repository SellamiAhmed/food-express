import { HttpClient, HttpContext } from "@angular/common/http";
import { Injectable, effect, inject, signal } from "@angular/core";
import {
  Observable,
  catchError,
  map,
  of,
  switchMap,
  tap,
  throwError,
} from "rxjs";
import {
  SILENT_404_LOOKUP,
  normalizeHttpError,
} from "../interceptors/api-auth-error.interceptor";
import {
  ApiErrorNormalized,
  CommandeRequest,
  CommandeResponse,
  CourierSummary,
  CreatePaiementRequest,
  LigneResponse,
  LivraisonDto,
  ModePaiement,
  PaiementResponse,
  ProduitDto,
  ProduitWriteRequest,
  RestaurantDto,
  RestaurantWriteRequest,
  StatutCommande,
  StatutLivraison,
  StatutPaiement,
  TypeVehicule,
  UpdatePaiementRequest,
  UtilisateurDto,
} from "../models/foodexpress.models";
import { decodeJwtClaims, mapBackendUserDto } from "./auth.service";
import { SessionStore } from "./session.store";
import { ToastService } from "./toast.service";

function unwrapListPayload<T>(
  res: T[] | { content?: T[] } | null | undefined,
): T[] {
  if (Array.isArray(res)) return res;
  if (res && Array.isArray(res.content)) return res.content;
  return [];
}

function mapRestaurantDto(raw: Record<string, unknown>): RestaurantDto {
  const id = Number(raw["id"] ?? 0);
  const nom =
    (typeof raw["nom"] === "string" && raw["nom"]) ||
    (typeof raw["name"] === "string" && raw["name"]) ||
    "Restaurant";
  const cuisine =
    (typeof raw["cuisine"] === "string" && raw["cuisine"]) ||
    (typeof raw["categorie"] === "string" && raw["categorie"]) ||
    (typeof raw["category"] === "string" && raw["category"]) ||
    "Kitchen";
  const description =
    (typeof raw["description"] === "string" && raw["description"]) || "";
  const adresse =
    (typeof raw["adresse"] === "string" && raw["adresse"]) ||
    (typeof raw["address"] === "string" && raw["address"]) ||
    "";
  const telephone =
    (typeof raw["telephone"] === "string" && raw["telephone"]) ||
    (typeof raw["phone"] === "string" && raw["phone"]) ||
    undefined;

  const ouvert =
    typeof raw["ouvert"] === "boolean"
      ? raw["ouvert"]
      : typeof raw["actif"] === "boolean"
        ? raw["actif"]
        : typeof raw["active"] === "boolean"
          ? raw["active"]
          : true;

  const rawNote = Number(raw["note"] ?? raw["rating"] ?? 4.7);
  const note = Number.isFinite(rawNote) && rawNote > 0 ? rawNote : 4.7;

  const rawFee = Number(raw["fraisLivraison"] ?? raw["deliveryFee"] ?? 2.5);
  const fraisLivraison = Number.isFinite(rawFee) ? rawFee : 2.5;

  const delaiEstime =
    (typeof raw["delaiEstime"] === "string" && raw["delaiEstime"]) ||
    (typeof raw["estimatedDelivery"] === "string" &&
      raw["estimatedDelivery"]) ||
    "25–35 min";

  const imageUrl =
    (typeof raw["imageUrl"] === "string" && raw["imageUrl"]) ||
    (typeof raw["image"] === "string" && raw["image"]) ||
    undefined;

  return {
    id,
    nom,
    cuisine,
    description,
    adresse,
    telephone,
    note,
    delaiEstime,
    ouvert,
    imageUrl,
    fraisLivraison,
  };
}

function mapProduitDto(
  raw: Record<string, unknown>,
  fallbackRestaurantId?: number,
): ProduitDto {
  const nestedRest =
    raw["restaurant"] && typeof raw["restaurant"] === "object"
      ? (raw["restaurant"] as Record<string, unknown>)["id"]
      : undefined;
  const restaurantId = Number(
    raw["restaurantId"] ??
      raw["restaurant_id"] ??
      nestedRest ??
      fallbackRestaurantId ??
      0,
  );

  const disponibilite =
    typeof raw["disponibilite"] === "boolean"
      ? raw["disponibilite"]
      : typeof raw["disponible"] === "boolean"
        ? raw["disponible"]
        : typeof raw["available"] === "boolean"
          ? raw["available"]
          : true;

  const rawPrix = Number(raw["prix"] ?? raw["price"] ?? 0);

  return {
    id: Number(raw["id"] ?? 0),
    restaurantId,
    nom:
      (typeof raw["nom"] === "string" && raw["nom"]) ||
      (typeof raw["name"] === "string" && raw["name"]) ||
      "Menu Item",
    description:
      (typeof raw["description"] === "string" && raw["description"]) || "",
    prix: Number.isFinite(rawPrix) ? rawPrix : 0,
    categorie:
      (typeof raw["categorie"] === "string" && raw["categorie"]) ||
      (typeof raw["category"] === "string" && raw["category"]) ||
      "Menu",
    disponibilite,
    imageUrl:
      (typeof raw["imageUrl"] === "string" && raw["imageUrl"]) || undefined,
  };
}

const VALID_ORDER_STATUSES: StatutCommande[] = [
  "CREEE",
  "CONFIRMEE",
  "EN_PREPARATION",
  "PRETE",
  "EN_LIVRAISON",
  "LIVREE",
  "ANNULEE",
];

function normalizeOrderStatus(value: unknown): StatutCommande {
  if (typeof value === "string") {
    const upper = value.trim().toUpperCase() as StatutCommande;
    if (VALID_ORDER_STATUSES.includes(upper)) {
      return upper;
    }
  }
  return "CREEE";
}

function normalizePaymentMode(value: unknown): ModePaiement {
  if (typeof value === "string" && value.trim().toUpperCase() === "ESPECES") {
    return "ESPECES";
  }
  return "CARTE";
}

function mapLigneResponse(
  raw: Record<string, unknown>,
  index: number,
  productsCatalog: ProduitDto[] = [],
): LigneResponse {
  const nestedProd =
    raw["produit"] && typeof raw["produit"] === "object"
      ? (raw["produit"] as Record<string, unknown>)
      : undefined;

  const produitId = Number(
    raw["produitId"] ??
      raw["produit_id"] ??
      raw["productId"] ??
      nestedProd?.["id"] ??
      0,
  );
  const catalogMatch = productsCatalog.find((p) => p.id === produitId);

  const quantite = Math.max(1, Number(raw["quantite"] ?? raw["quantity"] ?? 1));
  const rawUnitPrice = Number(
    raw["prixUnitaire"] ??
      raw["unitPrice"] ??
      raw["prix"] ??
      nestedProd?.["prix"] ??
      catalogMatch?.prix ??
      0,
  );
  const prixUnitaire = Number.isFinite(rawUnitPrice) ? rawUnitPrice : 0;

  const rawSub = Number(
    raw["sousTotal"] ?? raw["subtotal"] ?? prixUnitaire * quantite,
  );
  const sousTotal = Number.isFinite(rawSub)
    ? Number(rawSub.toFixed(2))
    : Number((prixUnitaire * quantite).toFixed(2));

  const nomProduit =
    (typeof raw["nomProduit"] === "string" && raw["nomProduit"]) ||
    (typeof raw["productName"] === "string" && raw["productName"]) ||
    (typeof raw["nom"] === "string" && raw["nom"]) ||
    (typeof nestedProd?.["nom"] === "string" && nestedProd["nom"]) ||
    catalogMatch?.nom ||
    `Product #${produitId || index + 1}`;

  return {
    id: Number(raw["id"] ?? index + 1),
    produitId,
    nomProduit,
    quantite,
    prixUnitaire,
    sousTotal,
  };
}

function mapCommandeResponse(
  raw: Record<string, unknown>,
  restaurantsCatalog: RestaurantDto[] = [],
  productsCatalog: ProduitDto[] = [],
  requestFallback?: CommandeRequest,
  existingFallback?: CommandeResponse,
): CommandeResponse {
  const nestedRest =
    raw["restaurant"] && typeof raw["restaurant"] === "object"
      ? (raw["restaurant"] as Record<string, unknown>)
      : undefined;

  const restaurantId = Number(
    raw["restaurantId"] ??
      raw["restaurant_id"] ??
      nestedRest?.["id"] ??
      requestFallback?.restaurantId ??
      existingFallback?.restaurantId ??
      0,
  );
  const matchedRestaurant = restaurantsCatalog.find(
    (r) => r.id === restaurantId,
  );

  const rawLines =
    raw["lignes"] ?? raw["items"] ?? raw["orderLines"] ?? raw["ligneCommandes"];
  let lignes: LigneResponse[] = Array.isArray(rawLines)
    ? rawLines
        .filter((item): item is Record<string, unknown> =>
          Boolean(item && typeof item === "object"),
        )
        .map((item, idx) => mapLigneResponse(item, idx, productsCatalog))
    : [];

  if (lignes.length === 0 && existingFallback?.lignes?.length) {
    lignes = existingFallback.lignes;
  } else if (lignes.length === 0 && requestFallback?.lignes?.length) {
    lignes = requestFallback.lignes.map((line, idx) => {
      const cat = productsCatalog.find((p) => p.id === line.produitId);
      const prixUnitaire = Number(line.prixUnitaire ?? cat?.prix ?? 0);
      return {
        id: idx + 1,
        produitId: line.produitId,
        nomProduit: line.nomProduit ?? cat?.nom ?? `Product #${line.produitId}`,
        quantite: line.quantite,
        prixUnitaire,
        sousTotal: Number((prixUnitaire * line.quantite).toFixed(2)),
      };
    });
  }

  const rawTotal = Number(
    raw["montantTotal"] ??
      raw["total"] ??
      raw["montant"] ??
      requestFallback?.montantTotal ??
      existingFallback?.montantTotal,
  );
  const computedTotal = lignes.reduce((sum, l) => sum + l.sousTotal, 0);
  const montantTotal =
    Number.isFinite(rawTotal) && rawTotal >= 0
      ? Number(rawTotal.toFixed(2))
      : Number(computedTotal.toFixed(2));

  const restaurantNom =
    (typeof raw["restaurantNom"] === "string" && raw["restaurantNom"]) ||
    (typeof raw["restaurantName"] === "string" && raw["restaurantName"]) ||
    (typeof nestedRest?.["nom"] === "string" && nestedRest["nom"]) ||
    (typeof nestedRest?.["name"] === "string" && nestedRest["name"]) ||
    matchedRestaurant?.nom ||
    existingFallback?.restaurantNom ||
    (restaurantId > 0 ? `Restaurant #${restaurantId}` : "FoodExpress Kitchen");

  return {
    id: Number(raw["id"] ?? raw["commandeId"] ?? existingFallback?.id ?? 0),
    clientId: Number(
      raw["clientId"] ??
        raw["client_id"] ??
        raw["utilisateurId"] ??
        requestFallback?.clientId ??
        existingFallback?.clientId ??
        0,
    ),
    restaurantId,
    restaurantNom,
    adresseLivraison:
      (typeof raw["adresseLivraison"] === "string" &&
        raw["adresseLivraison"]) ||
      (typeof raw["adresse"] === "string" && raw["adresse"]) ||
      (typeof raw["deliveryAddress"] === "string" && raw["deliveryAddress"]) ||
      requestFallback?.adresseLivraison ||
      existingFallback?.adresseLivraison ||
      "",
    modePaiement: normalizePaymentMode(
      raw["modePaiement"] ??
        raw["paymentMethod"] ??
        requestFallback?.modePaiement ??
        existingFallback?.modePaiement,
    ),
    notes:
      (typeof raw["notes"] === "string" && raw["notes"]) ||
      (typeof raw["commentaire"] === "string" && raw["commentaire"]) ||
      (typeof raw["remarques"] === "string" && raw["remarques"]) ||
      requestFallback?.notes ||
      existingFallback?.notes ||
      undefined,
    statut: normalizeOrderStatus(raw["statut"] ?? raw["status"]),
    montantTotal,
    dateCreation:
      (typeof raw["dateCreation"] === "string" && raw["dateCreation"]) ||
      (typeof raw["createdAt"] === "string" && raw["createdAt"]) ||
      (typeof raw["dateCommande"] === "string" && raw["dateCommande"]) ||
      existingFallback?.dateCreation ||
      new Date().toISOString(),
    lignes,
  };
}

const VALID_PAYMENT_STATUSES: StatutPaiement[] = [
  "EN_ATTENTE",
  "ACCEPTE",
  "PAYE",
  "ECHOUE",
  "REMBOURSE",
];

function normalizePaymentStatus(value: unknown): StatutPaiement {
  if (typeof value === "string") {
    const upper = value.trim().toUpperCase() as StatutPaiement;
    if (VALID_PAYMENT_STATUSES.includes(upper)) {
      return upper;
    }
  }
  return "EN_ATTENTE";
}

function mapPaiementResponse(
  raw: Record<string, unknown>,
  requestFallback?: Partial<UpdatePaiementRequest> & { id?: string | number },
): PaiementResponse {
  const rawId = raw["id"] ?? raw["paiementId"] ?? requestFallback?.id ?? "";
  const id: string | number =
    typeof rawId === "number" || typeof rawId === "string"
      ? rawId
      : String(rawId);
  const rawType =
    (typeof raw["type"] === "string" && raw["type"]) ||
    (typeof raw["modePaiement"] === "string" && raw["modePaiement"]) ||
    (typeof raw["paymentType"] === "string" && raw["paymentType"]) ||
    requestFallback?.type ||
    "EN_LIGNE_SIMULE";

  const rawMontant = Number(
    raw["montant"] ??
      raw["amount"] ??
      raw["total"] ??
      requestFallback?.montant ??
      0,
  );

  return {
    id,
    commandeId: Number(
      raw["commandeId"] ??
        raw["commande_id"] ??
        raw["orderId"] ??
        requestFallback?.commandeId ??
        0,
    ),
    clientId: Number(
      raw["clientId"] ??
        raw["client_id"] ??
        raw["utilisateurId"] ??
        requestFallback?.clientId ??
        0,
    ),
    montant: Number.isFinite(rawMontant) ? Number(rawMontant.toFixed(2)) : 0,
    type: rawType,
    modePaiement: rawType,
    statut: normalizePaymentStatus(
      raw["statut"] ?? raw["status"] ?? requestFallback?.statut,
    ),
    datePaiement:
      (typeof raw["datePaiement"] === "string" && raw["datePaiement"]) ||
      (typeof raw["createdAt"] === "string" && raw["createdAt"]) ||
      (typeof raw["dateCreation"] === "string" && raw["dateCreation"]) ||
      undefined,
  };
}

const VALID_DELIVERY_STATUSES: StatutLivraison[] = [
  "EN_ATTENTE",
  "ASSIGNEE",
  "EN_COURS",
  "LIVREE",
  "ANNULEE",
];
function normalizeDeliveryStatus(value: unknown): StatutLivraison {
  if (typeof value === "string") {
    const upper = value.trim().toUpperCase() as StatutLivraison;
    if (VALID_DELIVERY_STATUSES.includes(upper)) {
      return upper;
    }
  }
  return "EN_ATTENTE";
}

function mapLivraisonDto(raw: Record<string, unknown>): LivraisonDto {
  const rawLivreur =
    raw["livreur"] && typeof raw["livreur"] === "object"
      ? (raw["livreur"] as Record<string, unknown>)
      : null;

  const livreur = rawLivreur
    ? {
        id: Number(rawLivreur["id"] ?? 0),
        typeVehicule:
          typeof rawLivreur["typeVehicule"] === "string"
            ? (rawLivreur["typeVehicule"] as TypeVehicule)
            : ("MOTO" as TypeVehicule),
        disponible: Boolean(rawLivreur["disponible"]),
        latitude: Number(rawLivreur["latitude"] ?? 0),
        longitude: Number(rawLivreur["longitude"] ?? 0),
      }
    : null;

  const statut =
    typeof raw["statut"] === "string"
      ? (raw["statut"] as StatutLivraison)
      : ("EN_ATTENTE" as StatutLivraison);

  return {
    id: Number(raw["id"] ?? 0),
    commandeId: Number(raw["commandeId"] ?? 0),
    statut,
    dateCreation:
      typeof raw["dateCreation"] === "string" ? raw["dateCreation"] : null,
    dateAffectation:
      typeof raw["dateAffectation"] === "string"
        ? raw["dateAffectation"]
        : null,
    dateLivraison:
      typeof raw["dateLivraison"] === "string" ? raw["dateLivraison"] : null,
    livreur,
    livreurId: livreur?.id ?? null,
    livreurNom: livreur
      ? `Courier #${livreur.id} (${livreur.typeVehicule})`
      : null,
  };
}

@Injectable({ providedIn: "root" })
export class FoodExpressApiService {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);

  readonly restaurantsState = signal<RestaurantDto[]>([]);
  readonly productsState = signal<ProduitDto[]>([]);
  readonly userState = signal<UtilisateurDto | null>(null);
  readonly ordersState = signal<CommandeResponse[]>([]);
  readonly paymentsState = signal<PaiementResponse[]>([]);
  readonly deliveriesState = signal<LivraisonDto[]>([]);
  readonly lastError = signal<ApiErrorNormalized | null>(null);

  constructor() {
    effect(() => {
      const resolved = this.session.resolvedProfile();
      if (resolved) {
        this.userState.set({ ...resolved, adresses: [...resolved.adresses] });
      } else {
        this.userState.set(null);
      }
    });

    let lastToken = this.session.jwtToken();
    effect(() => {
      const currentToken = this.session.jwtToken();
      if (currentToken !== lastToken) {
        lastToken = currentToken;
        this.restaurantsState.set([]);
        this.productsState.set([]);
        this.ordersState.set([]);
        this.paymentsState.set([]);
        this.deliveriesState.set([]);
      }
    });
  }

  clearLastError(): void {
    this.lastError.set(null);
  }

  private filterForRestaurateur<T extends { restaurantId?: number | null }>(
    items: T[],
    ownedRestaurantIds: number[],
    isRestaurateur: boolean,
    isAdmin: boolean,
  ): T[] {
    if (!isRestaurateur || isAdmin || ownedRestaurantIds.length === 0) {
      return items;
    }
    const allowed = new Set(ownedRestaurantIds);
    return items.filter(
      (item) =>
        typeof item.restaurantId === "number" && allowed.has(item.restaurantId),
    );
  }
  getOwnedRestaurants(): Observable<RestaurantDto[]> {
    return this.getWithFallback<
      Record<string, unknown>[] | { content?: Record<string, unknown>[] }
    >(["/restaurants/mine", "/api/restaurants/mine"]).pipe(
      map((res) =>
        unwrapListPayload(res).map((item) => mapRestaurantDto(item)),
      ),
      tap(() => this.lastError.set(null)),
      catchError((err) => this.captureError(err)),
    );
  }

  getRestaurants(): Observable<RestaurantDto[]> {
    return this.getWithFallback<
      Record<string, unknown>[] | { content?: Record<string, unknown>[] }
    >(["/restaurants", "/api/restaurants"]).pipe(
      map((res) =>
        unwrapListPayload(res).map((item) => mapRestaurantDto(item)),
      ),
      tap((data) => {
        this.lastError.set(null);
        this.restaurantsState.set(data);
      }),
      catchError((err) => this.captureError(err)),
    );
  }

  getRestaurantDetail(
    id: number,
  ): Observable<{ restaurant: RestaurantDto; produits: ProduitDto[] }> {
    return this.getWithFallback<Record<string, unknown>>([
      `/restaurants/${id}`,
      `/api/restaurants/${id}`,
    ]).pipe(
      map((raw) => mapRestaurantDto(raw)),
      switchMap((restaurant) =>
        this.getWithFallback<
          Record<string, unknown>[] | { content?: Record<string, unknown>[] }
        >([
          `/restaurants/${id}/produits`,
          `/api/restaurants/${id}/produits`,
          `/produits`,
          `/api/produits`,
        ]).pipe(
          map((res) => {
            const allMapped = unwrapListPayload(res).map((item) =>
              mapProduitDto(item, id),
            );
            const produits = allMapped.filter((p) => p.restaurantId === id);
            return { restaurant, produits };
          }),
        ),
      ),
      tap(({ produits }) => {
        this.lastError.set(null);
        this.productsState.update((existing) => {
          const rest = existing.filter((p) => p.restaurantId !== id);
          return [...produits, ...rest];
        });
      }),
      catchError((err) => this.captureError(err)),
    );
  }

  getProductsByRestaurant(restaurantId: number): Observable<ProduitDto[]> {
    return this.getWithFallback<
      Record<string, unknown>[] | { content?: Record<string, unknown>[] }
    >([
      `/restaurants/${restaurantId}/produits`,
      `/api/restaurants/${restaurantId}/produits`,
      `/produits`,
      `/api/produits`,
    ]).pipe(
      map((res) =>
        unwrapListPayload(res)
          .map((item) => mapProduitDto(item, restaurantId))
          .filter((p) => p.restaurantId === restaurantId),
      ),
      tap((produits) => {
        this.lastError.set(null);
        this.productsState.update((existing) => {
          const rest = existing.filter((p) => p.restaurantId !== restaurantId);
          return [...produits, ...rest];
        });
      }),
      catchError((err) => this.captureError(err)),
    );
  }

  createRestaurant(req: RestaurantWriteRequest): Observable<RestaurantDto> {
    const payload = this.toRestaurantPayload(req);
    return this.postWithFallback<Record<string, unknown>>(
      ["/restaurants", "/api/restaurants"],
      payload,
    ).pipe(
      map((raw) => mapRestaurantDto(raw)),
      tap((created) => {
        this.lastError.set(null);
        this.restaurantsState.update((list) => [created, ...list]);
        this.toast.success("Restaurant created", created.nom);
      }),
      catchError((err) => this.captureError(err)),
    );
  }

  updateRestaurant(
    id: number,
    req: RestaurantWriteRequest,
  ): Observable<RestaurantDto> {
    const payload = { id, ...this.toRestaurantPayload(req) };
    return this.putWithFallback<Record<string, unknown>>(
      [`/restaurants/${id}`, `/api/restaurants/${id}`],
      payload,
    ).pipe(
      map((raw) => mapRestaurantDto(raw)),
      tap((updated) => {
        this.lastError.set(null);
        this.restaurantsState.update((list) =>
          list.map((r) => (r.id === id ? updated : r)),
        );
        this.toast.success("Restaurant updated", updated.nom);
      }),
      catchError((err) => this.captureError(err)),
    );
  }

  deleteRestaurant(id: number): Observable<void> {
    return this.deleteWithFallback<void>([
      `/restaurants/${id}`,
      `/api/restaurants/${id}`,
    ]).pipe(
      tap(() => {
        this.lastError.set(null);
        this.restaurantsState.update((list) => list.filter((r) => r.id !== id));
        this.toast.success("Restaurant removed", `#${id}`);
      }),
      catchError((err) => this.captureError(err)),
    );
  }

  createProduct(req: ProduitWriteRequest): Observable<ProduitDto> {
    const payload = this.toProduitPayload(req);
    return this.postWithFallback<Record<string, unknown>>(
      [
        "/produits",
        "/api/produits",
        `/restaurants/${req.restaurantId}/produits`,
      ],
      payload,
    ).pipe(
      map((raw) => mapProduitDto(raw, req.restaurantId)),
      tap((created) => {
        this.lastError.set(null);
        this.productsState.update((list) => [created, ...list]);
        this.toast.success("Dish added", created.nom);
      }),
      catchError((err) => this.captureError(err)),
    );
  }

  updateProduct(id: number, req: ProduitWriteRequest): Observable<ProduitDto> {
    const payload = { id, ...this.toProduitPayload(req) };
    return this.putWithFallback<Record<string, unknown>>(
      [`/produits/${id}`, `/api/produits/${id}`],
      payload,
    ).pipe(
      map((raw) => mapProduitDto(raw, req.restaurantId)),
      tap((updated) => {
        this.lastError.set(null);
        this.productsState.update((list) =>
          list.map((p) => (p.id === id ? updated : p)),
        );
        this.toast.success("Dish updated", updated.nom);
      }),
      catchError((err) => this.captureError(err)),
    );
  }

  deleteProduct(id: number): Observable<void> {
    return this.deleteWithFallback<void>([
      `/produits/${id}`,
      `/api/produits/${id}`,
    ]).pipe(
      tap(() => {
        this.lastError.set(null);
        this.productsState.update((list) => list.filter((p) => p.id !== id));
        this.toast.success("Dish deleted", `#${id}`);
      }),
      catchError((err) => this.captureError(err)),
    );
  }

  getProfile(): Observable<UtilisateurDto> {
    const claims = decodeJwtClaims(this.session.jwtToken());
    const resolvedId = this.session.resolvedClientId();
    const email = (claims?.email ?? "").trim().toLowerCase();
    const username = (claims?.preferred_username ?? "").trim().toLowerCase();

    const byId$: Observable<Record<string, unknown>> | null =
      resolvedId && resolvedId > 0
        ? this.getWithFallback<Record<string, unknown>>([
            `/api/User/afficheruser/${resolvedId}`,
          ])
        : null;

    const fromAllUsers$ = this.getWithFallback<
      Record<string, unknown>[] | { content?: Record<string, unknown>[] }
    >(["/api/User/afficherusertout"]).pipe(
      map((res) => {
        const list = unwrapListPayload(res);
        const matched = list.find((u) => {
          const uEmail =
            typeof u["email"] === "string"
              ? u["email"].trim().toLowerCase()
              : "";
          const uUser =
            typeof u["username"] === "string"
              ? u["username"].trim().toLowerCase()
              : typeof u["nomUtilisateur"] === "string"
                ? u["nomUtilisateur"].trim().toLowerCase()
                : "";
          return (
            (email && uEmail === email) || (username && uUser === username)
          );
        });
        if (!matched) {
          throw normalizeHttpError(
            { status: 404, message: "User profile not found" },
            "/api/User/afficherusertout",
          );
        }
        return matched;
      }),
    );

    const legacySource$ = byId$
      ? byId$.pipe(
          catchError((err: ApiErrorNormalized) =>
            err.status === 404 ? fromAllUsers$ : throwError(() => err),
          ),
        )
      : fromAllUsers$;

    const me$ = this.getWithFallback<Record<string, unknown>>(["/api/User/me"]);
    const profileSource$ = me$.pipe(
      catchError((err: ApiErrorNormalized) =>
        err.status === 404 || err.status === 405
          ? legacySource$
          : throwError(() => err),
      ),
    );

    return profileSource$.pipe(
      map((raw) => {
        const mapped = mapBackendUserDto(raw, claims);
        const rawId = Number(
          raw["iduser"] ?? raw["id"] ?? raw["clientId"] ?? mapped.id ?? 0,
        );
        const normalizedId =
          Number.isFinite(rawId) && rawId > 0 ? rawId : mapped.id;
        return {
          ...mapped,
          id: normalizedId,
          clientId: normalizedId,
        };
      }),
      tap((user) => {
        this.lastError.set(null);
        this.session.setResolvedUser(user);
        this.userState.set(user);
      }),
      catchError((err) => this.captureError(err)),
    );
  }

  updateProfile(updated: UtilisateurDto): Observable<UtilisateurDto> {
    const targetId = updated.clientId ?? updated.id;
    const claims = decodeJwtClaims(this.session.jwtToken());
    const body = {
      iduser: targetId,
      id: targetId,
      clientId: targetId,
      username: updated.username,
      nom: updated.nom,
      prenom: updated.prenom,
      email: updated.email,
      telephone: updated.telephone,
      adresse: updated.adresse || updated.adresses[0] || "",
      statut: updated.statut,
      adresses: updated.adresses,
    };

    return this.putWithFallback<Record<string, unknown>>(
      ["/api/User/modifier"],
      body,
    ).pipe(
      map((raw) => {
        const mapped = mapBackendUserDto(raw ?? body, claims);
        const resolvedId = Number(
          raw?.["iduser"] ?? raw?.["id"] ?? targetId ?? 0,
        );
        const finalId =
          Number.isFinite(resolvedId) && resolvedId > 0 ? resolvedId : targetId;
        return {
          ...mapped,
          id: finalId,
          clientId: finalId,
        };
      }),
      tap((user) => {
        this.lastError.set(null);
        this.session.setResolvedUser(user);
        this.userState.set(user);
        this.toast.success("Profile updated", `${user.nom} · ${user.statut}`);
      }),
      catchError((err) => this.captureError(err)),
    );
  }
  getOrders(): Observable<CommandeResponse[]> {
    const ensureRestaurants$ =
      this.restaurantsState().length > 0
        ? of(this.restaurantsState())
        : this.getRestaurants().pipe(catchError(() => of([])));

    return ensureRestaurants$.pipe(
      switchMap((restaurants) =>
        this.getWithFallback<
          Record<string, unknown>[] | { content?: Record<string, unknown>[] }
        >(["/api/commandes", "/commandes"]).pipe(
          map((res) =>
            unwrapListPayload(res).map((raw) =>
              mapCommandeResponse(raw, restaurants, this.productsState()),
            ),
          ),
        ),
      ),
      tap((orders) => {
        this.lastError.set(null);
        this.ordersState.set(orders);
      }),
      catchError((err) => this.captureError(err)),
    );
  }
  getOrderById(id: number): Observable<CommandeResponse> {
    const existing = this.ordersState().find((o) => o.id === id);
    return this.getWithFallback<Record<string, unknown>>([
      `/api/commandes/${id}`,
      `/commandes/${id}`,
    ]).pipe(
      map((raw) =>
        mapCommandeResponse(
          raw,
          this.restaurantsState(),
          this.productsState(),
          undefined,
          existing,
        ),
      ),
      tap((order) => {
        this.lastError.set(null);
        this.ordersState.update((list) => {
          const exists = list.some((o) => o.id === order.id);
          return exists
            ? list.map((o) => (o.id === order.id ? order : o))
            : [order, ...list];
        });
      }),
      catchError((err) => this.captureError(err)),
    );
  }

  createOrder(req: CommandeRequest): Observable<CommandeResponse> {
    const sanitizedReq: CommandeRequest = this.session.isAdmin()
      ? req
      : {
          ...req,
          clientId: this.session.resolvedClientId() ?? req.clientId,
        };

    return this.postWithFallback<Record<string, unknown>>(
      ["/api/commandes", "/commandes"],
      sanitizedReq,
    ).pipe(
      map((raw) =>
        mapCommandeResponse(
          raw,
          this.restaurantsState(),
          this.productsState(),
          sanitizedReq,
        ),
      ),
      tap((created) => {
        this.lastError.set(null);
        this.ordersState.update((list) => [created, ...list]);
        this.toast.success(
          `Order #${created.id} created`,
          `${created.restaurantNom} · €${created.montantTotal.toFixed(2)}`,
        );
      }),
      catchError((err) => this.captureError(err)),
    );
  }

  updateOrder(
    orderId: number,
    req: CommandeRequest,
  ): Observable<CommandeResponse> {
    const existing = this.ordersState().find((o) => o.id === orderId);
    const payload = { id: orderId, ...req };
    return this.putWithFallback<Record<string, unknown>>(
      [`/api/commandes/${orderId}`, `/commandes/${orderId}`],
      payload,
    ).pipe(
      map((raw) =>
        mapCommandeResponse(
          raw,
          this.restaurantsState(),
          this.productsState(),
          req,
          existing,
        ),
      ),
      tap((updated) => {
        this.lastError.set(null);
        this.ordersState.update((list) =>
          list.map((o) => (o.id === orderId ? updated : o)),
        );
        this.toast.success(
          `Order #${orderId} updated`,
          `${updated.restaurantNom} · €${updated.montantTotal.toFixed(2)}`,
        );
      }),
      catchError((err) => this.captureError(err)),
    );
  }

  deleteOrder(
    orderId: number,
  ): Observable<{ deleted: boolean; order?: CommandeResponse }> {
    return this.deleteWithFallback<void>([
      `/api/commandes/${orderId}`,
      `/commandes/${orderId}`,
    ]).pipe(
      map(() => ({ deleted: true })),
      tap(() => {
        this.lastError.set(null);
        this.ordersState.update((list) => list.filter((o) => o.id !== orderId));
        this.toast.success(
          `Order #${orderId} deleted`,
          "Removed from order ledger.",
        );
      }),
      catchError((err: ApiErrorNormalized) => {
        if (err.status === 405 || err.status === 501) {
          return this.updateOrderStatus(orderId, "ANNULEE").pipe(
            map((order) => ({ deleted: false, order })),
          );
        }
        return this.captureError(err);
      }),
    );
  }

  updateOrderStatus(
    orderId: number,
    nextStatus: StatutCommande,
  ): Observable<CommandeResponse> {
    const existing = this.ordersState().find((o) => o.id === orderId);
    const attempts: { method: "PATCH" | "PUT"; path: string; body: unknown }[] =
      [
        {
          method: "PATCH",
          path: `/api/commandes/${orderId}/statut`,
          body: { statut: nextStatus },
        },
        {
          method: "PUT",
          path: `/api/commandes/${orderId}/statut`,
          body: { statut: nextStatus },
        },
        {
          method: "PATCH",
          path: `/api/commandes/${orderId}/status`,
          body: { status: nextStatus, statut: nextStatus },
        },
        {
          method: "PUT",
          path: `/api/commandes/${orderId}`,
          body: { id: orderId, statut: nextStatus, status: nextStatus },
        },
        {
          method: "PATCH",
          path: `/commandes/${orderId}/statut`,
          body: { statut: nextStatus },
        },
      ];

    return this.requestWithMethodFallback<Record<string, unknown>>(
      attempts,
    ).pipe(
      map((raw) =>
        mapCommandeResponse(
          raw,
          this.restaurantsState(),
          this.productsState(),
          undefined,
          existing ? { ...existing, statut: nextStatus } : undefined,
        ),
      ),
      tap((updated) => {
        this.lastError.set(null);
        this.ordersState.update((list) =>
          list.map((o) => (o.id === orderId ? updated : o)),
        );
        this.toast.success(
          `Order #${orderId} updated`,
          `Status → ${updated.statut}`,
        );
      }),
      catchError((err) => this.captureError(err)),
    );
  }

  getPayments(): Observable<PaiementResponse[]> {
    return this.getWithFallback<
      Record<string, unknown>[] | { content?: Record<string, unknown>[] }
    >(["/api/paiements", "/paiements"]).pipe(
      map((res) =>
        unwrapListPayload(res).map((raw) => mapPaiementResponse(raw)),
      ),
      tap((payments) => {
        this.lastError.set(null);
        this.paymentsState.set(payments);
      }),
      catchError((err) => this.captureError(err)),
    );
  }

  getPaymentByOrderId(commandeId: number): Observable<PaiementResponse | null> {
    const context = new HttpContext().set(SILENT_404_LOOKUP, true);
    return this.http
      .get<
        Record<string, unknown>
      >(this.endpoint(`/api/paiements/commande/${commandeId}`), { context })
      .pipe(
        map((raw) => mapPaiementResponse(raw)),
        tap((payment) => {
          this.lastError.set(null);
          this.paymentsState.update((list) => {
            const exists = list.some(
              (p) => p.commandeId === payment.commandeId,
            );
            return exists
              ? list.map((p) =>
                  p.commandeId === payment.commandeId ? payment : p,
                )
              : [payment, ...list];
          });
        }),
        catchError((err: unknown) => {
          const normalized = normalizeHttpError(err, "/api/paiements/commande");
          if (normalized.status === 404) {
            return of(null);
          }
          return this.captureError(normalized);
        }),
      );
  }

  createPayment(req: CreatePaiementRequest): Observable<PaiementResponse> {
    const resolvedId = this.session.resolvedClientId();
    const effectiveClientId =
      !this.session.isAdmin() && resolvedId && resolvedId > 0
        ? resolvedId
        : Number(req.clientId);

    const payload: CreatePaiementRequest = {
      commandeId: Number(req.commandeId),
      clientId: effectiveClientId,
      montant: Number(Number(req.montant).toFixed(2)),
      type: req.type,
    };

    return this.http
      .post<Record<string, unknown>>(this.endpoint("/api/paiements"), payload)
      .pipe(
        map((raw) => mapPaiementResponse(raw, payload)),
        tap((created) => {
          this.lastError.set(null);
          this.paymentsState.update((list) => {
            const rest = list.filter(
              (p) => p.commandeId !== created.commandeId,
            );
            return [created, ...rest];
          });
          this.toast.success(
            `Payment #${created.id} recorded`,
            `Order #${created.commandeId} · €${created.montant.toFixed(2)} · ${created.statut}`,
          );
        }),
        catchError((err) => this.captureError(err)),
      );
  }

  updatePayment(
    id: string | number,
    req: UpdatePaiementRequest,
  ): Observable<PaiementResponse> {
    const existing = this.paymentsState().find(
      (p) => String(p.id) === String(id),
    );
    const resolvedId = this.session.resolvedClientId();
    const effectiveClientId =
      !this.session.isAdmin() && resolvedId && resolvedId > 0
        ? resolvedId
        : Number(req.clientId ?? existing?.clientId ?? 0);

    const cleanPayload: UpdatePaiementRequest = {
      commandeId: Number(req.commandeId),
      clientId: effectiveClientId,
      montant: Number(Number(req.montant).toFixed(2)),
      type: req.type,
      statut: req.statut,
    };
    const body = { id, ...cleanPayload };

    return this.requestWithMethodFallback<Record<string, unknown>>([
      { method: "PUT", path: `/api/paiements/${id}`, body },
      { method: "PATCH", path: `/api/paiements/${id}`, body },
      { method: "PUT", path: `/paiements/${id}`, body },
      { method: "PATCH", path: `/paiements/${id}`, body },
    ]).pipe(
      map((raw) => mapPaiementResponse(raw ?? {}, { id, ...cleanPayload })),
      tap((updated) => {
        this.lastError.set(null);
        this.paymentsState.update((list) =>
          list.map((p) => (String(p.id) === String(id) ? updated : p)),
        );
        this.toast.success(
          `Payment #${updated.id} updated`,
          `Order #${updated.commandeId} · €${updated.montant.toFixed(2)} · ${updated.statut}`,
        );
      }),
      catchError((err) => this.captureError(err)),
    );
  }

  deletePayment(id: string | number): Observable<void> {
    return this.deleteWithFallback<void>([
      `/api/paiements/${id}`,
      `/paiements/${id}`,
    ]).pipe(
      tap(() => {
        this.lastError.set(null);
        this.paymentsState.update((list) =>
          list.filter((p) => String(p.id) !== String(id)),
        );
        this.toast.success(
          `Payment #${id} deleted`,
          "Removed from payment ledger.",
        );
      }),
      catchError((err) => this.captureError(err)),
    );
  }

  getDeliveries(): Observable<LivraisonDto[]> {
    return this.getWithFallback<
      Record<string, unknown>[] | { content?: Record<string, unknown>[] }
    >(["/api/livraisons", "/livraisons"]).pipe(
      map((res) => unwrapListPayload(res).map((raw) => mapLivraisonDto(raw))),
      tap((deliveries) => {
        this.lastError.set(null);
        this.deliveriesState.set(deliveries);
      }),
      catchError((err) => this.captureError(err)),
    );
  }

  getCouriers(): Observable<CourierSummary[]> {
    const context = new HttpContext().set(SILENT_404_LOOKUP, true);
    return this.http
      .get<
        Record<string, unknown>[] | { content?: Record<string, unknown>[] }
      >(this.endpoint("/api/livreurs"), { context })
      .pipe(
        map((res) =>
          unwrapListPayload(res)
            .map((raw) => {
              const id = Number(raw["id"] ?? raw["livreurId"] ?? 0);
              const typeVehicule =
                typeof raw["typeVehicule"] === "string"
                  ? (raw["typeVehicule"] as TypeVehicule)
                  : "MOTO";
              return {
                id,
                clientid:
                  typeof raw["clientid"] === "number"
                    ? raw["clientid"]
                    : undefined,
                typeVehicule,
                disponible: Boolean(raw["disponible"]),
                latitude: Number(raw["latitude"] ?? 0),
                longitude: Number(raw["longitude"] ?? 0),
                nom:
                  (typeof raw["nom"] === "string" && raw["nom"]) ||
                  (typeof raw["name"] === "string" && raw["name"]) ||
                  `Courier #${id} (${typeVehicule})`,
              };
            })
            .filter((c) => c.id > 0),
        ),
        catchError(() => of([])),
      );
  }

  createDeliveryForOrder(commandeId: number): Observable<LivraisonDto> {
    return this.http
      .post<
        Record<string, unknown>
      >(this.endpoint(`/api/livraisons/commande/${commandeId}`), {})
      .pipe(
        map((raw) => mapLivraisonDto(raw)),
        tap((created) => {
          this.lastError.set(null);
          this.deliveriesState.update((list) => [created, ...list]);
          const courierLabel = created.livreur
            ? `Courier #${created.livreur.id} (${created.livreur.typeVehicule})`
            : "Assigned";
          this.toast.success(
            "Delivery created",
            `${courierLabel} → Order #${commandeId}`,
          );
        }),
        catchError((err) => this.captureError(err)),
      );
  }

  startDelivery(deliveryId: number): Observable<LivraisonDto> {
    return this.http
      .patch<
        Record<string, unknown>
      >(this.endpoint(`/api/livraisons/${deliveryId}/demarrer`), {})
      .pipe(
        map((raw) => mapLivraisonDto(raw)),
        tap((updated) => {
          this.lastError.set(null);
          this.deliveriesState.update((list) =>
            list.map((d) => (d.id === deliveryId ? updated : d)),
          );
          this.toast.success(
            `Delivery #${deliveryId}`,
            `Status → ${updated.statut}`,
          );
        }),
        catchError((err) => this.captureError(err)),
      );
  }

  completeDelivery(deliveryId: number): Observable<LivraisonDto> {
    return this.http
      .patch<
        Record<string, unknown>
      >(this.endpoint(`/api/livraisons/${deliveryId}/terminer`), {})
      .pipe(
        map((raw) => mapLivraisonDto(raw)),
        tap((updated) => {
          this.lastError.set(null);
          this.deliveriesState.update((list) =>
            list.map((d) => (d.id === deliveryId ? updated : d)),
          );
          this.toast.success(
            `Delivery #${deliveryId}`,
            `Status → ${updated.statut}`,
          );
        }),
        catchError((err) => this.captureError(err)),
      );
  }
  private endpoint(path: string): string {
    return `${this.session.gatewayUrl()}${path}`;
  }

  private toRestaurantPayload(
    req: RestaurantWriteRequest,
  ): Record<string, unknown> {
    return {
      nom: req.nom.trim(),
      name: req.nom.trim(),
      cuisine: req.cuisine.trim(),
      categorie: req.cuisine.trim(),
      description: req.description.trim(),
      adresse: req.adresse.trim(),
      address: req.adresse.trim(),
      telephone: req.telephone?.trim() || "",
      ouvert: req.ouvert,
      actif: req.ouvert,
      fraisLivraison: Number(req.fraisLivraison),
      ...(req.imageUrl?.trim() ? { imageUrl: req.imageUrl.trim() } : {}),
    };
  }

  private toProduitPayload(req: ProduitWriteRequest): Record<string, unknown> {
    return {
      restaurantId: req.restaurantId,
      nom: req.nom.trim(),
      name: req.nom.trim(),
      description: req.description.trim(),
      prix: Number(req.prix),
      price: Number(req.prix),
      categorie: req.categorie.trim(),
      disponibilite: req.disponibilite,
      disponible: req.disponibilite,
      available: req.disponibilite,
    };
  }

  private getWithFallback<T>(paths: string[], index = 0): Observable<T> {
    return this.http.get<T>(this.endpoint(paths[index])).pipe(
      catchError((err: ApiErrorNormalized) => {
        if (err.status === 404 && index + 1 < paths.length) {
          return this.getWithFallback<T>(paths, index + 1);
        }
        return throwError(() => err);
      }),
    );
  }

  private postWithFallback<T>(
    paths: string[],
    body: unknown,
    index = 0,
  ): Observable<T> {
    return this.http.post<T>(this.endpoint(paths[index]), body).pipe(
      catchError((err: ApiErrorNormalized) => {
        if (err.status === 404 && index + 1 < paths.length) {
          return this.postWithFallback<T>(paths, body, index + 1);
        }
        return throwError(() => err);
      }),
    );
  }

  private putWithFallback<T>(
    paths: string[],
    body: unknown,
    index = 0,
  ): Observable<T> {
    return this.http.put<T>(this.endpoint(paths[index]), body).pipe(
      catchError((err: ApiErrorNormalized) => {
        if (err.status === 404 && index + 1 < paths.length) {
          return this.putWithFallback<T>(paths, body, index + 1);
        }
        return throwError(() => err);
      }),
    );
  }

  private deleteWithFallback<T>(paths: string[], index = 0): Observable<T> {
    return this.http.delete<T>(this.endpoint(paths[index])).pipe(
      catchError((err: ApiErrorNormalized) => {
        if (err.status === 404 && index + 1 < paths.length) {
          return this.deleteWithFallback<T>(paths, index + 1);
        }
        return throwError(() => err);
      }),
    );
  }

  private requestWithMethodFallback<T>(
    attempts: { method: "PATCH" | "PUT"; path: string; body: unknown }[],
    index = 0,
  ): Observable<T> {
    const attempt = attempts[index];
    const req$ =
      attempt.method === "PUT"
        ? this.http.put<T>(this.endpoint(attempt.path), attempt.body)
        : this.http.patch<T>(this.endpoint(attempt.path), attempt.body);

    return req$.pipe(
      catchError((err: ApiErrorNormalized) => {
        if (
          (err.status === 404 || err.status === 405) &&
          index + 1 < attempts.length
        ) {
          return this.requestWithMethodFallback<T>(attempts, index + 1);
        }
        return throwError(() => err);
      }),
    );
  }

  private captureError(err: unknown): Observable<never> {
    const normalized = normalizeHttpError(err);
    this.lastError.set(normalized);
    return throwError(() => normalized);
  }
}
