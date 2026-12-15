package com.thementalist.commande.service;

import com.thementalist.commande.client.RestaurantClient;
import com.thementalist.commande.client.UtilisateurClient;
import com.thementalist.commande.client.UtilisateurDto;
import com.thementalist.commande.dto.CommandeRequest;
import com.thementalist.commande.dto.CommandeResponse;
import com.thementalist.commande.dto.LigneRequest;
import com.thementalist.commande.entity.Commande;
import com.thementalist.commande.entity.ModePaiement;
import com.thementalist.commande.entity.StatutCommande;
import com.thementalist.commande.exception.CommandeInvalideException;
import com.thementalist.commande.exception.RessourceIntrouvableException;
import com.thementalist.commande.exception.ServiceIndisponibleException;
import com.thementalist.commande.exception.TransitionInvalideException;
import com.thementalist.commande.messaging.CommandeEventPublisher;
import com.thementalist.commande.repository.AnnulationCommandeRepository;
import com.thementalist.commande.repository.CommandeRepository;
import feign.FeignException;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional
public class CommandeService {
    private final CommandeRepository commandeRepository;
    private final AnnulationCommandeRepository annulationRepository;
    private final UtilisateurClient utilisateurClient;
    private final RestaurantClient restaurantClient;
    private final ProduitVerifier produitVerifier;
    /** Absent si foodexpress.rabbitmq.enabled=false. */
    private final ObjectProvider<CommandeEventPublisher> eventPublisher;
    private final boolean verifierClient;

    public CommandeService(
            CommandeRepository commandeRepository,
            AnnulationCommandeRepository annulationRepository,
            UtilisateurClient utilisateurClient,
            RestaurantClient restaurantClient,
            ProduitVerifier produitVerifier,
            ObjectProvider<CommandeEventPublisher> eventPublisher,
            @Value("${foodexpress.verifier-client:false}") boolean verifierClient
    ) {
        this.commandeRepository = commandeRepository;
        this.annulationRepository = annulationRepository;
        this.utilisateurClient = utilisateurClient;
        this.restaurantClient = restaurantClient;
        this.produitVerifier = produitVerifier;
        this.eventPublisher = eventPublisher;
        this.verifierClient = verifierClient;
    }

    public CommandeResponse creer(
            CommandeRequest request,
            String emailHeader,
            String usernameHeader,
            String rolesHeader
    ) {
        Set<String> roles = parseRoles(rolesHeader);
        Long effectiveClientId = request.clientId();

        if (!isAdmin(roles)) {
            UtilisateurDto currentUser = resolveCurrentUser(emailHeader, usernameHeader);
            if (currentUser == null || currentUser.id() == null) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Utilisateur authentifié introuvable");
            }
            if ("Bloque".equalsIgnoreCase(currentUser.statut())) {
                throw new CommandeInvalideException("Client bloqué");
            }
            effectiveClientId = currentUser.id();
        } else if (verifierClient && effectiveClientId != null) {
            UtilisateurDto utilisateur;
            try {
                utilisateur = utilisateurClient.trouverUtilisateur(effectiveClientId);
            } catch (FeignException.NotFound exception) {
                throw new CommandeInvalideException("Client introuvable");
            } catch (FeignException exception) {
                throw new ServiceIndisponibleException("Le service utilisateur est indisponible");
            }
            if (utilisateur != null && "Bloque".equalsIgnoreCase(utilisateur.statut())) {
                throw new CommandeInvalideException("Client bloqué");
            }
        }

        if (effectiveClientId == null) {
            throw new CommandeInvalideException("Identifiant client requis");
        }

        Commande commande = new Commande();
        commande.setClientId(effectiveClientId);
        commande.setRestaurantId(request.restaurantId());
        commande.setAdresseLivraison(request.adresseLivraison());
        commande.setModePaiement(request.modePaiement());
        commande.setStatut(StatutCommande.CREEE);
        commande.setDateCreation(LocalDateTime.now());

