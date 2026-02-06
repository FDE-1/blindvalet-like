const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'poker_secret_key';

const authenticateJWT = (req, res, next) => {
  const authHeader = req.headers.authorization;

  // Check Authorization
  if (!authHeader) {
    return res.status(401).json({ error: 'Unauthorized: No token provided' });
  }

  const token = authHeader.split(' ')[1];

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res
        .status(403)
        .json({ error: 'Forbidden: Invalid or expired token' });
    }

    req.user = user;
    next();
  });
};

module.exports = { authenticateJWT };