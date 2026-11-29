import { useEffect, useRef, useState } from 'react'
import { FiDownload, FiLock } from 'react-icons/fi'
import leadership from '../assets/mychoice/leadership.webp'
import facts from '../assets/mychoice/facts.webp'
import './MyChoice.css'

const DESIGNS = [
  { id: 'leadership', label: 'Leadership and results', src: leadership, width: 1087, height: 1447 },
  { id: 'facts', label: 'Facts and the record', src: facts, width: 1086, height: 1448 },
]

// Both designs have the same frame and nameplate placement in the original artwork.
const PORTRAIT = { x: 811, y: 550, radiusX: 260, radiusY: 265 }
const DEFAULT_FRAMING = { zoom: 100, horizontal: 0, vertical: 0 }
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_PHOTO_SIZE = 20 * 1024 * 1024

async function loadImage(src) {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

function drawPreview(canvas, artwork, photo, text, framing) {
  const context = canvas.getContext('2d')
  if (!context) return false

  context.drawImage(artwork, 0, 0)
  if (photo) {
    const { x, y, radiusX, radiusY } = PORTRAIT
    const coverScale = Math.max(radiusX * 2 / photo.naturalWidth, radiusY * 2 / photo.naturalHeight)
    const scale = coverScale * framing.zoom / 100
    const width = photo.naturalWidth * scale
    const height = photo.naturalHeight * scale
    const offsetX = (width / 2 - radiusX) * framing.horizontal / 100
    const offsetY = (height / 2 - radiusY) * framing.vertical / 100

    context.save()
    context.beginPath()
    context.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2)
    context.clip()
    context.drawImage(photo, x - width / 2 + offsetX, y - height / 2 + offsetY, width, height)
    context.restore()
  }

  const caption = text || 'YOUR NAME HERE'
  const maxWidth = 420
  const typeface = '"Arial Narrow", Arial, sans-serif'
  const fontSize = 58
  context.font = `bold ${fontSize}px ${typeface}`
  const textWidth = context.measureText(caption).width
  const fittedSize = Math.min(fontSize, Math.floor(fontSize * maxWidth / textWidth))
  context.font = `bold ${text ? fittedSize : fontSize}px ${typeface}`
  context.fillStyle = '#0b4419'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(caption, 812, 906, maxWidth)
  return true
}

