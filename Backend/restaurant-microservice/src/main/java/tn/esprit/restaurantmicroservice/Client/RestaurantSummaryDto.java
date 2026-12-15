package tn.esprit.restaurantmicroservice.Client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

@JsonIgnoreProperties(ignoreUnknown = true)
public
record RestaurantSummaryDto(Long id, String nom, Long partenaireId) {
}
