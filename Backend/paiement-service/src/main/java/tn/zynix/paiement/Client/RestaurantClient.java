package tn.zynix.paiement.Client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;

import java.util.List;

@FeignClient(name = "restaurant-microservice") // keep your existing restaurant-service Feign config
public interface RestaurantClient {

    @GetMapping("/restaurants/mine")
    List<RestaurantSummaryDto> mesRestaurants(
            @RequestHeader(value = "X-User-Email", required = false) String email,
            @RequestHeader(value = "X-User-Username", required = false) String username,
            @RequestHeader(value = "X-User-Roles", required = false) String roles
    );

    @JsonIgnoreProperties(ignoreUnknown = true)
    record RestaurantSummaryDto(Long id, String nom, Long partenaireId) {}
}