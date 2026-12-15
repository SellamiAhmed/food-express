package com.thementalist.commande.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;

import java.math.BigDecimal;
import java.util.List;

@FeignClient(name = "restaurant-microservice")
public interface RestaurantClient {

    @GetMapping("/restaurants/mine")
    List<RestaurantSummaryDto> mesRestaurants(
            @RequestHeader(value = "X-User-Email", required = false) String email,
            @RequestHeader(value = "X-User-Username", required = false) String username,
            @RequestHeader(value = "X-User-Roles", required = false) String roles
    );

    // Match the exact product route in restaurant-service (e.g. /produits/{id} or /api/produits/{id})
    @GetMapping("/produits/{id}")
    ProduitDto trouverProduit(@PathVariable("id") Long produitId);

    @JsonIgnoreProperties(ignoreUnknown = true)
    record RestaurantSummaryDto(
            Long id,
            String nom,
            Long partenaireId
    ) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ProduitDto(
            Long id,
            String nom,
            BigDecimal prix,
            Boolean disponibilite,
            Integer quantite,
            Long restaurantId
    ) {}
}