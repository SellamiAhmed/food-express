package com.thementalist.commande.controller;

import com.thementalist.commande.dto.CommandeRequest;
import com.thementalist.commande.dto.CommandeResponse;
import com.thementalist.commande.dto.StatutRequest;
import com.thementalist.commande.service.CommandeService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;
import java.util.List;

@RestController
@RequestMapping("/api/commandes")
@Tag(name = "Commandes", description = "Gestion des commandes")
public class CommandeController {
    private final CommandeService commandeService;

    public CommandeController(CommandeService commandeService) {
        this.commandeService = commandeService;
    }

    @PostMapping
    @Operation(summary = "Créer une commande")
    @ApiResponse(responseCode = "201", description = "Commande créée")
    @ApiResponse(responseCode = "400", description = "Requête invalide")
    @ApiResponse(responseCode = "422", description = "Commande invalide")
    public ResponseEntity<CommandeResponse> creer(
            @Valid @RequestBody CommandeRequest request,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        CommandeResponse commande = commandeService.creer(request, emailHeader, usernameHeader, rolesHeader);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(commande.id())
                .toUri();
        return ResponseEntity.created(location).body(commande);
    }

    @GetMapping
    @Operation(summary = "Lister les commandes")
    @ApiResponse(responseCode = "200", description = "Liste des commandes")
    public ResponseEntity<List<CommandeResponse>> lister(
            @RequestParam(name = "clientId", required = false) Long clientId,
            @RequestParam(name = "restaurantId", required = false) Long restaurantId,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        return ResponseEntity.ok(
                commandeService.lister(clientId, restaurantId, emailHeader, usernameHeader, rolesHeader)
        );
    }

    @GetMapping("/{id}")
    @Operation(summary = "Trouver une commande")
    @ApiResponse(responseCode = "200", description = "Commande trouvée")
    @ApiResponse(responseCode = "404", description = "Commande introuvable")
    public ResponseEntity<CommandeResponse> trouver(
            @PathVariable("id") Long id,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        return ResponseEntity.ok(commandeService.trouver(id, emailHeader, usernameHeader, rolesHeader));
    }

    @PatchMapping("/{id}/statut")
    @Operation(summary = "Modifier le statut d'une commande")
    @ApiResponse(responseCode = "200", description = "Statut modifié")
    @ApiResponse(responseCode = "404", description = "Commande introuvable")
    @ApiResponse(responseCode = "409", description = "Transition de statut invalide")
    public ResponseEntity<CommandeResponse> changerStatut(
            @PathVariable("id") Long id,
            @Valid @RequestBody StatutRequest request,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        return ResponseEntity.ok(
                commandeService.changerStatut(id, request.statut(), emailHeader, usernameHeader, rolesHeader)
        );
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Supprimer une commande")
    @ApiResponse(responseCode = "204", description = "Commande supprimée")
    @ApiResponse(responseCode = "404", description = "Commande introuvable")
    public ResponseEntity<Void> supprimer(
            @PathVariable("id") Long id,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        commandeService.supprimer(id, emailHeader, usernameHeader, rolesHeader);
        return ResponseEntity.noContent().build();
    }
}