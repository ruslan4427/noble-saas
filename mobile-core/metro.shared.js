// Metro setup for a Noble app (mobile/, mobile-business/). Both import ../shared (API contracts, also used by the
// web) and ../mobile-core (theme, ui, session, http). Packages imported from those folders must resolve from the
// app's own node_modules: on EAS Build only the app folder is installed, and locally the repo root has the web's
// node_modules with other versions (a second React would break the app).
const path = require('path')

// getDefaultConfig comes from the app (this folder has no node_modules of its own).
module.exports = function nobleMetroConfig(appDir, getDefaultConfig) {
  const config = getDefaultConfig(appDir)
  const outside = [path.resolve(appDir, '../shared'), path.resolve(appDir, '../mobile-core')]
  config.watchFolders = [...(config.watchFolders ?? []), ...outside]
  config.resolver.nodeModulesPaths = [path.resolve(appDir, 'node_modules')]
  const anchor = path.join(appDir, 'index.ts')
  const bare = (name) => !name.startsWith('.') && !path.isAbsolute(name)
  config.resolver.resolveRequest = (ctx, name, platform) => {
    const from = ctx.originModulePath
    if (bare(name) && outside.some((dir) => from.startsWith(dir + path.sep))) {
      return ctx.resolveRequest({ ...ctx, originModulePath: anchor }, name, platform)
    }
    return ctx.resolveRequest(ctx, name, platform)
  }
  return config
}
