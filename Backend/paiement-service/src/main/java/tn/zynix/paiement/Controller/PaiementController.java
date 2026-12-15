package tn.zynix.paiement.Controller;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tn.zynix.paiement.Model.Compensation;
import tn.zynix.paiement.Model.Paiement;
import tn.zynix.paiement.Service.PaiementService;

import java.util.List;

@RestController
@RequestMapping("/api/paiements")
public class PaiementController {

    private final PaiementService service;

    public PaiementController(PaiementService service) {
        this.service = service;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Paiement create(
            @RequestBody Paiement p,
            @RequestHeader(value = "Authorization", required = false) String authorizationHeader,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        return service.create(p, authorizationHeader, emailHeader, usernameHeader, rolesHeader);
    }

    @GetMapping
    public List<Paiement> list(
            @RequestParam(required = false) Long commandeId,
            @RequestParam(required = false) Long clientId,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        return service.listScoped(commandeId, clientId, emailHeader, usernameHeader, rolesHeader);
    }

    @GetMapping("/{id}")
    public Paiement get(
            @PathVariable String id,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        return service.getById(id, emailHeader, usernameHeader, rolesHeader);
    }

    @PutMapping("/{id}")
    public Paiement update(
            @PathVariable String id,
            @RequestBody Paiement p,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        return service.update(id, p, emailHeader, usernameHeader, rolesHeader);
    }

    @PostMapping("/{id}/confirmation")
    public Paiement confirmer(
            @PathVariable String id,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        return service.confirmer(id, emailHeader, usernameHeader, rolesHeader);
    }

    @GetMapping("/{id}/compensations")
    public Compensation getCompensation(
            @PathVariable String id,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        Compensation c = service.getById(id, emailHeader, usernameHeader, rolesHeader).getCompensation();
        if (c == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Pas de compensation");
        }
        return c;
    }

    @PostMapping("/{id}/compensations")
    @ResponseStatus(HttpStatus.CREATED)
    public Paiement addCompensation(
            @PathVariable String id,
            @RequestBody Compensation c,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        return service.ajouterCompensation(id, c, emailHeader, usernameHeader, rolesHeader);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(
            @PathVariable String id,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        service.delete(id, emailHeader, usernameHeader, rolesHeader);
    }
}