const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'poker_secret_key';

const startAuthService = (app, db) => {
  // Register
  app.post('/auth/register', async (req, res) => {
    const { username, password } = req.body;
    try {
      const result = await db.query(
        'INSERT INTO users (username, password) VALUES ($1, $2) RETURNING id',
        [username, password]
      );
      res.status(201).json({ userId: result.rows[0].id, role: 'director' });
    } catch (err) {
      res.status(400).json({ error: 'Director registration failed' });
    }
  });

  // Login
  app.post('/auth/login', async (req, res) => {
    const { username, password } = req.body;
    try {
      const user = await db.query('SELECT * FROM users WHERE username = $1', [username]);
      
      if (user.rows.length > 0 && user.rows[0].password === password) {
        const token = jwt.sign(
          { id: user.rows[0].id, username, role: 'director' }, 
          JWT_SECRET, 
          { expiresIn: '8h' }
        );
        res.json({ token });
      } else {
        res.status(401).json({ error: 'Invalid admin credentials' });
      }
    } catch (err) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });
};

module.exports = startAuthService;