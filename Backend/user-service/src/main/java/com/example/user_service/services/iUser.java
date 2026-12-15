
package com.example.user_service.services;

import com.example.user_service.entities.User;

import java.util.List;
import java.util.Optional;

public interface iUser {

    User registerUser(User user);

    User addUser(User user);

    List<User> getAllUsers();

    Optional<User> getUserById(Long id);

    User updateUser(User user);

    void deleteUser(Long id);
}
