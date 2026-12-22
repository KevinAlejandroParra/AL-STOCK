const express = require('express');
const movementController = require('../controllers/movement.controller');

const router = express.Router();

router.get('/',    movementController.listMovements);
router.get('/:id', movementController.getMovementById);
router.post('/',   movementController.createMovement);

module.exports = router;
