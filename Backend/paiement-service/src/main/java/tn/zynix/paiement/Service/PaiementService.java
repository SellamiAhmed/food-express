package tn.zynix.paiement.Service;

import feign.FeignException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tn.zynix.paiement.Client.CommandeClient;
import tn.zynix.paiement.Client.RestaurantClient;
import tn.zynix.paiement.Client.UtilisateurClient;
import tn.zynix.paiement.Model.Compensation;
import tn.zynix.paiement.Model.Paiement;
import tn.zynix.paiement.Model.StatutPaiement;
import tn.zynix.paiement.Repository.PaiementRepository;

import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class PaiementService {

    private static final Logger log = LoggerFactory.getLogger(PaiementService.class);

    private final PaiementRepository repo;
    private final CommandeClient commandeClient;
    private final UtilisateurClient utilisateurClient;
    private final RestaurantClient restaurantClient;
    private final CompensationService compensationService;

    @Value("${app.commande.verification:false}")
    private boolean verificationActive;

    public PaiementService(
            PaiementRepository repo,
            CommandeClient commandeClient,
            UtilisateurClient utilisateurClient,
            RestaurantClient restaurantClient,
            CompensationService compensationService
    ) {
        this.repo = repo;
        this.commandeClient = commandeClient;
        this.utilisateurClient = utilisateurClient;
        this.restaurantClient = restaurantClient;
        this.compensationService = compensationService;
    }

    private void verifierCommande(
            Long commandeId,
            String authorization,
            String emailHeader,
            String usernameHeader,
            String rolesHeader
    ) {
        if (!verificationActive) {
            return;
        }
        if (commandeId == null) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "commandeId obligatoire");
        }
        try {
            commandeClient.getCommande(commandeId, authorization, emailHeader, usernameHeader, rolesHeader);
        } catch (FeignException.NotFound e) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Commande introuvable: " + commandeId);
        } catch (FeignException e) {
            log.error("Echec appel Feign commande-service pour commandeId={} : status={}, body={}",
                    commandeId, e.status(), e.contentUTF8(), e);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Service Commande indisponible");
        }
    }

    public Paiement create(
            Paiement p,
            String authorization,
            String emailHeader,
            String usernameHeader,
            String rolesHeader
    ) {
        if (p.getMontant() <= 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Montant invalide");
        }

        Set<String> roles = parseRoles(rolesHeader);
        Long effectiveClientId = p.getClientId();

        if (!isAdmin(roles)) {
            UtilisateurClient.UtilisateurMeDto currentUser = resolveCurrentUser(emailHeader, usernameHeader, rolesHeader);
            if (currentUser == null || currentUser.id() == null) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Utilisateur authentifie introuvable");
            }
            if ("Bloque".equalsIgnoreCase(currentUser.statut())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Client bloque");
            }
            effectiveClientId = currentUser.id();
        }

        verifierCommande(p.getCommandeId(), authorization, emailHeader, usernameHeader, rolesHeader);

        if (p.getCommandeId() != null && repo.findByCommandeId(p.getCommandeId()).isPresent()) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Un paiement existe deja pour la commande: " + p.getCommandeId()
            );
        }

        p.setId(null);
        p.setClientId(effectiveClientId);
        p.setCompensation(null);
        p.setStatut(StatutPaiement.EN_ATTENTE);
        p.setDatePaiement(LocalDateTime.now());
        return repo.save(p);
    }

    public Paiement getById(String id, String emailHeader, String usernameHeader, String rolesHeader) {
        Paiement paiement = getByIdInternal(id);
        assertCanAccessPaiement(paiement, emailHeader, usernameHeader, rolesHeader);
        return paiement;
    }

    public List<Paiement> listScoped(
            Long commandeId,
            Long clientId,
            String emailHeader,
            String usernameHeader,
            String rolesHeader
    ) {
        Set<String> roles = parseRoles(rolesHeader);

        if (isAdmin(roles)) {
            if (commandeId != null) return List.of(getByCommande(commandeId));
            if (clientId != null) return getByClient(clientId);
            return getAll();
        }

        if (isRestaurateur(roles)) {
            List<Long> ownedRestaurantIds = resolveOwnedRestaurantIds(emailHeader, usernameHeader, rolesHeader);
            if (ownedRestaurantIds.isEmpty()) {
                return List.of();
            }
            return repo.findAll().stream()
                    .filter(p -> commandeId == null || commandeId.equals(p.getCommandeId()))
                    .filter(p -> clientId == null || clientId.equals(p.getClientId()))
                    .filter(p -> isCommandeInOwnedRestaurants(
                            p.getCommandeId(), ownedRestaurantIds, null, emailHeader, usernameHeader, rolesHeader
                    ))
                    .toList();
        }

        UtilisateurClient.UtilisateurMeDto currentUser = resolveCurrentUser(emailHeader, usernameHeader, rolesHeader);
        if (currentUser == null || currentUser.id() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Utilisateur authentifie introuvable");
        }
        Long currentUserId = currentUser.id();
        if (clientId != null && !currentUserId.equals(clientId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Acces refuse aux paiements d'un autre client");
        }

        return repo.findByClientId(currentUserId).stream()
                .filter(p -> commandeId == null || commandeId.equals(p.getCommandeId()))
                .toList();
    }

    public Paiement update(String id, Paiement data, String emailHeader, String usernameHeader, String rolesHeader) {
        Paiement p = getByIdInternal(id);
        assertCanAccessPaiement(p, emailHeader, usernameHeader, rolesHeader);
        if (data.getMontant() > 0) {
            p.setMontant(data.getMontant());
        }
        if (data.getType() != null) {
            p.setType(data.getType());
        }
        if (data.getStatut() != null) {
            p.setStatut(data.getStatut());
        }
        return repo.save(p);
    }

    public Paiement confirmer(String id, String emailHeader, String usernameHeader, String rolesHeader) {
        Paiement p = getByIdInternal(id);
        assertCanAccessPaiement(p, emailHeader, usernameHeader, rolesHeader);
        if (p.getStatut() != StatutPaiement.EN_ATTENTE) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Deja traite");
        }
        p.setStatut(StatutPaiement.ACCEPTE);
        p.setDatePaiement(LocalDateTime.now());
        return repo.save(p);
    }

    public Paiement ajouterCompensation(
            String id,
            Compensation c,
            String emailHeader,
            String usernameHeader,
            String rolesHeader
    ) {
        Paiement p = getByIdInternal(id);
        assertCanAccessPaiement(p, emailHeader, usernameHeader, rolesHeader);
        return compensationService.appliquerCompensation(id, c);
    }

    public void delete(String id, String emailHeader, String usernameHeader, String rolesHeader) {
        Paiement p = getByIdInternal(id);
        assertCanAccessPaiement(p, emailHeader, usernameHeader, rolesHeader);
        repo.deleteById(id);
    }

    private Paiement getByIdInternal(String id) {
        return repo.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Paiement introuvable"));
    }

    private Paiement getByCommande(Long commandeId) {
        return repo.findByCommandeId(commandeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Paiement introuvable"));
    }

    private List<Paiement> getByClient(Long clientId) {
        return repo.findByClientId(clientId);
    }

    private List<Paiement> getAll() {
        return repo.findAll();
    }

    private void assertCanAccessPaiement(
            Paiement paiement,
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
            if (!ownedRestaurantIds.isEmpty() && isCommandeInOwnedRestaurants(
                    paiement.getCommandeId(), ownedRestaurantIds, null, emailHeader, usernameHeader, rolesHeader
            )) {
                return;
            }
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Acces refuse a ce paiement");
        }

        UtilisateurClient.UtilisateurMeDto currentUser = resolveCurrentUser(emailHeader, usernameHeader, rolesHeader);
        if (currentUser != null && currentUser.id() != null && currentUser.id().equals(paiement.getClientId())) {
            return;
        }

        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Acces refuse a ce paiement");
    }

    private boolean isCommandeInOwnedRestaurants(
            Long commandeId,
            List<Long> ownedRestaurantIds,
            String authorization,
            String emailHeader,
            String usernameHeader,
            String rolesHeader
    ) {
        if (commandeId == null || ownedRestaurantIds.isEmpty()) {
            return false;
        }
        try {
            Object commandeObj = commandeClient.getCommande(
                    commandeId, authorization, emailHeader, usernameHeader, rolesHeader
            );
            if (commandeObj == null) {
                return false;
            }
            if (commandeObj instanceof Map<?, ?> map) {
                Object restId = map.get("restaurantId");
                if (restId instanceof Number num) {
                    return ownedRestaurantIds.contains(num.longValue());
                }
            }
            return false;
        } catch (FeignException ex) {
            return false;
        }
    }

    private UtilisateurClient.UtilisateurMeDto resolveCurrentUser(
            String emailHeader,
            String usernameHeader,
            String rolesHeader
    ) {
        if ((emailHeader == null || emailHeader.isBlank()) && (usernameHeader == null || usernameHeader.isBlank())) {
            return null;
        }
        try {
            return utilisateurClient.getCurrentUser(emailHeader, usernameHeader, rolesHeader);
        } catch (FeignException ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Service utilisateur indisponible");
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
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Service restaurant indisponible");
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