
package com.example.livraison.repository;

import com.example.livraison.entity.Livraison;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface LivraisonRepository extends JpaRepository<Livraison, Long> {

    @Override
    @EntityGraph(attributePaths = "livreur")
    Optional<Livraison> findById(Long id);

    @Override
    @EntityGraph(attributePaths = "livreur")
    List<Livraison> findAll();

    boolean existsByCommandeId(Long commandeId);

    Optional<Livraison> findByCommandeId(Long commandeId);
}