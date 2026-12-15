package com.thementalist.commande.service;

import com.thementalist.commande.client.RestaurantClient;
import com.thementalist.commande.dto.LigneRequest;
import com.thementalist.commande.entity.LigneCommande;
import com.thementalist.commande.exception.CommandeInvalideException;
import com.thementalist.commande.exception.ServiceIndisponibleException;
import feign.FeignException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Construit une ligne de commande (nom + prix du produit).
 * Utilisé à la création d'une commande et à l'ajout d'une ligne.
 */
@Component
public class ProduitVerifier {
    private final RestaurantClient restaurantClient;
    private final boolean verifierProduits;

    public ProduitVerifier(
            RestaurantClient restaurantClient,
            @Value("${foodexpress.verifier-produits:true}") boolean verifierProduits
    ) {
        this.restaurantClient = restaurantClient;
        this.verifierProduits = verifierProduits;
    }

    public LigneCommande construireLigne(Long restaurantId, LigneRequest ligneRequest) {
        String nomProduit = "Produit " + ligneRequest.produitId();
        Double prixUnitaire = 10.0;

        if (verifierProduits) {
            RestaurantClient.ProduitDto produit;
            try {
                produit = restaurantClient.trouverProduit(ligneRequest.produitId());
            } catch (FeignException.NotFound exception) {
                throw new CommandeInvalideException("Produit introuvable: " + ligneRequest.produitId());
            } catch (FeignException exception) {
                throw new ServiceIndisponibleException("Le service restaurant est indisponible");
            }

            if (produit == null || produit.nom() == null || produit.prix() == null) {
                throw new ServiceIndisponibleException("Le service restaurant a renvoyé un produit incomplet");
            }
            if (!Boolean.TRUE.equals(produit.disponibilite())) {
                throw new CommandeInvalideException("Produit non disponible: " + ligneRequest.produitId());
            }
            if (!restaurantId.equals(produit.restaurantId())) {
                throw new CommandeInvalideException("Le produit n'appartient pas au restaurant demandé");
            }
            nomProduit = produit.nom();
            prixUnitaire = produit.prix().doubleValue();
        }

        return new LigneCommande(ligneRequest.produitId(), nomProduit, prixUnitaire, ligneRequest.quantite());
    }
}