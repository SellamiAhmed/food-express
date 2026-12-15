package tn.zynix.paiement.Service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tn.zynix.paiement.Model.Compensation;
import tn.zynix.paiement.Model.Paiement;
import tn.zynix.paiement.Model.StatutPaiement;
import tn.zynix.paiement.Repository.PaiementRepository;

import java.time.LocalDateTime;

@Service
public class CompensationService {

    private final PaiementRepository paiementRepository;

    public CompensationService(PaiementRepository paiementRepository) {
        this.paiementRepository = paiementRepository;
    }

    public Paiement appliquerCompensation(String paiementId, Compensation compensation) {
        Paiement paiement = paiementRepository.findById(paiementId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Paiement introuvable"));

        return sauvegarderCompensation(paiement, compensation);
    }

    public Paiement appliquerCompensationParCommande(Long commandeId, Compensation compensation) {
        Paiement paiement = paiementRepository.findByCommandeId(commandeId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Paiement introuvable pour la commande: " + commandeId
                ));

        return sauvegarderCompensation(paiement, compensation);
    }

    public Compensation getCompensation(String paiementId) {
        Paiement paiement = paiementRepository.findById(paiementId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Paiement introuvable"));

        if (paiement.getCompensation() == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Aucune compensation pour ce paiement");
        }
        return paiement.getCompensation();
    }

    private Paiement sauvegarderCompensation(Paiement paiement, Compensation input) {
        if (paiement.getCompensation() != null || paiement.getStatut() == StatutPaiement.REMBOURSE) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Compensation deja appliquee");
        }
        if (input == null || input.getMontant() <= 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Montant de compensation invalide");
        }
        if (input.getMontant() > paiement.getMontant()) {
            throw new ResponseStatusException(
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    "Le montant de compensation depasse le montant paye"
            );
        }

        Compensation compensation = new Compensation();
        compensation.setMontant(input.getMontant());
        compensation.setMotif(
                (input.getMotif() == null || input.getMotif().isBlank())
                        ? "Compensation / remboursement"
                        : input.getMotif().trim()
        );
        compensation.setDateCompensation(LocalDateTime.now());

        paiement.setCompensation(compensation);
        paiement.setStatut(StatutPaiement.REMBOURSE);
        return paiementRepository.save(paiement);
    }
}