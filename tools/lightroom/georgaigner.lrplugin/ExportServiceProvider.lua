-- Exportiert die gewählten Fotos in einen Zwischenordner und übergibt sie an importieren.mjs.
-- Verkleinern, Metadaten entfernen und Seiten bauen passiert dort, wie beim Hochladen im Editor.
local LrDialogs = import 'LrDialogs'
local LrFileUtils = import 'LrFileUtils'
local LrPathUtils = import 'LrPathUtils'
local LrTasks = import 'LrTasks'
local LrView = import 'LrView'

-- Das Zusatzmodul liegt im Projekt unter tools/lightroom/georgaigner.lrplugin
local skript = LrPathUtils.child(LrPathUtils.parent(_PLUGIN.path), 'importieren.mjs')

local function tempDatei(name)
  return LrPathUtils.child(LrPathUtils.getStandardFilePath('temp'), 'georgaigner-' .. name)
end

local function loeschen(pfad)
  if LrFileUtils.exists(pfad) then LrFileUtils.delete(pfad) end
end

local function lies(pfad)
  local datei = io.open(pfad, 'r')
  if not datei then return '' end
  local text = datei:read('*a')
  datei:close()
  return text
end

local function node(argumente)
  return LrTasks.execute('node "' .. skript .. '" ' .. argumente)
end

-- Zeilenumbrüche und Tabulatoren würden den Auftrag zerlegen
local function einzeilig(text)
  return (tostring(text or ''):gsub('[\t\r\n]+', ' '))
end

local function ladeZiele(eigenschaften)
  LrTasks.startAsyncTask(function()
    local ausgabe = tempDatei('ziele.txt')
    loeschen(ausgabe)
    node('liste "' .. ausgabe .. '"')
    local liste = {}
    for zeile in lies(ausgabe):gmatch('[^\r\n]+') do
      local wert, titel = zeile:match('^([^\t]+)\t(.+)$')
      if wert then liste[#liste + 1] = { value = wert, title = titel } end
    end
    eigenschaften.ga_zielListe = liste
    if #liste == 0 then
      LrDialogs.message('georgaigner.net', 'Die Alben konnten nicht gelesen werden. Ist Node.js installiert und liegt das Zusatzmodul noch im Website-Ordner?', 'critical')
    end
  end)
end

return {
  hideSections = { 'exportLocation', 'fileNaming', 'video' },
  allowFileFormats = { 'JPEG' },
  allowColorSpaces = { 'sRGB' },
  canExportVideo = false,

  exportPresetFields = {
    { key = 'ga_ziel', default = '' },
    { key = 'ga_bildtext', default = '' },
    { key = 'ga_copyright', default = '' },
    { key = 'ga_ersetzen', default = true },
  },

  startDialog = function(eigenschaften)
    eigenschaften.ga_zielListe = {}
    ladeZiele(eigenschaften)
  end,

  sectionsForTopOfDialog = function(f, eigenschaften)
    local bind = LrView.bind
    local breite = LrView.share 'ga_beschriftung'
    return {
      {
        title = 'georgaigner.net',
        f:row {
          f:static_text { title = 'Album und Thema:', width = breite, alignment = 'right' },
          f:popup_menu { value = bind 'ga_ziel', items = bind 'ga_zielListe', width_in_chars = 30 },
        },
        f:row {
          f:static_text { title = 'Bildtext aus:', width = breite, alignment = 'right' },
          f:popup_menu {
            value = bind 'ga_bildtext',
            items = {
              { title = 'kein Bildtext', value = '' },
              { title = 'Titel', value = 'title' },
              { title = 'Bildunterschrift', value = 'caption' },
            },
          },
        },
        f:row {
          f:static_text { title = 'Copyright:', width = breite, alignment = 'right' },
          f:edit_field { value = bind 'ga_copyright', width_in_chars = 30 },
        },
        f:row {
          f:static_text { title = '', width = breite },
          f:static_text { title = 'Nur für Fotos, die nicht von dir sind. Sonst leer lassen.' },
        },
        f:row {
          f:static_text { title = '', width = breite },
          f:checkbox { title = 'Schon importierte Aufnahme durch die neue Fassung ersetzen', value = bind 'ga_ersetzen' },
        },
        f:row {
          f:static_text { title = '', width = breite },
          f:static_text { title = 'Die Fotos erscheinen in der Vorschau. Online gehen sie erst über den Editor.' },
        },
      },
    }
  end,

  -- Feste Vorgaben: groß genug für die Website, mit Kameradaten (für die Info-Anzeige), ohne Ortsangaben
  updateExportSettings = function(einstellungen)
    einstellungen.LR_format = 'JPEG'
    einstellungen.LR_jpeg_quality = 0.92
    einstellungen.LR_export_colorSpace = 'sRGB'
    einstellungen.LR_size_doConstrain = true
    einstellungen.LR_size_resizeType = 'longEdge'
    einstellungen.LR_size_units = 'pixels'
    einstellungen.LR_size_maxWidth = 2400
    einstellungen.LR_size_maxHeight = 2400
    einstellungen.LR_embeddedMetadataOption = 'all'
    einstellungen.LR_removeLocationMetadata = true
  end,

  processRenderedPhotos = function(_, exportContext)
    local einstellungen = exportContext.propertyTable
    if not einstellungen.ga_ziel or einstellungen.ga_ziel == '' then
      LrDialogs.message('georgaigner.net', 'Bitte zuerst im Export-Fenster Album und Thema wählen.', 'critical')
      return
    end

    local anzahl = exportContext.exportSession:countRenditions()
    local fortschritt = exportContext:configureProgress {
      title = 'georgaigner.net: ' .. anzahl .. (anzahl == 1 and ' Foto' or ' Fotos'),
    }

    local zeilen = { einstellungen.ga_ziel, einzeilig(einstellungen.ga_copyright), einstellungen.ga_ersetzen and '1' or '0' }
    local dateien = {}
    for _, rendition in exportContext:renditions { stopIfCanceled = true } do
      local ok, pfad = rendition:waitForRender()
      if ok then
        local foto = rendition.photo
        local name = foto:getFormattedMetadata('fileName') or LrPathUtils.leafName(pfad)
        local text = ''
        if einstellungen.ga_bildtext ~= '' then text = foto:getFormattedMetadata(einstellungen.ga_bildtext) end
        zeilen[#zeilen + 1] = pfad .. '\t' .. einzeilig(name) .. '\t' .. einzeilig(text)
        dateien[#dateien + 1] = pfad
      end
    end
    if #dateien == 0 or fortschritt:isCanceled() then return end

    local auftrag, ergebnis = tempDatei('auftrag.txt'), tempDatei('ergebnis.txt')
    loeschen(ergebnis)
    local datei = io.open(auftrag, 'w')
    datei:write(table.concat(zeilen, '\n'))
    datei:close()

    fortschritt:setCaption('Fotos werden für die Website vorbereitet …')
    local code = node('import "' .. auftrag .. '" "' .. ergebnis .. '"')
    local meldung = lies(ergebnis)
    if meldung == '' then meldung = 'Das Import-Skript ließ sich nicht starten. Ist Node.js installiert?' end

    loeschen(auftrag)
    loeschen(ergebnis)
    for _, pfad in ipairs(dateien) do loeschen(pfad) end
    fortschritt:done()
    LrDialogs.message('georgaigner.net', meldung, code == 0 and 'info' or 'critical')
  end,
}
