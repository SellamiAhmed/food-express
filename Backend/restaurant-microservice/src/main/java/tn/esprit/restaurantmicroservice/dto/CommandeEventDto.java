package tn.esprit.restaurantmicroservice.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record CommandeEventDto(
        Long commandeId,
        Long restaurantId,
        Long clientId,
        String statut,
        BigDecimal total,
        Instant dateEvenement,
        List<LigneCommandeEventDto> lignes
) {
    public record LigneCommandeEventDto(
            Long produitId,
            String nomProduit,
            Integer quantite
    ) {}
}