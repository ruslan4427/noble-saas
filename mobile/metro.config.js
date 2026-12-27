// Shared Metro setup: see ../mobile-core/metro.shared.js (imports from ../shared and ../mobile-core).
const { getDefaultConfig } = require('expo/metro-config')

module.exports = require('../mobile-core/metro.shared.js')(__dirname, getDefaultConfig)
