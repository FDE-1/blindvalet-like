const Player = require('./player.js');

const createPlayer = async (data) => {
  return Player.create(data);
};

const getAllPlayers = async () => {
  return Player.findAll();
};

const getPlayerById = async (id) => {
  return Player.findByPk(id);
};

const updatePlayer = async (id, data) => {
  const player = await Player.findByPk(id);
  if (player) {
    return player.update(data);
  }
  return null;
};

const deletePlayer = async (id) => {
  const result = await Player.destroy({ where: { id } });
  return result > 0;
};



module.exports = {
  createPlayer, getAllPlayers, getPlayerById, updatePlayer, deletePlayer,
};