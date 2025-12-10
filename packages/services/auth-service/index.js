const { getPlayersCount } = require('@demo/player-service');

const authenticateAndAuthorize = async () => {
  console.log('--- [Auth Service]: Tentative de connexion de l\'utilisateur...');

  const isAuthSuccessful = true;

  if (isAuthSuccessful) {
    console.log('[Auth Service]: Authentification réussie. Tentative d\'appel du Player Service...');

    const playerCount = await getPlayersCount();
    
    console.log(`[Auth Service]: Autorisation accordée. Donnée récupérée : ${playerCount} joueurs.`);
  } else {
    console.log('[Auth Service]: Échec de l\'authentification.');
  }
};

authenticateAndAuthorize();