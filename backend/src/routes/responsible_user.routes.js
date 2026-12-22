const express = require('express');
const router = express.Router();
const responsibleUserController = require('../controllers/responsible_user.controller');

router.get('/', responsibleUserController.listResponsibleUsers);
router.post('/', responsibleUserController.createResponsibleUser);

module.exports = router;
