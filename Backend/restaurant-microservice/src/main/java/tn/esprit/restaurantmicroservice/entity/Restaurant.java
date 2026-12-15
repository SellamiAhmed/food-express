package tn.esprit.restaurantmicroservice.entity;

import jakarta.persistence.*;
import tn.esprit.restaurantmicroservice.enums.StatutRestaurant;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "restaurant")
public class Restaurant {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String nom;

    @Column(nullable = false, unique = true)
    private String email;

    @Column(nullable = false)
    private String adresse;

    @Column(nullable = false)
    private String telephone;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private StatutRestaurant statut;

    private String description;

    @Column(name = "partenaire_id", nullable = false)
    private Long partenaireId;

    @Column(name = "owner_email", nullable = false)
    private String ownerEmail;

    @Column(name = "date_creation", nullable = false, updatable = false)
    private LocalDateTime dateCreation;

    @OneToMany(mappedBy = "restaurant", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<Produit> produits = new ArrayList<>();

    public Restaurant() {
    }

    public Restaurant(String nom, String email, String adresse, String telephone, StatutRestaurant statut, String description, Long partenaireId) {
        this.nom = nom;
        this.email = email;
        this.adresse = adresse;
        this.telephone = telephone;
        this.statut = statut != null ? statut : StatutRestaurant.EN_ATTENTE_VALIDATION;
        this.description = description;
        this.partenaireId = partenaireId;
    }

    @PrePersist
    protected void onCreate() {
        this.dateCreation = LocalDateTime.now();
        if (this.statut == null) {
            this.statut = StatutRestaurant.EN_ATTENTE_VALIDATION;
        }
    }

    public void addProduit(Produit produit) {
        produits.add(produit);
        produit.setRestaurant(this);
    }

    public void removeProduit(Produit produit) {
        produits.remove(produit);
        produit.setRestaurant(null);
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getNom() { return nom; }
    public void setNom(String nom) { this.nom = nom; }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }

    public String getAdresse() { return adresse; }
    public void setAdresse(String adresse) { this.adresse = adresse; }

    public String getTelephone() { return telephone; }
    public void setTelephone(String telephone) { this.telephone = telephone; }

    public StatutRestaurant getStatut() { return statut; }
    public void setStatut(StatutRestaurant statut) { this.statut = statut; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public Long getPartenaireId() { return partenaireId; }
    public void setPartenaireId(Long partenaireId) { this.partenaireId = partenaireId; }

    public LocalDateTime getDateCreation() { return dateCreation; }
    public void setDateCreation(LocalDateTime dateCreation) { this.dateCreation = dateCreation; }

    public List<Produit> getProduits() { return produits; }
    public void setProduits(List<Produit> produits) { this.produits = produits; }
}