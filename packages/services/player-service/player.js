const { DataTypes } = require('sequelize');

// La fonction doit accepter l'instance de Sequelize comme argument
module.exports = (sequelize) => {
    const Player = sequelize.define('Player', {
        nom: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        prenom: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        image: {
            type: DataTypes.STRING,
            defaultValue: 'https://placehold.co/100x100/AAAAAA/FFFFFF?text=Player',
        },
    }, {
        // Ajout des timestamps pour une gestion plus propre des dates de création/mise à jour
        timestamps: true,
    });
    
    // Le modèle est retourné pour être utilisé ailleurs
    return Player;
};