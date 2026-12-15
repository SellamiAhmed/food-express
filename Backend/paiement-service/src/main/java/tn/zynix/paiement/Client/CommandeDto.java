package tn.zynix.paiement.Client;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

@JsonIgnoreProperties(ignoreUnknown = true)
public record CommandeDto(
        Long id,
        Long clientId,
        @JsonAlias({"montantTotal", "total"}) Double montantTotal,
        String modePaiement,
        String statut
) {
}