package tn.esprit.restaurantmicroservice.Client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import tn.esprit.restaurantmicroservice.dto.UserSummaryDto;

import java.util.List;

@FeignClient(name = "user-service") // match your Eureka/Gateway service name
public interface UtilisateurClient {
    @GetMapping("/api/User/afficheruser/{id}")
    UserSummaryDto getUserById(@PathVariable("id") Long id);

    @GetMapping("/restaurants/mine")
    List<RestaurantSummaryDto> mesRestaurants(
            @RequestHeader(value = "X-User-Email", required = false) String email,
            @RequestHeader(value = "X-User-Username", required = false) String username,
            @RequestHeader(value = "X-User-Roles", required = false) String roles
    );

}