// The app imports the API contract from ../shared (the same file the web uses). Metro must watch that folder,
// and packages imported there (zod) must resolve from this app's node_modules: on Expo Build only mobile/ is
// installed, not the web's node_modules at the repo root.
const { getDefaultConfig } = require('expo/metro-config')
const path = require('path')

const config = getDefaultConfig(__dirname)
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, '../shared')]
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules')]

module.exports = config