        for (LigneRequest ligneRequest : request.lignes()) {
            commande.ajouterLigne(produitVerifier.construireLigne(request.restaurantId(), ligneRequest));
        }
        commande.recalculerMontantTotal();

        if (commande.getModePaiement() == ModePaiement.ESPECES) {
            commande.setStatut(StatutCommande.CONFIRMEE);
        }
        Commande enregistree = commandeRepository.save(commande);

        eventPublisher.ifAvailable(publisher -> {
            publisher.publierCreee(enregistree);
            if (enregistree.getStatut() == StatutCommande.CONFIRMEE) {
                publisher.publierConfirmee(enregistree);
            }
        });
        return CommandeResponse.from(enregistree);
    }

    @Transactional(readOnly = true)
    public CommandeResponse trouver(
            Long id,
            String emailHeader,
            String usernameHeader,
            String rolesHeader
    ) {
        Commande commande = trouverEntite(id);
        assertCanAccessOrder(commande, emailHeader, usernameHeader, rolesHeader);
        return CommandeResponse.from(commande);
    }

    @Transactional(readOnly = true)
    public List<CommandeResponse> lister(
            Long clientId,
            Long restaurantId,
            String emailHeader,
            String usernameHeader,
            String rolesHeader
    ) {
        Set<String> roles = parseRoles(rolesHeader);
        List<Commande> commandes;

        if (isAdmin(roles)) {
            if (clientId != null) {
                commandes = commandeRepository.findByClientIdOrderByDateCreationDesc(clientId);
            } else if (restaurantId != null) {
                commandes = commandeRepository.findByRestaurantIdOrderByDateCreationDesc(restaurantId);
            } else {
                commandes = commandeRepository.findAll();
            }
        } else if (isRestaurateur(roles)) {
            List<Long> ownedRestaurantIds = resolveOwnedRestaurantIds(emailHeader, usernameHeader, rolesHeader);
            if (ownedRestaurantIds.isEmpty()) {
                return List.of();
            }
            if (restaurantId != null && !ownedRestaurantIds.contains(restaurantId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé à ce restaurant");
            }
            commandes = restaurantId != null
                    ? commandeRepository.findByRestaurantIdOrderByDateCreationDesc(restaurantId)
                    : commandeRepository.findByRestaurantIdInOrderByDateCreationDesc(ownedRestaurantIds);
        } else {
            UtilisateurDto currentUser = resolveCurrentUser(emailHeader, usernameHeader);
            if (currentUser == null || currentUser.id() == null) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Utilisateur authentifié introuvable");
            }
            if (clientId != null && !currentUser.id().equals(clientId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé aux commandes d'un autre client");
            }
            commandes = commandeRepository.findByClientIdOrderByDateCreationDesc(currentUser.id());
        }

        return commandes.stream()
                .filter(commande -> restaurantId == null || restaurantId.equals(commande.getRestaurantId()))
                .filter(commande -> clientId == null || clientId.equals(commande.getClientId()))
                .map(CommandeResponse::from)
                .toList();
    }

    public CommandeResponse changerStatut(Long id, StatutCommande nouveauStatut) {
        Commande commande = trouverEntite(id);
        return appliquerChangementStatut(commande, nouveauStatut);
    }

    public CommandeResponse changerStatut(
            Long id,
            StatutCommande nouveauStatut,
            String emailHeader,
            String usernameHeader,
            String rolesHeader
    ) {
        Commande commande = trouverEntite(id);
        assertCanAccessOrder(commande, emailHeader, usernameHeader, rolesHeader);
        return appliquerChangementStatut(commande, nouveauStatut);
    }

    public void supprimer(
            Long id,
            String emailHeader,
            String usernameHeader,
            String rolesHeader
    ) {
        Commande commande = trouverEntite(id);
        assertCanAccessOrder(commande, emailHeader, usernameHeader, rolesHeader);
        annulationRepository.deleteByCommande_Id(id);
        commandeRepository.delete(commande);
    }

    /** Utilisé aussi par les services Ligne et Annulation. */
    @Transactional(readOnly = true)
    public Commande trouverEntite(Long id) {
        return commandeRepository.findById(id)
                .orElseThrow(() -> new RessourceIntrouvableException("Commande introuvable: " + id));
    }

    private CommandeResponse appliquerChangementStatut(Commande commande, StatutCommande nouveauStatut) {
        if (nouveauStatut == StatutCommande.ANNULEE
                || !commande.getStatut().peutPasserA(nouveauStatut)) {
            throw new TransitionInvalideException(
                    "Transition impossible de " + commande.getStatut() + " vers " + nouveauStatut
            );
        }
        commande.setStatut(nouveauStatut);
        if (nouveauStatut == StatutCommande.LIVREE) {
            commande.setDateLivraison(LocalDateTime.now());
        }
        Commande enregistree = commandeRepository.save(commande);
        if (nouveauStatut == StatutCommande.CONFIRMEE) {
            eventPublisher.ifAvailable(publisher -> publisher.publierConfirmee(enregistree));
        }
        return CommandeResponse.from(enregistree);
    }

    private void assertCanAccessOrder(
            Commande commande,
            String emailHeader,
            String usernameHeader,
            String rolesHeader
    ) {
        Set<String> roles = parseRoles(rolesHeader);
        if (isAdmin(roles)) {
            return;
        }

        if (isRestaurateur(roles)) {
            List<Long> ownedRestaurantIds = resolveOwnedRestaurantIds(emailHeader, usernameHeader, rolesHeader);
            if (commande.getRestaurantId() != null && ownedRestaurantIds.contains(commande.getRestaurantId())) {
                return;
            }
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Cette commande n'appartient pas à votre restaurant");
        }

        UtilisateurDto currentUser = resolveCurrentUser(emailHeader, usernameHeader);
        if (currentUser != null && currentUser.id() != null && currentUser.id().equals(commande.getClientId())) {
            return;
        }

        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé à cette commande");
    }

    private UtilisateurDto resolveCurrentUser(String emailHeader, String usernameHeader) {
        if ((emailHeader == null || emailHeader.isBlank()) && (usernameHeader == null || usernameHeader.isBlank())) {
            System.out.println("Missing both X-User-Email and X-User-Username headers");
            return null;
        }
        try {
            UtilisateurDto user = utilisateurClient.trouverUtilisateurCourant(emailHeader, usernameHeader);
            System.out.println("Resolved user from user-service: " + user);
            return user;
        } catch (FeignException ex) {
            System.out.println("FeignException calling /api/User/me: status=" + ex.status() + ", body=" + ex.contentUTF8());
            throw new ServiceIndisponibleException("Impossible de vérifier l'utilisateur courant");
        }
    }

    private List<Long> resolveOwnedRestaurantIds(String emailHeader, String usernameHeader, String rolesHeader) {
        try {
            List<RestaurantClient.RestaurantSummaryDto> restaurants =
                    restaurantClient.mesRestaurants(emailHeader, usernameHeader, rolesHeader);
            if (restaurants == null) {
                return List.of();
            }
            return restaurants.stream()
                    .map(RestaurantClient.RestaurantSummaryDto::id)
                    .filter(id -> id != null)
                    .toList();
        } catch (FeignException ex) {
            throw new ServiceIndisponibleException("Impossible de récupérer les restaurants du partenaire");
        }
    }

    private boolean isAdmin(Set<String> roles) {
        return roles.contains("ADMIN") || roles.contains("OPERATIONS");
    }

    private boolean isRestaurateur(Set<String> roles) {
        return roles.contains("RESTAURATEUR") || roles.contains("RESTAURANT");
    }

    private Set<String> parseRoles(String rolesHeader) {
        if (rolesHeader == null || rolesHeader.isBlank()) {
            return Collections.emptySet();
        }
        return Arrays.stream(rolesHeader.split(","))
                .map(String::trim)
                .map(r -> r.toUpperCase(Locale.ROOT).replace("ROLE_", ""))
                .filter(r -> !r.isEmpty())
                .collect(Collectors.toSet());
    }
}