export default function MyChoicePage() {
  const [design, setDesign] = useState(DESIGNS[0])
  const [artwork, setArtwork] = useState(null)
  const [designError, setDesignError] = useState('')
  const [photo, setPhoto] = useState(null)
  const [photoLoading, setPhotoLoading] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const [text, setText] = useState('')
  const [framing, setFraming] = useState(DEFAULT_FRAMING)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const canvasRef = useRef(null)
  const photoRequest = useRef(0)
  const activeArtwork = artwork?.design === design ? artwork.image : null
  const caption = text.trim()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  useEffect(() => {
    let current = true
    setDesignError('')
    loadImage(design.src).then(image => {
      if (current) setArtwork({ design, image })
    }).catch(() => {
      if (current) setDesignError('This design could not load. Try switching designs or refreshing the page.')
    })
    return () => { current = false }
  }, [design])

  useEffect(() => () => { photoRequest.current += 1 }, [])

  useEffect(() => {
    if (activeArtwork) drawPreview(canvasRef.current, activeArtwork, photo, caption, framing)
  }, [activeArtwork, photo, caption, framing])

  async function choosePhoto(event) {
    const input = event.currentTarget
    const file = input.files[0]
    if (!file) return

    const request = ++photoRequest.current
    setPhoto(null)
    setPhotoError('')
    setExportError('')
    setPhotoLoading(false)
    if ((file.type && !PHOTO_TYPES.includes(file.type)) || file.size > MAX_PHOTO_SIZE) {
      setPhotoError('Choose a JPG, PNG, or WebP photo up to 20 MB.')
      input.value = ''
      return
    }

    setPhotoLoading(true)
    const url = URL.createObjectURL(file)
    try {
      const image = await loadImage(url)
      if (request !== photoRequest.current) return
      setPhoto(image)
      setFraming(DEFAULT_FRAMING)
    } catch {
      if (request !== photoRequest.current) return
      setPhotoError('This photo could not be opened. Try another JPG, PNG, or WebP file.')
      input.value = ''
    } finally {
      URL.revokeObjectURL(url)
      if (request === photoRequest.current) setPhotoLoading(false)
    }
  }

  async function download(event) {
    event.preventDefault()
    if (!activeArtwork || !photo || !caption || exporting) return

    setExportError('')
    setExporting(true)
    try {
      const canvas = canvasRef.current
      if (!drawPreview(canvas, activeArtwork, photo, caption, framing)) throw new Error('Canvas unavailable')
      const image = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
      if (!image) throw new Error('Image export failed')

      const url = URL.createObjectURL(image)
      const link = document.createElement('a')
      link.href = url
      link.download = `rtifn-mychoice-${design.id}.png`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
    } catch {
      setExportError('The picture could not be downloaded. Please try again.')
    } finally {
      setExporting(false)
    }
  }

  function updateFraming(event) {
    const { name, value } = event.currentTarget
    setFraming(previous => ({ ...previous, [name]: Number(value) }))
  }

  return (
    <>
      <header className="page-banner">
        <h1 className="font-display text-4xl font-black text-white md:text-5xl">MyChoice</h1>
        <p className="mx-auto mt-3 max-w-xl text-lg text-green-100">Create a display picture with your photo and a name or short message.</p>
      </header>

      <div className="mychoice-workspace">
        <form className="mychoice-grid" onSubmit={download}>
          <div className="mychoice-panel mychoice-fields">
            <fieldset className="mychoice-designs">
              <legend>Choose a design</legend>
              <div className="mychoice-options">
                {DESIGNS.map(option => (
                  <label className="mychoice-option" key={option.id}>
                    <input
                      type="radio"
                      name="design"
                      value={option.id}
                      checked={design === option}
                      onChange={() => { setDesign(option); setExportError('') }}
                    />
                    <span className="mychoice-option-card">
                      <img src={option.src} width={option.width} height={option.height} alt="" />
                      <span>{option.label}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-gray-800" htmlFor="mychoice-photo">Your photo</label>
              <input
                id="mychoice-photo"
                className="input-field mychoice-file"
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={choosePhoto}
                aria-describedby={photoError ? 'mychoice-photo-help mychoice-photo-error' : 'mychoice-photo-help'}
                aria-invalid={photoError ? true : undefined}
              />
              <p className="mychoice-hint" id="mychoice-photo-help">JPG, PNG, or WebP up to 20 MB.</p>
              {photoLoading && <p className="mychoice-hint" role="status">Opening your photo…</p>}
              {photoError && <p className="mychoice-error" id="mychoice-photo-error" role="alert">{photoError}</p>}
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-gray-800" htmlFor="mychoice-text">Name or short message</label>
              <input
                id="mychoice-text"
                className="input-field"
                type="text"
                maxLength={44}
                required
                value={text}
                onChange={event => { setText(event.target.value); setExportError('') }}
                placeholder="Enter the text to put on your picture"
                aria-describedby="mychoice-text-help"
              />
              <p className="mychoice-hint" id="mychoice-text-help">Up to 44 characters.</p>
            </div>

            <p className="mychoice-privacy">
              <FiLock size={16} aria-hidden="true" />
              Your photo and text stay on your device.
            </p>
          </div>

          <div className="mychoice-panel mychoice-preview">
            <h2>Live preview</h2>
            <div className="mychoice-stage">
              <canvas
                ref={canvasRef}
                width={design.width}
                height={design.height}
                className={activeArtwork ? undefined : 'mychoice-canvas-loading'}
                role="img"
                aria-label={`${design.label} design${caption ? ` with the text ${caption}` : ''}`}
              />
              {!activeArtwork && <p role={designError ? 'alert' : 'status'}>{designError || 'Loading design…'}</p>}
            </div>

            {photo && (
              <fieldset className="mychoice-framing">
                <legend>Adjust your photo</legend>
                <button type="button" className="mychoice-reset" onClick={() => setFraming(DEFAULT_FRAMING)}>Reset</button>
                <label>
                  <span>Zoom</span>
                  <input type="range" name="zoom" min={100} max={250} value={framing.zoom} onChange={updateFraming} />
                </label>
                <label>
                  <span>Left / right</span>
                  <input type="range" name="horizontal" min={-100} max={100} value={framing.horizontal} onChange={updateFraming} />
                </label>
                <label>
                  <span>Up / down</span>
                  <input type="range" name="vertical" min={-100} max={100} value={framing.vertical} onChange={updateFraming} />
                </label>
              </fieldset>
            )}

            <button
              type="submit"
              className="btn-green mychoice-download"
              disabled={!activeArtwork || !photo || !caption || exporting}
            >
              <FiDownload size={19} aria-hidden="true" />
              {exporting ? 'Preparing picture…' : 'Download PNG'}
            </button>
            {exportError && <p className="mychoice-error" role="alert">{exportError}</p>}
          </div>
        </form>
      </div>
    </>
  )
}
