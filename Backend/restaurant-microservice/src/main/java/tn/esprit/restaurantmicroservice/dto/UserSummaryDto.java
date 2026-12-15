package tn.esprit.restaurantmicroservice.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

@JsonIgnoreProperties(ignoreUnknown = true)
public record UserSummaryDto(
        Long iduser,
        String username,
        String email,
        String statut
) {}