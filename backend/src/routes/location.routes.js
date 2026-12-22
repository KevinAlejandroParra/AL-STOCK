const express = require('express');
const router = express.Router();
const locationController = require('../controllers/location.controller');

router.get('/', locationController.listLocations);
router.post('/', locationController.createLocation);

module.exports = router;
