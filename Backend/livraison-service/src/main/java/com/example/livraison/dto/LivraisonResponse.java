package com.example.livraison.dto;

import com.example.livraison.entity.Livraison;
import com.example.livraison.entity.Livreur;
import com.example.livraison.entity.StatutLivraison;
import com.example.livraison.entity.TypeVehicule;

import java.time.LocalDateTime;

public record LivraisonResponse(
        Long id,
        Long commandeId,
        StatutLivraison statut,
        LocalDateTime dateCreation,
        LocalDateTime dateAffectation,
        LocalDateTime dateLivraison,
        LivreurResume livreur
) {
    public static LivraisonResponse from(Livraison livraison) {
        Livreur livreur = livraison.getLivreur();
        return new LivraisonResponse(
                livraison.getId(),
                livraison.getCommandeId(),
                livraison.getStatut(),
                livraison.getDateCreation(),
                livraison.getDateAffectation(),
                livraison.getDateLivraison(),
                livreur == null ? null : new LivreurResume(
                        livreur.getId(),
                        livreur.getTypeVehicule(),
                        livreur.isDisponible(),
                        livreur.getLatitude(),
                        livreur.getLongitude())
        );
    }

    public record LivreurResume(
            Long id,
            TypeVehicule typeVehicule,
            boolean disponible,
            double latitude,
            double longitude
    ) {
    }
}