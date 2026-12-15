// In UtilisateurClient.java
package com.thementalist.commande.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;

@FeignClient(name = "user-service") // keep your existing @FeignClient name/url
public interface UtilisateurClient {

    @GetMapping("/api/User/afficheruser/{id}")
    UtilisateurDto trouverUtilisateur(@PathVariable("id") Long id);

    @GetMapping("/api/User/me")
    UtilisateurDto trouverUtilisateurCourant(
            @RequestHeader(value = "X-User-Email", required = false) String email,
            @RequestHeader(value = "X-User-Username", required = false) String username
    );
}