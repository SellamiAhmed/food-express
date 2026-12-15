export type StatutCommande =
  | "CREEE"
  | "CONFIRMEE"
  | "EN_PREPARATION"
  | "PRETE"
  | "EN_LIVRAISON"
  | "LIVREE"
  | "ANNULEE";

export type ModePaiement = "ESPECES" | "CARTE";

export type TypePaiement = "EN_LIGNE_SIMULE" | "CARTE" | "ESPECES";

export type StatutPaiement =
  | "EN_ATTENTE"
  | "ACCEPTE"
  | "PAYE"
  | "ECHOUE"
  | "REMBOURSE";

export type StatutLivraison =
  | "EN_ATTENTE"
  | "ASSIGNEE"
  | "EN_COURS"
  | "LIVREE"
  | "ANNULEE";

export type TypeVehicule = "MOTO" | "VOITURE" | "VELO";

export type StatutUtilisateur = "ACTIF" | "BLOQUE";

export type UserRole = "CUSTOMER" | "RESTAURANT" | "COURIER" | "OPERATIONS";

export interface CourierSummary {
  id: number;
  clientid?: number;
  typeVehicule: TypeVehicule;
  disponible: boolean;
  latitude: number;
  longitude: number;
  nom?: string;
}

export interface RestaurantDto {
  id: number;
  nom: string;
  cuisine: string;
  description: string;
  adresse: string;
  telephone?: string;
  note: number;
  delaiEstime: string;
  ouvert: boolean;
  imageUrl?: string;
  fraisLivraison: number;
}

export interface RestaurantWriteRequest {
  nom: string;
  cuisine: string;
  description: string;
  adresse: string;
  telephone?: string;
  ouvert: boolean;
  fraisLivraison: number;
  imageUrl?: string;
}

export interface ProduitDto {
  id: number;
  restaurantId: number;
  nom: string;
  description: string;
  prix: number;
  categorie: string;
  disponibilite: boolean;
  imageUrl?: string;
}

export interface ProduitWriteRequest {
  restaurantId: number;
  nom: string;
  description: string;
  prix: number;
  categorie: string;
  disponibilite: boolean;
}

export interface LigneRequest {
  produitId: number;
  quantite: number;
  nomProduit?: string;
  prixUnitaire?: number;
}

export interface CommandeRequest {
  clientId: number;
  restaurantId: number;
  adresseLivraison: string;
  modePaiement: ModePaiement;
  notes?: string;
  montantTotal?: number;
  lignes: LigneRequest[];
}

export interface LigneResponse {
  id: number;
  produitId: number;
  nomProduit: string;
  quantite: number;
  prixUnitaire: number;
  sousTotal: number;
}

export interface CommandeResponse {
  id: number;
  clientId: number;
  restaurantId: number;
  restaurantNom: string;
  adresseLivraison: string;
  modePaiement: ModePaiement;
  notes?: string;
  statut: StatutCommande;
  montantTotal: number;
  dateCreation: string;
  lignes: LigneResponse[];
}

export interface UtilisateurDto {
  id: number;
  clientId?: number;
  username?: string;
  nom: string;
  prenom?: string;
  email: string;
  telephone: string;
  adresse?: string;
  role?: string;
  statut: StatutUtilisateur;
  adresses: string[];
}

export interface CreatePaiementRequest {
  commandeId: number;
  clientId: number;
  montant: number;
  type: TypePaiement;
}

export interface UpdatePaiementRequest {
  commandeId: number;
  clientId: number;
  montant: number;
  type: TypePaiement;
  statut: StatutPaiement;
}

export interface PaiementResponse {
  id: string | number;
  commandeId: number;
  clientId: number;
  montant: number;
  type: string;
  modePaiement?: TypePaiement | string;
  statut: StatutPaiement;
  datePaiement?: string;
}

export type PaiementDto = PaiementResponse;

export interface LivraisonDto {
  id: number;
  commandeId: number;
  statut: StatutLivraison;
  dateCreation: string | null;
  dateAffectation: string | null;
  dateLivraison: string | null;
  livreur: CourierSummary | null;
  livreurId?: number | null;
  livreurNom?: string | null;
  adresseLivraison?: string;
}

export interface ApiErrorNormalized {
  status: number;
  erreur: string;
  message: string;
  actionHint: string;
  timestamp: string;
}

export interface CartItem {
  produit: ProduitDto;
  quantite: number;
}
