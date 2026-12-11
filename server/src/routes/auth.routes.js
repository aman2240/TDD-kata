const { Router } = require('express');
const { loginUser, registerUser } = require('../services/auth.service');

const authRouter = Router();

authRouter.post('/register', async (req, res, next) => {
  try {
    const result = await registerUser(req.body);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const result = await loginUser(req.body);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

module.exports = { authRouter };
