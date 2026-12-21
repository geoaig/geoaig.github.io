-- Lightroom-Classic-Zusatzmodul: Fotos direkt auf georgaigner.net übernehmen
return {
  LrSdkVersion = 10.0,
  LrSdkMinimumVersion = 10.0,
  LrToolkitIdentifier = 'net.georgaigner.website',
  LrPluginName = 'georgaigner.net',
  LrExportServiceProvider = {
    title = 'georgaigner.net',
    file = 'ExportServiceProvider.lua',
  },
  VERSION = { major = 1, minor = 0, revision = 0 },
}
