
CREATE DATABASE IF NOT EXISTS campusfixdb;

USE campusfixdb;

CREATE TABLE IF NOT EXISTS categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS issues (
    id INT AUTO_INCREMENT PRIMARY KEY,
    category_id INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    location VARCHAR(255) NOT NULL,
    status ENUM('Pending', 'In Progress', 'Resolved')
        NOT NULL DEFAULT 'Pending',
    submitted_at DATETIME NOT NULL,
    FOREIGN KEY (category_id) REFERENCES categories(id)
);

INSERT IGNORE INTO categories (name) VALUES
('Maintenance'),
('Equipment'),
('IT and Wi-Fi'),
('Cleaning'),
('Facilities'),
('Other');
