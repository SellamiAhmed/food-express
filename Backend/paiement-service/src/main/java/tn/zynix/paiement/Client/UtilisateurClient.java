package tn.zynix.paiement.Client;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;

@FeignClient(name = "user-service") // keep your existing user-service Feign config
public interface UtilisateurClient {

    @GetMapping("/api/User/me")
    UtilisateurMeDto getCurrentUser(
            @RequestHeader(value = "X-User-Email", required = false) String email,
            @RequestHeader(value = "X-User-Username", required = false) String username,
            @RequestHeader(value = "X-User-Roles", required = false) String roles
    );

    @JsonIgnoreProperties(ignoreUnknown = true)
    record UtilisateurMeDto(
            @JsonAlias({"id", "iduser"}) Long id,
            String email,
            String statut
    ) {}
}