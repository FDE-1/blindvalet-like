## blindvalet-like (Poker Tournament Manager)

This repository hosts a project aiming to **recreate the core features and management tools** of the Blind Valet poker tournament software, built entirely with **Node.js** and utilizing **MySQL** for persistent data and **Redis** for real-time performance.

---

### 📝 Project Overview

This application serves as a comprehensive management tool for organizing and running live or online poker tournaments (e.g., Texas Hold'em). The goal is to provide reliable, real-time control over the tournament structure, player registration, and table assignments.

### ✨ Core Features

The project is structured around four main functional areas:

#### 1. Tournament Creation & Management
* **Create Tournament:** Define key parameters (buy-in, starting chips, structure type, prize pool distribution).
* **Tournament Status Control:** Start, pause, resume, and end the active tournament.
* **Multi-Day/Break Management:** Configure scheduled breaks and multi-day structures.

#### 2. Time & Blind Management
* **Configurable Blind Structure:** Define levels for Small Blind (SB), Big Blind (BB), and Ante.
* **Automated Clock:** Real-time countdown timer for the current blind level.
* **Dynamic Updates:** Automatic or manual blind level advancement and display of chip denominations to be colored up (removed).

#### 3. Player Registration & Management
* **Player Registration:** Quickly register new players or re-entries.
* **Chip Management:** Record initial chip counts, re-entries, and add-ons.
* **Player Status:** Track active players, eliminations, and current seat assignment.

#### 4. Table & Seat Management
* **Automatic Seating:** Generate random or optimized seat assignments upon tournament start.
* **Table Balancing:** Automated or suggested movement of players to balance table sizes as players are eliminated.
* **Table Tracking:** Management of open/closed tables, current dealer position, and total seats remaining.

### 🛠️ Technology Stack

This project leverages a powerful and modern JavaScript stack:

* **Backend (Server):** **Node.js** with **Express.js** for handling API requests and business logic.
* **Database (Persistent Storage):** **MySQL** for structured and reliable storage of tournament history, player profiles, and blind structures.
* **Caching/Real-time:** **Redis** for:
    * Storing and rapidly retrieving the current **blind timer** state.
    * Managing **real-time player/table data** for quick updates.
* **Code Quality:** **ESLint** is configured for maintaining clean, consistent, and error-free JavaScript code.
* **Front-end:** (TBD, but will consume the Node.js API, likely using a modern JS framework like React/Vue).

### 🚀 Getting Started

Follow these steps to set up and run the project locally.

#### Prerequisites

* **Node.js** 
* **MySQL Server** 
* **Redis Server** 
* **yarn**

#### Installation

1.  **Clone the repository:**
    ```bash
    git clone [https://github.com/FDE-1/blindvalet-poker.git](https://github.com/FDE-1/blindvalet-poker.git)
    cd blindvalet-poker
    ```

2.  **Install dependencies:**
    ```bash
    yarn install
    ```

3.  **Configure Environment Variables:**

    Create a `.env` file in the root directory and add your credentials and configuration.

    ```
    # --- Server Configuration ---
    PORT=3333

    # --- MySQL Database Configuration ---
    DB_HOST=localhost
    DB_USER=root
    DB_PASSWORD=your_mysql_password
    DB_NAME=poker_manager_db

    # --- Redis Configuration ---
    REDIS_HOST=127.0.0.1
    REDIS_PORT=6379

    ```
    *Ensure your MySQL database and tables are initialized (refer to the `SQL_SETUP.md` file).*

#### Running the Project

1.  **Run the application:**
    ```bash
     yarn start
    ```
2.  The backend server will start on the configured port (e.g., `http://localhost:3333`).

---

### 📄 License

Distributed under the MIT License. See `LICENSE` for more information.