package com.example.livraison.service;

import com.example.livraison.entity.Livreur;
import com.example.livraison.repository.LivreurRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
public class LivreurService {

    private final LivreurRepository livreurRepository;

    public LivreurService(LivreurRepository livreurRepository) {
        this.livreurRepository = livreurRepository;
    }

    public List<Livreur> getAllLivreurs() {
        return livreurRepository.findAll();
    }

    public Livreur getLivreurById(Long id) {
        return livreurRepository.findById(id)
                .orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.NOT_FOUND, "Livreur not found with id: " + id));
    }

    public Livreur createLivreur(Livreur livreur) {
        livreur.setId(null);
        return livreurRepository.save(livreur);
    }

    public Livreur updateLivreur(Long id, Livreur updatedLivreur) {
        Livreur livreur = getLivreurById(id);

        livreur.setclientid(updatedLivreur.getclientid());
        livreur.setTypeVehicule(updatedLivreur.getTypeVehicule());
        livreur.setDisponible(updatedLivreur.isDisponible());
        livreur.setLatitude(updatedLivreur.getLatitude());
        livreur.setLongitude(updatedLivreur.getLongitude());

        return livreurRepository.save(livreur);
    }

    public void deleteLivreur(Long id) {
        Livreur livreur = getLivreurById(id);
        livreurRepository.delete(livreur);
    }
}