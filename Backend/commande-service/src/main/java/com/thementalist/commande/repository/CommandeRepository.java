package com.thementalist.commande.repository;

import com.thementalist.commande.entity.Commande;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface CommandeRepository extends JpaRepository<Commande, Long> {

    List<Commande> findByClientIdOrderByDateCreationDesc(Long clientId);

    List<Commande> findByRestaurantIdOrderByDateCreationDesc(Long restaurantId);
    List<Commande> findByRestaurantIdInOrderByDateCreationDesc(Collection<Long> restaurantIds);
}